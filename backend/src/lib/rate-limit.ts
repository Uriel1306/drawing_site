import { nowSeconds } from './time';

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

/** Counts one call against a fixed window. A single statement, so concurrent calls cannot slip past. */
export async function checkRateLimit(
  db: D1Database,
  key: string,
  limit: number,
  windowSeconds: number,
  now = nowSeconds(),
): Promise<RateLimitResult> {
  const expired = now - windowSeconds;
  const row = await db
    .prepare(
      `INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1)
       ON CONFLICT (key) DO UPDATE SET
         count = CASE WHEN rate_limits.window_start <= ? THEN 1 ELSE rate_limits.count + 1 END,
         window_start = CASE WHEN rate_limits.window_start <= ? THEN excluded.window_start ELSE rate_limits.window_start END
       RETURNING count, window_start`,
    )
    .bind(key, now, expired, expired)
    .first<{ count: number; window_start: number }>();
  if (!row) throw new Error('rate_limits upsert returned no row');

  return { allowed: row.count <= limit, retryAfterSeconds: row.window_start + windowSeconds - now };
}
