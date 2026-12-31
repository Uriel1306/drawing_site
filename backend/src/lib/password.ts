import { timingSafeEqual } from './hmac';

// Written by scripts/hash-password.mjs. Deployed Workers reportedly refuse more than 100,000 iterations; `wrangler dev` does not.
const FORMAT = /^pbkdf2-sha256:(\d{5,6}):([A-Za-z0-9+/]{22}==):([A-Za-z0-9+/]{43}=)$/;
const MIN_ITERATIONS = 10_000;
const MAX_ITERATIONS = 100_000;

const fromBase64 = (text: string) => Uint8Array.from(atob(text), (char) => char.charCodeAt(0));

/** Checks a password against `pbkdf2-sha256:<iterations>:<salt>:<hash>`. False for a hash it cannot read. */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const match = FORMAT.exec(stored);
  const iterations = Number(match?.[1]);
  if (!match || iterations < MIN_ITERATIONS || iterations > MAX_ITERATIONS) {
    console.error('ADMIN_PASSWORD_HASH is not a usable hash; create one with: npm run admin:hash-password');
    return false;
  }
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: fromBase64(match[2]!), iterations },
    key,
    256,
  );
  return timingSafeEqual(new Uint8Array(bits), fromBase64(match[3]!));
}
