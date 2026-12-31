import { describe, expect, it } from 'vitest';
import { sniffContentType } from '../backend/src/lib/magic-bytes';
import { filled, ftyp, JPEG, PNG, text, WEBP } from './helpers/bytes';

describe('sniffContentType', () => {
  it.each([
    ['jpeg', JPEG, 'image/jpeg'],
    ['png', PNG, 'image/png'],
    ['webp', WEBP, 'image/webp'],
    ['heic major brand', ftyp('heic', 'mif1'), 'image/heic'],
    ['iPhone mif1 + heic', ftyp('mif1', 'mif1', 'heic'), 'image/heic'],
    ['plain heif', ftyp('mif1', 'mif1'), 'image/heif'],
    ['heif sequence', ftyp('msf1'), 'image/heif'],
  ])('%s', (_name, bytes, expected) => {
    expect(sniffContentType(filled(bytes, 32))).toBe(expected);
  });

  it.each([
    ['avif', ftyp('avif', 'mif1')],
    ['mif1 + avif', ftyp('mif1', 'mif1', 'avif')],
    ['mp4', ftyp('isom', 'isom', 'mp41')],
    ['gif', text('GIF89a')],
    ['svg', text('<svg xmlns="x">')],
    ['pdf', text('%PDF-1.7')],
    ['riff wave', [...text('RIFF'), 0, 0, 0, 0, ...text('WAVE')]],
    ['truncated png', PNG.slice(0, 3)],
    ['empty', []],
  ])('rejects %s', (_name, bytes) => {
    expect(sniffContentType(filled(bytes))).toBeNull();
  });

  it('ignores brands that lie beyond the ftyp box', () => {
    const bytes = [...ftyp('isom'), ...text('heic')];
    expect(sniffContentType(filled(bytes, 32))).toBeNull();
  });
});
