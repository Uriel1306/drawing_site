import { THUMB_MAX_BYTES } from '@shira/shared';
import { expect, it, vi } from 'vitest';
import { shrinkToFit, THUMB_LADDER } from './shrink';

const sized = (size: number) => new Blob([new Uint8Array(size)]);
const fits = (size: number) => size < THUMB_MAX_BYTES;

it('returns the first encoding when it already fits', async () => {
  const encode = vi.fn(async () => sized(THUMB_MAX_BYTES - 1));
  expect((await shrinkToFit(encode, THUMB_LADDER, fits)).size).toBe(102398);
  expect(encode.mock.calls).toEqual([[640, 0.8]]);
});

it('lowers quality before dimensions, and treats 102399 bytes as too large', async () => {
  const sizes = [500_000, 300_000, THUMB_MAX_BYTES, 90_000];
  const encode = vi.fn(async () => sized(sizes.shift()!));
  expect((await shrinkToFit(encode, THUMB_LADDER, fits)).size).toBe(90_000);
  expect(encode.mock.calls).toEqual([[640, 0.8], [640, 0.65], [640, 0.5], [480, 0.8]]);
});

it('gives up after 15 attempts', async () => {
  const encode = vi.fn(async () => sized(THUMB_MAX_BYTES));
  await expect(shrinkToFit(encode, THUMB_LADDER, fits)).rejects.toMatchObject({ reason: 'ENCODE_FAILED' });
  expect(encode).toHaveBeenCalledTimes(15);
});

it('stops between attempts when cancelled', async () => {
  const controller = new AbortController();
  const encode = vi.fn(async () => {
    controller.abort();
    return sized(THUMB_MAX_BYTES);
  });
  await expect(shrinkToFit(encode, THUMB_LADDER, fits, controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
  expect(encode).toHaveBeenCalledTimes(1);
});
