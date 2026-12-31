import { ImageError } from './image-error';

/** Decodes `blob` with the browser and passes the image to `use`. The object URL never outlives the call. */
export async function withImage<T>(
  blob: Blob,
  use: (image: HTMLImageElement) => Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode().catch((cause: unknown) => {
      throw new ImageError('DECODE_FAILED', { cause });
    });
    signal?.throwIfAborted();
    return await use(image);
  } finally {
    URL.revokeObjectURL(url);
  }
}
