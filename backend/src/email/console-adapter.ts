import { signMediaPath } from '../lib/media-signing';
import { nowSeconds } from '../lib/time';
import type { EmailAdapter, EmailMessage } from './adapter';

const PREVIEW_SECONDS = 7 * 24 * 60 * 60;

function toDataUri(contentType: string, bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `data:${contentType};base64,${btoa(binary)}`;
}

interface ConsoleEmailOptions {
  storage: R2Bucket;
  signingSecret: string;
  baseUrl: string;
  /** `all`, `customer` or `artist`: whose mail should fail. */
  failFor: string | undefined;
}

/** Local only: logs the mail and stores a preview, because a Worker has no file system. */
export class ConsoleEmailAdapter implements EmailAdapter {
  constructor(private readonly options: ConsoleEmailOptions) {}

  async send(message: EmailMessage): Promise<void> {
    const { storage, signingSecret, baseUrl, failFor } = this.options;
    if (failFor === 'all' || failFor === message.recipient) throw new Error(`MOCK_EMAIL_FAIL=${failFor}`);

    // Browsers cannot resolve cid: links, so the preview carries the images itself.
    const html = message.images.reduce(
      (text, { cid, contentType, bytes }) => text.replaceAll(`cid:${cid}`, toDataUri(contentType, bytes)),
      message.html,
    );
    const key = `private-orders/_dev-emails/${crypto.randomUUID()}.html`;
    await storage.put(key, html, { httpMetadata: { contentType: 'text/html; charset=utf-8' } });
    const preview = baseUrl + (await signMediaPath(key, nowSeconds() + PREVIEW_SECONDS, signingSecret));
    console.log(`[email] ${message.recipient} <${message.to}>: ${message.subject}\n        ${preview}`);
  }
}
