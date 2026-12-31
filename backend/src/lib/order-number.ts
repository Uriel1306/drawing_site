/** Without 0/O and 1/I, which are easily confused on the phone. 32 characters, so a byte maps evenly. */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** `SB-2026-XXXXXX`. Random, so it says nothing about how many orders there are. */
export function createOrderNumber(now: number): string {
  const code = Array.from(crypto.getRandomValues(new Uint8Array(6)), (byte) => ALPHABET[byte % ALPHABET.length]).join('');
  return `SB-${new Date(now * 1000).getUTCFullYear()}-${code}`;
}
