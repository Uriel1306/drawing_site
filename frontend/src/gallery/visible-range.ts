export interface Edges {
  left: number;
  right: number;
}

/** Zero-based indexes. */
export interface Range {
  first: number;
  last: number;
}

/** A slide counts once most of it can be seen; one that only peeks in does not. */
const MOSTLY = 0.6;

export function visibleRange(slides: Edges[], track: Edges): Range {
  const shares = slides.map(
    ({ left, right }) => (Math.min(right, track.right) - Math.max(left, track.left)) / (right - left),
  );
  const inView = shares.map((share) => share >= MOSTLY);
  if (inView.includes(true)) return { first: inView.indexOf(true), last: inView.lastIndexOf(true) };

  const best = Math.max(0, shares.indexOf(Math.max(...shares)));
  return { first: best, last: best };
}

export const formatRange = ({ first, last }: Range, total: number) =>
  `${first === last ? first + 1 : `${first + 1}–${last + 1}`} / ${total}`;
