import { afterEach, describe, expect, it, vi } from 'vitest';
import { app } from '../backend/src/app';
import { signMediaPath, verifyMediaSignature } from '../backend/src/lib/media-signing';
import { parseObjectKey } from '../backend/src/lib/object-keys';
import { createTestR2 } from './helpers/r2';

const SECRET = 'test-media-secret';
const KEY = 'private-orders/abc.jpg';
const BYTES = new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]);

const now = () => Math.floor(Date.now() / 1000);

async function setup(secret: string | undefined = SECRET) {
  const r2 = createTestR2();
  const put = (key: string) => r2.bucket.put(key, new Blob([BYTES]), { httpMetadata: { contentType: 'image/jpeg' } });
  await put(KEY);
  await put('public-gallery/drawing.jpg');
  await put('private-orders/_dev-emails/mail.html');
  const env = { STORAGE: r2.bucket, MEDIA_SIGNING_SECRET: secret };
  return { r2, get: (path: string) => app.request(path, {}, env) };
}

/** A correctly signed URL whose path segment is `encodedKey`, signed for `signedKey`. */
async function link(signedKey: string, { exp = now() + 60, encodedKey = encodeURIComponent(signedKey) } = {}) {
  const query = (await signMediaPath(signedKey, exp, SECRET)).split('?')[1];
  return `/api/media/private/${encodedKey}?${query}`;
}

afterEach(() => vi.restoreAllMocks());

describe('parseObjectKey', () => {
  it('decodes once', () => {
    expect(parseObjectKey('private-orders%2Fa%20b.jpg', 'private-orders/')).toBe('private-orders/a b.jpg');
  });

  it.each([
    '',
    'private-orders',
    'private-orders/',
    'public-gallery/a.jpg',
    'private-orders/../public-gallery/a.jpg',
    'private-orders/%2e%2e/a.jpg',
    'private-orders/%252e%252e/a.jpg',
    'private-orders/./a.jpg',
    'private-orders//a.jpg',
    'private-orders/a%5cb.jpg',
    'private-orders/a%00.jpg',
    'private-orders/%E0%A4%A.jpg',
  ])('rejects %j', (raw) => {
    expect(parseObjectKey(raw, 'private-orders/')).toBeNull();
  });
});

describe('media signatures', () => {
  it('fail closed without a secret', async () => {
    const exp = now() + 60;
    const sig = new URL(await signMediaPath(KEY, exp, SECRET), 'http://x').searchParams.get('sig')!;
    const base = { key: KEY, exp: String(exp), sig, now: now() };

    expect(await verifyMediaSignature({ ...base, secret: SECRET })).toBe(true);
    expect(await verifyMediaSignature({ ...base, secret: undefined })).toBe(false);
    expect(await verifyMediaSignature({ ...base, secret: '' })).toBe(false);
    await expect(signMediaPath(KEY, exp, '')).rejects.toThrow();
  });
});

describe('GET /api/media/private/*', () => {
  it.each([
    ['encoded', undefined],
    ['literal slash', KEY],
  ])('streams a signed object (%s key)', async (_name, encodedKey) => {
    const { get } = await setup();
    const response = await get(await link(KEY, { encodedKey }));

    expect(response.status).toBe(200);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(BYTES);
    expect(Object.fromEntries(response.headers)).toMatchObject({
      'content-type': 'image/jpeg',
      'content-length': String(BYTES.length),
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
      'content-security-policy': 'sandbox',
    });
  });

  const valid = () => link(KEY);
  it.each<[string, () => Promise<string>]>([
    ['expired', () => link(KEY, { exp: now() - 1 })],
    ['expiring now', () => link(KEY, { exp: now() })],
    ['altered sig', async () => (await valid()).replace(/.$/, (c) => (c === '0' ? '1' : '0'))],
    ['altered exp', async () => (await valid()).replace(/exp=(\d+)/, (_m, exp) => `exp=${Number(exp) + 60}`)],
    ['sig of another key', () => link(KEY, { encodedKey: 'private-orders%2Fother.jpg' })],
    ['public prefix', () => link('public-gallery/drawing.jpg')],
    ['encoded traversal', () => link(KEY, { encodedKey: 'private-orders%2f%2e%2e%2fabc.jpg' })],
    ['double encoding', () => link(KEY, { encodedKey: 'private-orders/%252e%252e/abc.jpg' })],
    ['backslash', () => link(KEY, { encodedKey: 'private-orders%5cabc.jpg' })],
    ['empty segment', () => link(KEY, { encodedKey: 'private-orders//abc.jpg' })],
    ['missing sig', async () => (await valid()).replace(/&sig=.*/, '')],
    ['missing exp', async () => (await valid()).replace(/exp=\d+&/, '')],
  ])('refuses %s without reading R2', async (_name, path) => {
    const { r2, get } = await setup();
    const response = await get(await path());

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ error: { code: 'UNAUTHORIZED' } });
    expect(r2.reads).toEqual([]);
  });

  it('refuses a valid link when the Worker has no secret', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { r2, get } = await setup('');
    expect((await get(await link(KEY))).status).toBe(401);
    expect(r2.reads).toEqual([]);
  });

  it('answers 404 for a signed key with no object', async () => {
    const { get } = await setup();
    expect((await get(await link('private-orders/gone.jpg'))).status).toBe(404);
  });
});

describe('GET /api/media/public/*', () => {
  it.each(['public-gallery/drawing.jpg', 'public-gallery%2Fdrawing.jpg'])('serves %s', async (path) => {
    const { get } = await setup();
    const response = await get(`/api/media/public/${path}`);

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('public, max-age=3600');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it.each([
    'private-orders/abc.jpg',
    'private-orders%2F_dev-emails%2Fmail.html',
    'public-gallery%2F..%2Fprivate-orders%2Fabc.jpg',
    'public-gallery/%252e%252e/private-orders/abc.jpg',
    'public-gallery/%2e%2e/private-orders/abc.jpg',
  ])('does not serve %s', async (path) => {
    const { r2, get } = await setup();
    expect((await get(`/api/media/public/${path}`)).status).toBe(404);
    expect(r2.reads).toEqual([]);
  });
});
