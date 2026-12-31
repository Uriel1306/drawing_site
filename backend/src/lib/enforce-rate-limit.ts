import type { Context } from 'hono';
import { HttpError } from '../errors';
import { resolveClientIp } from './client-ip';
import { checkRateLimit } from './rate-limit';

/** Counts this request against the caller's address and refuses it with `Retry-After` once over the limit. */
export async function enforceRateLimit(
  c: Context<{ Bindings: Env }>,
  name: string,
  limit: number,
  windowSeconds: number,
): Promise<void> {
  const key = `${name}:${resolveClientIp(c.req.raw.headers, c.env.ENVIRONMENT)}`;
  const { allowed, retryAfterSeconds } = await checkRateLimit(c.env.DB, key, limit, windowSeconds);
  if (allowed) return;
  c.header('Retry-After', String(retryAfterSeconds));
  throw new HttpError(429, 'RATE_LIMITED', 'Too many requests, try again later');
}
