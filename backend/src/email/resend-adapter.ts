import { z } from 'zod';
import { toBase64 } from '../lib/base64';
import { EmailSendError, type EmailAdapter, type EmailMessage } from './adapter';

const ENDPOINT = 'https://api.resend.com/emails';
const TIMEOUT_MS = 10_000;
const MAX_ERROR_LENGTH = 300;
const MAX_RETRY_AFTER_SECONDS = 24 * 60 * 60;

interface ResendOptions {
  apiKey: string;
  from: string;
}

const problemSchema = z.object({ name: z.string(), message: z.string() });

/** Null for anything that is not Resend's own error format, such as a gateway's HTML page. */
function parseProblem(text: string): z.infer<typeof problemSchema> | null {
  try {
    return problemSchema.safeParse(JSON.parse(text)).data ?? null;
  } catch {
    return null;
  }
}

/** A mail with an unusable reply address is still worth sending. */
function usableAddress(text: string): string | undefined {
  return z.email().safeParse(text.trim()).data;
}

function retryAfterSeconds(headers: Headers): number {
  const value = headers.get('retry-after') ?? '';
  return /^\d+$/.test(value) ? Math.min(Number(value), MAX_RETRY_AFTER_SECONDS) : 0;
}

export class ResendEmailAdapter implements EmailAdapter {
  constructor(private readonly options: ResendOptions) {}

  async send(message: EmailMessage): Promise<void> {
    const response = await this.post(message);
    if (!response.ok) throw await this.toError(response);
    // The mail is accepted; nothing that happens to the unread body may turn that into a failure.
    await response.body?.cancel().catch(() => {});
  }

  private async post({ to, replyTo, subject, html, text, images, idempotencyKey }: EmailMessage): Promise<Response> {
    const body = JSON.stringify({
      from: this.options.from,
      to,
      reply_to: usableAddress(replyTo),
      subject,
      html,
      text,
      attachments: images.map(({ cid, contentType, bytes }) => ({
        content: toBase64(bytes),
        filename: `${cid}.jpg`,
        content_type: contentType,
        content_id: cid,
      })),
    });
    try {
      return await fetch(ENDPOINT, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.options.apiKey}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
          // Resend answers 403 without one, and Workers do not add it.
          'User-Agent': 'shira-black-and-white/1.0',
        },
        body,
        redirect: 'manual',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      // The original error may quote the Authorization header, so it goes no further.
      const timedOut = error instanceof Error && error.name === 'TimeoutError';
      throw new EmailSendError(timedOut ? 'Resend timeout' : 'Resend network error', { retryable: true });
    }
  }

  private async toError(response: Response): Promise<EmailSendError> {
    const { status, headers } = response;
    const text = await response.text().catch(() => '');
    const problem = parseProblem(text);
    const detail = problem ? ` ${problem.name}: ${problem.message}` : text && `: ${text}`;
    const message = `Resend ${status}${detail}`
      .replaceAll(this.options.apiKey, '[redacted]')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_ERROR_LENGTH);
    const rateLimited = status === 429;
    return new EmailSendError(message, {
      // The one temporary 409: the first request with this key has not finished yet.
      retryable: rateLimited || status >= 500 || (status === 409 && problem?.name === 'concurrent_idempotent_requests'),
      rateLimited,
      retryAfterSeconds: retryAfterSeconds(headers),
    });
  }
}
