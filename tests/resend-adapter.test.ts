import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emailAdapter } from '../backend/src/config/env';
import { EmailSendError, type EmailMessage } from '../backend/src/email/adapter';
import { ResendEmailAdapter } from '../backend/src/email/resend-adapter';

const KEY = 're_test_not_a_real_key';
const FROM = 'Shira <orders@shop.example.test>';

const message = (changes: Partial<EmailMessage> = {}): EmailMessage => ({
  recipient: 'customer',
  to: 'noa@example.test',
  replyTo: 'studio@example.test',
  subject: 'נושא',
  html: '<img src="cid:photo-1">',
  text: 'טקסט',
  images: [{ cid: 'photo-1', contentType: 'image/jpeg', bytes: new Uint8Array([0, 255, 16]) }],
  idempotencyKey: 'order-1/customer/auto-0',
  ...changes,
});

const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
beforeEach(() => vi.stubGlobal('fetch', fetchMock));
afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

const send = (changes?: Partial<EmailMessage>) => new ResendEmailAdapter({ apiKey: KEY, from: FROM }).send(message(changes));
const sentBody = () => JSON.parse(fetchMock.mock.calls[0]![1].body as string) as Record<string, unknown>;

async function failure(answer: Response | Error): Promise<EmailSendError> {
  if (answer instanceof Error) fetchMock.mockRejectedValueOnce(answer);
  else fetchMock.mockResolvedValueOnce(answer);
  const error = await send().then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(EmailSendError);
  return error as EmailSendError;
}

const problem = (status: number, name: string, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify({ statusCode: status, name, message: 'Details' }), { status, headers });

describe('ResendEmailAdapter', () => {
  it('sends the whole mail in one request', async () => {
    fetchMock.mockResolvedValueOnce(new Response('{"id":"1"}'));
    await send();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://api.resend.com/emails');
    expect(init).toMatchObject({ method: 'POST', redirect: 'manual', signal: expect.any(AbortSignal) });
    const headers = new Headers(init.headers);
    expect(headers.get('Authorization')).toBe(`Bearer ${KEY}`);
    expect(headers.get('Idempotency-Key')).toBe('order-1/customer/auto-0');
    expect(headers.get('Content-Type')).toBe('application/json');
    expect(headers.get('User-Agent')).toBeTruthy();
    expect(sentBody()).toEqual({
      from: FROM,
      to: 'noa@example.test',
      reply_to: 'studio@example.test',
      subject: 'נושא',
      html: '<img src="cid:photo-1">',
      text: 'טקסט',
      attachments: [{ content: 'AP8Q', filename: 'photo-1.jpg', content_type: 'image/jpeg', content_id: 'photo-1' }],
    });
  });

  it('accepts any 2xx, whatever its body', async () => {
    fetchMock.mockResolvedValueOnce(new Response('<html>'));
    await expect(send()).resolves.toBeUndefined();
  });

  it('trims reply_to, and leaves it out when it is unusable', async () => {
    fetchMock.mockImplementation(async () => new Response('{}'));
    await send({ replyTo: ' studio@example.test ' });
    expect(sentBody().reply_to).toBe('studio@example.test');
    for (const replyTo of ['', '   ', 'nonsense', 'a@example.test\r\nBcc: b@example.test']) {
      fetchMock.mockClear();
      await send({ replyTo });
      expect(sentBody()).not.toHaveProperty('reply_to');
    }
  });

  it.each([
    [400, 'validation_error'],
    [401, 'missing_api_key'],
    [403, 'validation_error'],
    [404, 'not_found'],
    [422, 'invalid_attachment'],
    [409, 'invalid_idempotent_request'],
  ])('does not retry %i %s', async (status, name) => {
    const error = await failure(problem(status, name));
    expect(error).toMatchObject({ retryable: false, rateLimited: false, message: `Resend ${status} ${name}: Details` });
  });

  it('retries a 409 that only says the first request is still running', async () => {
    expect((await failure(problem(409, 'concurrent_idempotent_requests'))).retryable).toBe(true);
  });

  it('reads retry-after on a 429, and ignores nonsense', async () => {
    const limited = (value?: string) => failure(problem(429, 'rate_limit_exceeded', value === undefined ? {} : { 'retry-after': value }));
    expect(await limited('7200')).toMatchObject({ retryable: true, rateLimited: true, retryAfterSeconds: 7200 });
    expect((await limited('999999999')).retryAfterSeconds).toBe(24 * 60 * 60);
    for (const value of [undefined, 'soon', '-5', '1.5']) {
      expect(await limited(value)).toMatchObject({ retryable: true, rateLimited: true, retryAfterSeconds: 0 });
    }
  });

  it('survives a long HTML error page', async () => {
    const error = await failure(new Response(`<html>\n${'<p>Bad gateway</p>\n'.repeat(5000)}`, { status: 502 }));
    expect(error.retryable).toBe(true);
    expect(error.message).toMatch(/^Resend 502: <html> <p>Bad gateway/);
    expect(error.message.length).toBeLessThanOrEqual(300);
  });

  it('survives a JSON error of an unexpected shape, and an unreadable one', async () => {
    expect((await failure(new Response('null', { status: 500 }))).message).toBe('Resend 500: null');
    const broken = new ReadableStream({ pull: (controller) => controller.error(new Error('cut')) });
    expect(await failure(new Response(broken, { status: 503 }))).toMatchObject({ retryable: true, message: 'Resend 503' });
  });

  it('retries a timeout and a network error', async () => {
    const timeout = Object.assign(new Error('The operation timed out'), { name: 'TimeoutError' });
    expect(await failure(timeout)).toMatchObject({ retryable: true, message: 'Resend timeout' });
    expect(await failure(new TypeError('fetch failed'))).toMatchObject({ retryable: true, message: 'Resend network error' });
  });

  it('never repeats the API key', async () => {
    const errors = [
      await failure(new TypeError(`"Bearer ${KEY}" is an invalid header value`)),
      await failure(new Response(JSON.stringify({ name: 'validation_error', message: `Bad key ${KEY}` }), { status: 401 })),
      // Cut in the middle of the key: it must be removed before the cut.
      await failure(new Response('x'.repeat(280) + KEY, { status: 500 })),
    ];
    for (const error of errors) {
      expect(`${String(error)} ${error.stack} ${JSON.stringify(error)}`).not.toContain('re_test');
      expect(error.cause).toBeUndefined();
    }
  });
});

describe('choosing the email adapter', () => {
  const choose = (changes: Record<string, string | undefined>) =>
    emailAdapter({
      ENVIRONMENT: 'production',
      EMAIL_ADAPTER: 'resend',
      RESEND_API_KEY: KEY,
      EMAIL_FROM: FROM,
      PUBLIC_BASE_URL: 'https://shop.example.test',
      ...changes,
    } as unknown as Env);
  const refusal = (changes: Record<string, string | undefined>) => {
    try {
      choose(changes);
    } catch (error) {
      return error;
    }
    throw new Error('Not refused');
  };

  it('uses Resend when both settings are there, and ignores space around them', async () => {
    expect(choose({})).toBeInstanceOf(ResendEmailAdapter);
    fetchMock.mockResolvedValueOnce(new Response('{}'));
    await choose({ RESEND_API_KEY: ` ${KEY}\n`, EMAIL_FROM: ' orders@shop.example.test ' }).send(message());
    expect(new Headers(fetchMock.mock.calls[0]![1].headers).get('Authorization')).toBe(`Bearer ${KEY}`);
    expect(sentBody().from).toBe('orders@shop.example.test');
  });

  it.each([
    ['RESEND_API_KEY', undefined],
    ['RESEND_API_KEY', '  '],
    ['RESEND_API_KEY', 're_test two'],
    ['EMAIL_FROM', undefined],
    ['EMAIL_FROM', ''],
    ['EMAIL_FROM', 'Shira'],
    ['EMAIL_FROM', 'Shira <>'],
  ])('refuses for good when %s is %j', (name, value) => {
    const error = refusal({ [name]: value });
    expect(error).toMatchObject({ retryable: false, message: expect.stringContaining(name) });
    expect(String(error)).not.toContain('re_test');
  });

  it('refuses the shared test sender in production only', () => {
    for (const from of ['onboarding@resend.dev', 'Shira <onboarding@resend.dev>', 'Shira <x@Resend.DEV>']) {
      expect(refusal({ EMAIL_FROM: from })).toMatchObject({ retryable: false, message: expect.stringContaining('resend.dev') });
      for (const ENVIRONMENT of ['local', 'staging']) {
        expect(choose({ EMAIL_FROM: from, ENVIRONMENT })).toBeInstanceOf(ResendEmailAdapter);
      }
    }
  });

  it('keeps the console adapter local, and refuses unknown names', () => {
    expect(() => choose({ EMAIL_ADAPTER: 'console' })).toThrow('No email adapter');
    expect(() => choose({ EMAIL_ADAPTER: 'other', ENVIRONMENT: 'local' })).toThrow('No email adapter');
  });
});
