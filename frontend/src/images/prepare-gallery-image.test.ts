import { expect, it, vi } from 'vitest';
import { encodeForWeb, longEdgeFor } from './prepare-gallery-image';

it('uses WebP when the browser can write it, and JPEG when it answers with PNG', async () => {
  const chrome = vi.fn(async (type: string) => new Blob(['x'], { type }));
  expect((await encodeForWeb(chrome)).type).toBe('image/webp');
  expect(chrome).toHaveBeenCalledTimes(1);

  const safari = vi.fn(async (type: string) => new Blob(['x'], { type: type === 'image/webp' ? 'image/png' : type }));
  expect((await encodeForWeb(safari)).type).toBe('image/jpeg');
});

it.each([
  [1200, 3000, 4000, 1600],
  [1200, 4000, 3000, 1200],
  [1200, 600, 800, 800],
  [600, 954, 2016, 600 * (2016 / 954)],
])('%i wide from %i×%i has a long edge of %d', (width, naturalWidth, naturalHeight, expected) => {
  expect(longEdgeFor(width, { naturalWidth, naturalHeight })).toBeCloseTo(expected);
});
