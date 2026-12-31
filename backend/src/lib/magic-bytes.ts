import type { UploadContentType } from '@shira/shared';

const HEIC_BRANDS = ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis'];
const HEIF_BRANDS = ['mif1', 'msf1'];
const AVIF_BRANDS = ['avif', 'avis'];

const ascii = (bytes: Uint8Array, start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));

const startsWith = (bytes: Uint8Array, signature: number[]) =>
  signature.every((value, index) => bytes[index] === value);

/** HEIC/HEIF from the brands of a leading `ftyp` box, as far as `header` reaches. */
function sniffIsoImage(header: Uint8Array): UploadContentType | null {
  if (header.length < 12 || ascii(header, 4, 8) !== 'ftyp') return null;

  const boxSize = new DataView(header.buffer, header.byteOffset).getUint32(0);
  const end = Math.min(boxSize, header.length);
  const brands = [ascii(header, 8, 12)];
  // Bytes 12-15 are the minor version; compatible brands follow.
  for (let offset = 16; offset + 4 <= end; offset += 4) brands.push(ascii(header, offset, offset + 4));

  const has = (wanted: string[]) => brands.some((brand) => wanted.includes(brand));
  // AVIF shares the container and the `mif1` brand.
  if (has(AVIF_BRANDS)) return null;
  if (has(HEIC_BRANDS)) return 'image/heic';
  return has(HEIF_BRANDS) ? 'image/heif' : null;
}

/** The image type according to the file's leading bytes (32 are enough), never its name or client MIME. */
export function sniffContentType(header: Uint8Array): UploadContentType | null {
  if (startsWith(header, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(header, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (ascii(header, 0, 4) === 'RIFF' && ascii(header, 8, 12) === 'WEBP') return 'image/webp';
  return sniffIsoImage(header);
}
