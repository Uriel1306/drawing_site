import { ImageError } from './image-error';

/** Generous for a large photo on a slow phone. */
const DECODE_TIMEOUT_MS = 60_000;

/** Decodes HEIC/HEIF to a full-size JPEG. The decoder is several MB, so it is downloaded on first use only. */
export async function decodeHeic(blob: Blob): Promise<Blob> {
  const { heicTo } = await import('heic-to/csp').catch((cause: unknown) => {
    throw new ImageError('DECODER_LOAD_FAILED', { cause });
  });

  // If its worker crashes, heic-to only logs the error and never settles, which would block the photo queue.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('HEIC decoder timed out')), DECODE_TIMEOUT_MS);
  });
  try {
    return await Promise.race([heicTo({ blob, type: 'image/jpeg', quality: 0.92 }), timeout]);
  } catch (cause) {
    throw new ImageError('DECODE_FAILED', { cause });
  } finally {
    clearTimeout(timer);
  }
}
