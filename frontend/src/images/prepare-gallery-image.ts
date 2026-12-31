import { GALLERY_VARIANTS, type GalleryVariant } from '@shira/shared';
import { withImage } from './load-image';
import { preparePhoto } from './prepare-photo';
import { renderImage } from './render';
import { shrinkToFit } from './shrink';

export interface PreparedGalleryImage {
  small: Blob;
  large: Blob;
  smallWidth: number;
  width: number;
  height: number;
}

// Below 0.6, pencil texture turns to mush.
const QUALITIES = [0.82, 0.72, 0.6];
const SCALES = [1, 0.8, 0.6];

/** The longest edge of a picture this wide. Never larger than the original. */
export function longEdgeFor(width: number, image: { naturalWidth: number; naturalHeight: number }): number {
  const { naturalWidth, naturalHeight } = image;
  return Math.max(1, naturalHeight / naturalWidth) * Math.min(width, naturalWidth);
}

/** WebP where the browser can write it. Safari cannot and silently returns PNG, so it gets JPEG instead. */
export async function encodeForWeb(encode: (type: 'image/webp' | 'image/jpeg') => Promise<Blob>): Promise<Blob> {
  const webp = await encode('image/webp');
  return webp.type === 'image/webp' ? webp : encode('image/jpeg');
}

function makeVariant(image: HTMLImageElement, variant: GalleryVariant, signal?: AbortSignal): Promise<Blob> {
  const { width, maxBytes } = GALLERY_VARIANTS[variant];
  const longEdge = longEdgeFor(width, image);
  return shrinkToFit(
    (edge, quality) => encodeForWeb((type) => renderImage(image, edge, quality, type)),
    { longEdges: SCALES.map((scale) => longEdge * scale), qualities: QUALITIES },
    (bytes) => bytes <= maxBytes,
    signal,
  );
}

const sizeOf = (blob: Blob) => withImage(blob, async (image) => ({ width: image.naturalWidth, height: image.naturalHeight }));

/** Both sizes of one gallery picture, from any photo the order form accepts, HEIC included. */
export async function prepareGalleryImage(file: File, signal?: AbortSignal): Promise<PreparedGalleryImage> {
  const { raw, display } = await preparePhoto(file, signal);
  return withImage(
    display ?? raw,
    async (image) => {
      const small = await makeVariant(image, 'small', signal);
      const large = await makeVariant(image, 'large', signal);
      // Measured, not calculated, so the page reserves exactly the right space.
      return { small, large, smallWidth: (await sizeOf(small)).width, ...(await sizeOf(large)) };
    },
    signal,
  );
}
