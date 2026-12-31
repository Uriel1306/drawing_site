import { describe, expect, it } from 'vitest';
import { formatRange, visibleRange, type Edges } from './visible-range';

/** Slides laid out from right to left, as in RTL. */
const slides = (count: number, width: number, gap: number, scrolled = 0): Edges[] =>
  Array.from({ length: count }, (_, index) => {
    const right = 1000 + scrolled - index * (width + gap);
    return { left: right - width, right };
  });

describe('visibleRange', () => {
  it('finds two slides side by side', () => {
    expect(visibleRange(slides(8, 480, 40), { left: 0, right: 1000 })).toEqual({ first: 0, last: 1 });
    expect(visibleRange(slides(8, 480, 40, 1040), { left: 0, right: 1000 })).toEqual({ first: 2, last: 3 });
  });

  it('does not count a slide that only peeks in', () => {
    expect(visibleRange(slides(8, 880, 24), { left: 0, right: 1000 })).toEqual({ first: 0, last: 0 });
  });

  it('picks the most visible slide in the middle of a swipe', () => {
    expect(visibleRange(slides(3, 1000, 0, 450), { left: 0, right: 1000 })).toEqual({ first: 0, last: 0 });
    expect(visibleRange(slides(3, 1000, 0, 550), { left: 0, right: 1000 })).toEqual({ first: 1, last: 1 });
  });

  it('survives an empty track', () => {
    expect(visibleRange([], { left: 0, right: 0 })).toEqual({ first: 0, last: 0 });
  });
});

describe('formatRange', () => {
  it('shows one number or a range', () => {
    expect(formatRange({ first: 0, last: 0 }, 8)).toBe('1 / 8');
    expect(formatRange({ first: 0, last: 1 }, 8)).toBe('1–2 / 8');
  });
});
