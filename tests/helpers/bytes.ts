const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));

export const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0];
export const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0];
export const WEBP = [...ascii('RIFF'), 0, 0, 0, 0, ...ascii('WEBPVP8 ')];

/** An ISO BMFF `ftyp` box with the given brands. */
export function ftyp(major: string, ...compatible: string[]): number[] {
  const size = 16 + compatible.length * 4;
  return [0, 0, 0, size, ...ascii('ftyp'), ...ascii(major), 0, 0, 0, 0, ...compatible.flatMap(ascii)];
}

export const text = ascii;

/** `head` followed by zeros up to `length` bytes. */
export function filled(head: number[], length = head.length): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(length);
  bytes.set(head.slice(0, length));
  return bytes;
}
