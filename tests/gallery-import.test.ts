import { describe, expect, it } from 'vitest';
import { imageType, parseImagesCsv } from '../scripts/lib/gallery-import.mjs';
import { ftyp, JPEG, PNG, text, WEBP } from './helpers/bytes';

const HOST = 'https://files.cdn-files-a.com/uploads/1';
const csv = (...rows: string[]) => `\uFEFFtype,example,url\r\n${rows.join('\r\n')}\r\n`;
const PAIR = [`original photo,1,${HOST}/a.jpg?ratio=3:4&format=avif`, `pencil portrait,1,${HOST}/b.jpg`];
const LOGO = `logo (no background),,${HOST}/logo.png?ratio=1:1`;

describe('parseImagesCsv', () => {
  it('returns pairs and the transparent logo without query strings, ignoring stock images', () => {
    const file = csv(...PAIR, `logo,,${HOST}/old.png`, LOGO, `"share image (stock), how-it-works",,${HOST}/s.jpg`);
    expect(parseImagesCsv(file)).toEqual({
      pairs: [{ example: 1, original: `${HOST}/a.jpg`, drawing: `${HOST}/b.jpg` }],
      logo: `${HOST}/logo.png`,
    });
  });

  it.each([
    ['an incomplete pair', csv(PAIR[0]!, LOGO)],
    ['a duplicate image', csv(...PAIR, PAIR[0]!, LOGO)],
    ['a foreign host', csv(PAIR[0]!, 'pencil portrait,1,https://example.com/b.jpg', LOGO)],
    ['plain http', csv(PAIR[0]!, 'pencil portrait,1,http://files.cdn-files-a.com/b.jpg', LOGO)],
    ['a missing logo', csv(...PAIR)],
    ['a bad example number', csv(`original photo,x,${HOST}/a.jpg`, LOGO)],
    ['a wrong header', 'a,b\n1,2'],
  ])('rejects %s', (_name, file) => {
    expect(() => parseImagesCsv(file)).toThrow();
  });
});

describe('imageType', () => {
  it('recognises real images and rejects HTML named .jpg', () => {
    expect([JPEG, PNG, WEBP].map((bytes) => imageType(new Uint8Array(bytes)))).toEqual(['jpeg', 'png', 'webp']);
    expect(imageType(new Uint8Array(text('<!doctype html><html>')))).toBeNull();
    expect(imageType(new Uint8Array(ftyp('avif')))).toBeNull();
    expect(imageType(new Uint8Array())).toBeNull();
  });
});
