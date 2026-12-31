import { hmacHex, verifyHmacHex } from './hmac';

export const SESSION_COOKIE = 'shira_admin';
export const SESSION_SECONDS = 24 * 60 * 60;

// Both are in backend/.dev.vars.example, so anyone can read them.
const PUBLISHED_SECRET_PREFIX = 'local-only';
const PUBLISHED_SALT = ':i+SOgNYHORflzWbZkfHRdA==:';
const MIN_SECRET_LENGTH = 32;

export interface AdminSettings {
  email: string;
  passwordHash: string;
  secret: string;
}

/** Null, which closes the admin, when a setting is missing or, outside local, when it is weak or public. */
export function adminSettings(env: Env): AdminSettings | null {
  const { ADMIN_EMAIL: email, ADMIN_PASSWORD_HASH: passwordHash, SESSION_SECRET: secret } = env;
  if (!email || !passwordHash || !secret) return null;
  const isPublic =
    secret.length < MIN_SECRET_LENGTH || secret.startsWith(PUBLISHED_SECRET_PREFIX) || passwordHash.includes(PUBLISHED_SALT);
  if (isPublic && env.ENVIRONMENT !== 'local') return null;
  return { email, passwordHash, secret };
}

// The login details are signed too, so changing the password or the email ends every session.
const message = ({ email, passwordHash }: AdminSettings, exp: number) =>
  new TextEncoder().encode(`admin-session\n${exp}\n${email}\n${passwordHash}`);

/** The cookie value. Nothing is stored; a new SESSION_SECRET ends every session at once. */
export async function issueSession(env: Env, now: number): Promise<{ value: string; expiresAt: number }> {
  const settings = adminSettings(env);
  if (!settings) throw new Error('Admin login is not configured');
  const expiresAt = now + SESSION_SECONDS;
  return { value: `${expiresAt}.${await hmacHex(message(settings, expiresAt), settings.secret)}`, expiresAt };
}

/** When the session ends, or null if it is not valid now. */
export async function verifySession(env: Env, cookie: string | undefined, now: number): Promise<number | null> {
  const match = /^(\d{1,12})\.([0-9a-f]{64})$/.exec(cookie ?? '');
  const settings = adminSettings(env);
  if (!match || !settings) return null;
  const expiresAt = Number(match[1]);
  if (expiresAt <= now || expiresAt > now + SESSION_SECONDS) return null;
  return (await verifyHmacHex(message(settings, expiresAt), match[2], settings.secret)) ? expiresAt : null;
}
