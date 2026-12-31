const encoder = new TextEncoder();

function importKey(secret: string, usage: 'sign' | 'verify') {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [usage]);
}

// The host is not signed, so a link works through any proxy.
const message = (key: string, exp: string) => encoder.encode(`${key}\n${exp}`);

/** A relative, signed link to a private object, valid until the unix second `exp`. */
export async function signMediaPath(key: string, exp: number, secret: string): Promise<string> {
  if (!secret) throw new Error('MEDIA_SIGNING_SECRET is not set');

  const digest = await crypto.subtle.sign('HMAC', await importKey(secret, 'sign'), message(key, String(exp)));
  const sig = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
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
  if (!secret || !isUnexpired(exp, now) || !sig || !/^[0-9a-f]{64}$/.test(sig)) return false;

  const bytes = Uint8Array.from({ length: 32 }, (_, index) => Number.parseInt(sig.slice(index * 2, index * 2 + 2), 16));
  // subtle.verify compares in constant time.
  return crypto.subtle.verify('HMAC', await importKey(secret, 'verify'), bytes, message(key, exp));
}
