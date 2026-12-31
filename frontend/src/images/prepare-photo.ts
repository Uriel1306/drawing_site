import { THUMB_MAX_BYTES, UPLOAD_RULES } from '@shira/shared';
import { decodeHeic } from './heic';
import { ImageError } from './image-error';
import { withImage } from './load-image';
import { checkPhotoFile, type PhotoKind } from './photo-format';
import { renderJpeg } from './render';
import { shrinkToFit, THUMB_LADDER } from './shrink';

export interface PreparedPhoto {
  /** The customer's file, unchanged. Uploaded as `order_raw`. */
  raw: File;
  /** Uploaded as `order_display`; null when the raw file is displayable and its key is reused. */
  display: Blob | null;
  /** Uploaded as `order_thumb`. */
  thumb: Blob;
}

/** iOS Safari refuses larger canvases. */
const MAX_CANVAS_PIXELS = 16_777_216;

const fitsDisplay = (bytes: number) => bytes <= UPLOAD_RULES.order_display.maxBytes;
const fitsThumb = (bytes: number) => bytes < THUMB_MAX_BYTES;

const makeThumb = (image: HTMLImageElement, signal?: AbortSignal) =>
  shrinkToFit((longEdge, quality) => renderJpeg(image, longEdge, quality), THUMB_LADDER, fitsThumb, signal);

function makeDisplay(image: HTMLImageElement, signal?: AbortSignal): Promise<Blob> {
  const { naturalWidth, naturalHeight } = image;
  const scale = Math.min(1, Math.sqrt(MAX_CANVAS_PIXELS / (naturalWidth * naturalHeight)));
  const longEdge = Math.floor(Math.max(naturalWidth, naturalHeight) * scale);
  const ladder = { longEdges: [longEdge, longEdge * 0.75, longEdge * 0.5], qualities: [0.92, 0.85, 0.75] };
  return shrinkToFit((edge, quality) => renderJpeg(image, edge, quality), ladder, fitsDisplay, signal);
}

async function prepareHeic(raw: File, signal?: AbortSignal): Promise<PreparedPhoto> {
  try {
    return await withImage(
      raw,
      async (image) => ({ raw, display: await makeDisplay(image, signal), thumb: await makeThumb(image, signal) }),
      signal,
    );
  } catch (error) {
    if (!(error instanceof ImageError && error.reason === 'DECODE_FAILED')) throw error;
  }

  // The browser cannot read HEIC (everything except Safari, for now).
  signal?.throwIfAborted();
  const decoded = await decodeHeic(raw);
  signal?.throwIfAborted();
  return withImage(
    decoded,
    async (image) => ({
      raw,
      display: fitsDisplay(decoded.size) ? decoded : await makeDisplay(image, signal),
      thumb: await makeThumb(image, signal),
    }),
    signal,
  );
}

function prepare(raw: File, kind: PhotoKind, signal?: AbortSignal): Promise<PreparedPhoto> {
  if (kind === 'heic') return prepareHeic(raw, signal);
  return withImage(raw, async (image) => ({ raw, display: null, thumb: await makeThumb(image, signal) }), signal);
}

let queue: Promise<unknown> = Promise.resolve();

/**
 * Turns a chosen photo into the files an order needs. Photos are decoded one at a time to keep memory low on phones.
 * Rejects with an `ImageError`, or with the signal's reason when cancelled.
 */
export async function preparePhoto(file: File, signal?: AbortSignal): Promise<PreparedPhoto> {
  const kind = checkPhotoFile(file);
  const result = queue.then(() => {
    signal?.throwIfAborted();
    return prepare(file, kind, signal);
  });
  queue = result.catch(() => {});
  return result;
}
