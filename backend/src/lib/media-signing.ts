import { hmacHex, verifyHmacHex } from './hmac';

// The host is not signed, so a link works through any proxy.
const message = (key: string, exp: string) => new TextEncoder().encode(`${key}\n${exp}`);

/** A relative, signed link to a private object, valid until the unix second `exp`. */
export async function signMediaPath(key: string, exp: number, secret: string): Promise<string> {
  if (!secret) throw new Error('MEDIA_SIGNING_SECRET is not set');
  const sig = await hmacHex(message(key, String(exp)), secret);
  return `/api/media/private/${encodeURIComponent(key)}?exp=${exp}&sig=${sig}`;
}

const isUnexpired = (exp: string | undefined, now: number): exp is string =>
  exp !== undefined && /^\d{1,12}$/.test(exp) && Number(exp) > now;

/** True only for an unexpired signature of exactly this key and expiry. Fails closed without a secret. */
export async function verifyMediaSignature({
  key,
  exp,
  sig,
  secret,
  now,
}: {
  key: string;
  exp: string | undefined;
  sig: string | undefined;
  secret: string | undefined;
  now: number;
}): Promise<boolean> {
  return isUnexpired(exp, now) && verifyHmacHex(message(key, exp), sig, secret);
}
