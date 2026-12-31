import { ImageError } from './image-error';

/**
 * Draws the image upright (the browser applies EXIF orientation). Never enlarges.
 * A browser that cannot write `type` returns PNG; every browser can write JPEG.
 */
export async function renderImage(
  image: HTMLImageElement,
  longEdge: number,
  quality: number,
  type: 'image/jpeg' | 'image/webp',
): Promise<Blob> {
  const { naturalWidth, naturalHeight } = image;
  const scale = Math.min(1, longEdge / Math.max(naturalWidth, naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(naturalWidth * scale));
  canvas.height = Math.max(1, Math.floor(naturalHeight * scale));

  try {
    const context = canvas.getContext('2d');
    if (!context) throw new ImageError('ENCODE_FAILED');
    // JPEG has no transparency; without this, transparent areas turn black.
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
    if (!blob) throw new ImageError('ENCODE_FAILED');
    return blob;
  } finally {
    // Safari keeps the pixel buffer until the canvas is resized or collected.
    canvas.width = 0;
    canvas.height = 0;
  }
}

export const renderJpeg = (image: HTMLImageElement, longEdge: number, quality: number): Promise<Blob> =>
  renderImage(image, longEdge, quality, 'image/jpeg');
