export type KeyPrefix = 'private-orders/' | 'public-gallery/';

/**
 * Decodes a key taken from a URL path exactly once, or returns null if it is not a plain key under `prefix`.
 * Our keys never contain `%`, so one left after decoding means double encoding.
 */
export function parseObjectKey(rawPath: string, prefix: KeyPrefix): string | null {
  let key: string;
  try {
    key = decodeURIComponent(rawPath);
  } catch {
    return null;
  }

  if (/[%\\\u0000-\u001f\u007f]/.test(key) || !key.startsWith(prefix)) return null;
  const plain = key.split('/').every((segment) => segment !== '' && segment !== '.' && segment !== '..');
  return plain ? key : null;
}
