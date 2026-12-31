/** How far each card sticks out from behind the one before it, in pixels: one full touch target. */
export const PEEK = 44;
const MAX_PEEKING = 3;
const OPACITY = [1, 0.75, 0.5, 0.3];

const peeking = (count: number) => Math.min(MAX_PEEKING, count - 1);

/** The active portrait and the next few, front to back. Circular, so the stack never runs out at the end. */
export const visibleCards = (active: number, count: number): number[] =>
  Array.from({ length: peeking(count) + 1 }, (_, depth) => (active + depth) % count);

/** Portraits that are neither active nor peeking. */
export const hiddenCount = (count: number): number => count - 1 - peeking(count);

export const stackWidth = (size: number, count: number): number => size + PEEK * peeking(count);

export const step = (active: number, by: 1 | -1, count: number): number => (active + by + count) % count;

/** Scaled around the edge that sticks out, so the visible strip is exactly `PEEK` wide at every depth. */
export const peekStyle = (depth: number) => ({
  shift: PEEK * depth,
  scale: 1 - 0.06 * depth,
  opacity: OPACITY[depth] ?? 0,
  zIndex: MAX_PEEKING - depth,
});
