import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiRequestError, uploadFile } from './api';

const respond = (body: BodyInit, init: ResponseInit) => vi.stubGlobal('fetch', vi.fn(async () => new Response(body, init)));
const send = (signal = new AbortController().signal) => uploadFile(new Blob(['x']), 'order_raw', signal);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('uploadFile', () => {
  it('posts the purpose and file to a relative address', async () => {
    const body = {
      objectKey: 'private-orders/a.jpg',
      purpose: 'order_raw',
      sizeBytes: 1,
      contentType: 'image/jpeg',
      uploadedAt: 1,
      previewPath: null,
    };
    respond(JSON.stringify(body), { status: 201 });
    expect(await send()).toEqual(body);
    const [url, init] = vi.mocked(fetch).mock.calls[0]!;
    expect(url).toBe('/api/uploads');
    expect((init!.body as FormData).get('purpose')).toBe('order_raw');
  });

  it('reports the code and Retry-After', async () => {
    respond(JSON.stringify({ error: { code: 'RATE_LIMITED', message: 'x' } }), {
      status: 429,
      headers: { 'Retry-After': '90' },
    });
    await expect(send()).rejects.toMatchObject({ code: 'RATE_LIMITED', retryAfterSeconds: 90 });
  });

  it.each([
    ['an HTML error page', () => respond('<html>', { status: 502 }), 'INTERNAL'],
    ['a malformed success', () => respond('<html>', { status: 200 }), 'INTERNAL'],
    ['no network', () => vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('failed'); })), 'NETWORK'],
  ])('handles %s', async (_name, prepare, code) => {
    prepare();
    const error = await send().catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(ApiRequestError);
    expect(error).toMatchObject({ code });
  });

  it('tells a timeout from a cancellation', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', (_url: string, { signal }: RequestInit) =>
      new Promise((_, reject) => signal!.addEventListener('abort', () => reject(signal!.reason))));

    const timedOut = expect(send()).rejects.toMatchObject({ code: 'NETWORK' });
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    await timedOut;

    const controller = new AbortController();
    const cancelled = expect(send(controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
    controller.abort();
    await cancelled;
  });
});
