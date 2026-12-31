import { Hono } from 'hono';
import { HttpError } from '../errors';
import { verifyMediaSignature } from '../lib/media-signing';
import { parseObjectKey } from '../lib/object-keys';
import { streamObject } from '../lib/r2-stream';
import { nowSeconds } from '../lib/time';

/** `&download=<name>` saves the file instead of showing it. Not signed, because it opens nothing new. */
function downloadHeader(name: string | undefined, key: string): Record<string, string> {
  const extension = /\.(\w{1,5})$/.exec(key)?.[1];
  if (!name || !/^[\w-]{1,60}$/.test(name) || !extension) return {};
  return { 'Content-Disposition': `attachment; filename="${name}.${extension}"` };
}

const notFound = () => new HttpError(404, 'NOT_FOUND', 'Not found');

/**
 * The still-encoded rest of the path after `/api/media/<area>/`. Read from the URL, not from route
 * params, so it is decoded exactly once and it does not matter whether `/` arrived as `%2F`.
 */
function rawKey(url: string, area: 'private' | 'public'): string {
  const prefix = `/api/media/${area}/`;
  const path = new URL(url).pathname;
  return path.startsWith(prefix) ? path.slice(prefix.length) : '';
}

export const media = new Hono<{ Bindings: Env }>()
  .get('/private/*', async (c) => {
    const secret = c.env.MEDIA_SIGNING_SECRET;
    if (!secret) console.error('MEDIA_SIGNING_SECRET is not set; refusing private media');

    const key = parseObjectKey(rawKey(c.req.url, 'private'), 'private-orders/');
    const allowed =
      key !== null &&
      (await verifyMediaSignature({
        key,
        exp: c.req.query('exp'),
        sig: c.req.query('sig'),
        secret,
        now: nowSeconds(),
      }));
    // One answer for every refusal, and R2 is not touched before this point.
    if (!allowed) throw new HttpError(401, 'UNAUTHORIZED', 'Invalid or expired link');

    const response = await streamObject(c.env.STORAGE, key, {
      'Cache-Control': 'private, no-store',
      ...downloadHeader(c.req.query('download'), key),
    });
    if (!response) throw notFound();
    return response;
  })
  .get('/public/*', async (c) => {
    const key = parseObjectKey(rawKey(c.req.url, 'public'), 'public-gallery/');
    const response = key && (await streamObject(c.env.STORAGE, key, { 'Cache-Control': 'public, max-age=3600' }));
    if (!response) throw notFound();
    return response;
  });
