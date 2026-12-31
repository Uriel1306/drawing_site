import { describe, expect, it } from 'vitest';
import { hiddenCount, PEEK, peekStyle, stackWidth, step, visibleCards } from './deck';

describe('portrait deck', () => {
  it.each([
    [1, 0, [0], 0, 320],
    [2, 0, [0, 1], 0, 364],
    [3, 0, [0, 1, 2], 0, 408],
    [6, 0, [0, 1, 2, 3], 2, 452],
    [20, 0, [0, 1, 2, 3], 16, 452],
    // Circular: the stack looks the same at the end as at the start.
    [2, 1, [1, 0], 0, 364],
    [6, 5, [5, 0, 1, 2], 2, 452],
    [20, 18, [18, 19, 0, 1], 16, 452],
  ])('of %i at %i shows %j, hides %i, and is %ipx wide', (count, active, cards, hidden, width) => {
    expect(visibleCards(active, count)).toEqual(cards);
    expect(hiddenCount(count)).toBe(hidden);
    expect(stackWidth(320, count)).toBe(width);
  });

  it('steps around in both directions', () => {
    expect([step(0, 1, 3), step(2, 1, 3), step(0, -1, 3), step(0, 1, 1), step(0, -1, 1)]).toEqual([1, 0, 2, 0, 0]);
  });

  it('leaves a full touch target of every card visible, smaller and fainter towards the back', () => {
    const styles = [0, 1, 2, 3].map(peekStyle);
    expect(PEEK).toBeGreaterThanOrEqual(44);
    expect(styles.map(({ shift }) => shift)).toEqual([0, 44, 88, 132]);
    for (const [index, style] of styles.entries()) {
      const next = styles[index + 1];
      if (next) expect([next.scale < style.scale, next.opacity < style.opacity, next.zIndex < style.zIndex]).toEqual([true, true, true]);
    }
  });
});
