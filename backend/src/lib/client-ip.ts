/**
 * The caller's address as Cloudflare reports it. `X-Forwarded-For` is never read: clients can set it.
 * Without the header, everyone shares one bucket.
 */
export function resolveClientIp(headers: Headers, environment: string | undefined): string {
  return headers.get('CF-Connecting-IP') ?? (environment === 'local' ? '127.0.0.1' : 'unknown');
}
