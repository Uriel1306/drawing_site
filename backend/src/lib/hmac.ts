const importKey = (secret: string, usage: 'sign' | 'verify') =>
  crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [usage]);

export const toHex = (bytes: ArrayBuffer): string =>
  Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');

export async function hmacHex(data: Uint8Array<ArrayBuffer>, secret: string): Promise<string> {
  if (!secret) throw new Error('HMAC secret is not set');
  return toHex(await crypto.subtle.sign('HMAC', await importKey(secret, 'sign'), data));
}

/** Compares in constant time (`subtle.verify`). False without a secret or for anything but 64 hex digits. */
export async function verifyHmacHex(
  data: Uint8Array<ArrayBuffer>,
  signature: string | null | undefined,
  secret: string | undefined,
): Promise<boolean> {
  if (!secret || !signature || !/^[0-9a-f]{64}$/.test(signature)) return false;
  const bytes = Uint8Array.from({ length: 32 }, (_, index) => Number.parseInt(signature.slice(index * 2, index * 2 + 2), 16));
  return crypto.subtle.verify('HMAC', await importKey(secret, 'verify'), bytes, data);
}

/**
 * Compares without revealing through timing where the values differ. Both go through HMAC with a throwaway key,
 * because `crypto.subtle.timingSafeEqual` exists only in Workers and needs equal lengths.
 */
export async function timingSafeEqual(a: Uint8Array<ArrayBuffer>, b: Uint8Array<ArrayBuffer>): Promise<boolean> {
  const key = toHex(crypto.getRandomValues(new Uint8Array(32)).buffer);
  return verifyHmacHex(b, await hmacHex(a, key), key);
}
