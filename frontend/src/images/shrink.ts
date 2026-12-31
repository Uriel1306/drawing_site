import { ImageError } from './image-error';

/** Encodings to try: every quality at the first edge, then at the next one. */
export interface Ladder {
  longEdges: readonly number[];
  qualities: readonly number[];
}

export const THUMB_LADDER: Ladder = { longEdges: [640, 480, 360, 270, 200], qualities: [0.8, 0.65, 0.5] };

/** The first encoding whose byte size fits. Tries each ladder step at most once. */
export async function shrinkToFit(
  encode: (longEdge: number, quality: number) => Promise<Blob>,
  { longEdges, qualities }: Ladder,
  fits: (bytes: number) => boolean,
  signal?: AbortSignal,
): Promise<Blob> {
  for (const longEdge of longEdges) {
    for (const quality of qualities) {
      signal?.throwIfAborted();
      const blob = await encode(longEdge, quality);
      if (fits(blob.size)) return blob;
    }
  }
  throw new ImageError('ENCODE_FAILED');
}
