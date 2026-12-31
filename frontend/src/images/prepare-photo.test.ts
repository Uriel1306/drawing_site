import { MAX_UPLOAD_BYTES, THUMB_MAX_BYTES } from '@shira/shared';
import { heicTo } from 'heic-to/csp';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { preparePhoto } from './prepare-photo';
import { renderJpeg } from './render';

vi.mock('heic-to/csp', () => ({ heicTo: vi.fn() }));
vi.mock('./render', () => ({ renderJpeg: vi.fn() }));

const jpeg = (size = 100) => new Blob([new Uint8Array(size)], { type: 'image/jpeg' });
const photo = (name: string) => new File(['x'], name);

/** One entry per image load, in order. Missing entries decode successfully. */
let decodes: (() => Promise<void>)[];
const fail = () => Promise.reject(new Error('cannot decode'));
const ok = () => Promise.resolve();

beforeEach(() => {
  decodes = [];
  vi.stubGlobal(
    'Image',
    class {
      src = '';
      naturalWidth = 4000;
      naturalHeight = 3000;
      decode = () => (decodes.shift() ?? ok)();
    },
  );
  let id = 0;
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:${++id}`);
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  vi.mocked(renderJpeg).mockReset().mockImplementation(async () => jpeg());
  vi.mocked(heicTo).mockReset().mockResolvedValue(jpeg(500) as never);
});

// Every test, including failures and cancellations, must leave no object URL behind.
afterEach(() => {
  const created = vi.mocked(URL.createObjectURL).mock.results.map((result) => result.value);
  const revoked = vi.mocked(URL.revokeObjectURL).mock.calls.map(([url]) => url);
  expect(revoked).toEqual(created);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('keeps a web photo untouched and makes only a thumbnail', async () => {
  const raw = photo('a.jpg');
  const result = await preparePhoto(raw);
  expect(result.raw).toBe(raw);
  expect(result.display).toBeNull();
  expect(result.thumb.size).toBeLessThan(THUMB_MAX_BYTES);
  expect(heicTo).not.toHaveBeenCalled();
});

it('uses the browser for HEIC when it can, and still produces a display JPEG', async () => {
  const result = await preparePhoto(photo('a.heic'));
  expect(result.display?.type).toBe('image/jpeg');
  expect(heicTo).not.toHaveBeenCalled();
});

it('falls back to the bundled HEIC decoder', async () => {
  decodes = [fail];
  const raw = photo('a.HEIC');
  const result = await preparePhoto(raw);
  expect(heicTo).toHaveBeenCalledWith(expect.objectContaining({ blob: raw, type: 'image/jpeg' }));
  expect(result.raw).toBe(raw);
  expect(result.display?.size).toBe(500);
});

it('shrinks a decoded HEIC over the upload limit, within the canvas limit', async () => {
  decodes = [fail];
  const huge = jpeg();
  Object.defineProperty(huge, 'size', { value: MAX_UPLOAD_BYTES + 1 });
  vi.mocked(heicTo).mockResolvedValue(huge as never);
  const result = await preparePhoto(photo('a.heic'));
  expect(result.display?.size).toBe(100);
});

it('does not try the HEIC decoder on a corrupt web photo', async () => {
  decodes = [fail];
  await expect(preparePhoto(photo('a.jpg'))).rejects.toMatchObject({ reason: 'DECODE_FAILED' });
  expect(heicTo).not.toHaveBeenCalled();
});

it('reports a HEIC nothing can decode', async () => {
  decodes = [fail];
  vi.mocked(heicTo).mockRejectedValue('bad file');
  await expect(preparePhoto(photo('a.heic'))).rejects.toMatchObject({ reason: 'DECODE_FAILED' });
});

it('does not mistake an encoding failure for an undecodable HEIC', async () => {
  vi.mocked(renderJpeg).mockRejectedValue(new Error('canvas'));
  await expect(preparePhoto(photo('a.heic'))).rejects.toThrow('canvas');
  expect(heicTo).not.toHaveBeenCalled();
});

it('cancels during a decode, then keeps serving the queue', async () => {
  const controller = new AbortController();
  decodes = [async () => controller.abort()];
  const cancelled = preparePhoto(photo('a.jpg'), controller.signal);
  const next = preparePhoto(photo('b.jpg'));
  await expect(cancelled).rejects.toMatchObject({ name: 'AbortError' });
  expect((await next).raw.name).toBe('b.jpg');
});

it('cancels while the HEIC decoder runs', async () => {
  const controller = new AbortController();
  decodes = [fail];
  vi.mocked(heicTo).mockImplementation((async () => {
    controller.abort();
    return jpeg();
  }) as never);
  await expect(preparePhoto(photo('a.heic'), controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
  expect(renderJpeg).not.toHaveBeenCalled();
});

it('processes one photo at a time', async () => {
  let active = 0;
  let peak = 0;
  const slow = async () => {
    peak = Math.max(peak, ++active);
    await new Promise((resolve) => setTimeout(resolve, 5));
    active -= 1;
  };
  decodes = [slow, slow, slow];
  await Promise.all(['a.jpg', 'b.jpg', 'c.jpg'].map((name) => preparePhoto(photo(name))));
  expect(peak).toBe(1);
});

it('gives up on a HEIC decoder that never answers, then keeps serving the queue', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  try {
    decodes = [fail];
    vi.mocked(heicTo).mockReturnValue(new Promise(() => {}) as never);
    const stuck = expect(preparePhoto(photo('a.heic'))).rejects.toMatchObject({ reason: 'DECODE_FAILED' });
    const next = preparePhoto(photo('b.jpg'));
    await vi.waitFor(() => expect(heicTo).toHaveBeenCalled());
    await vi.advanceTimersByTimeAsync(60_000);
    await stuck;
    expect((await next).raw.name).toBe('b.jpg');
  } finally {
    vi.useRealTimers();
  }
});
