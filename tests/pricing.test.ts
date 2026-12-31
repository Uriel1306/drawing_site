import { describe, expect, it } from 'vitest';
import { calculateItemTotal, PricingError, type Pricing } from '../shared/src';

const pricing: Pricing = {
  sizes: [
    { id: 'small', label: 'small', dimensions: '13x18', priceIls: 100 },
    { id: 'large', label: 'large', dimensions: 'A4', priceIls: 150 },
  ],
  frames: ['black'],
  extraFigureFeeIls: 50,
  maxFiguresPerImage: 5,
};

const total = (sizeId: string, figuresCount: number, maxFiguresPerImage = 5) =>
  calculateItemTotal({ ...pricing, maxFiguresPerImage }, { sizeId, figuresCount });

const reasonOf = (run: () => unknown) => {
  try {
    run();
  } catch (error) {
    if (error instanceof PricingError) return error.reason;
    throw error;
  }
  return 'did not throw';
};

describe('calculateItemTotal', () => {
  it('adds the extra figure fee per figure after the first', () => {
    expect(total('small', 1)).toBe(100);
    expect(total('large', 3)).toBe(250);
    expect(total('small', 5)).toBe(300);
  });

  it('charges zero figures as one', () => {
    expect(total('small', 0)).toBe(100);
  });

  it('takes the figure limit from the config', () => {
    expect(reasonOf(() => total('small', 6))).toBe('TOO_MANY_FIGURES');
    expect(total('small', 8, 8)).toBe(450);
    expect(reasonOf(() => total('small', 9, 8))).toBe('TOO_MANY_FIGURES');
  });

  it.each([-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])('rejects a count of %s', (count) => {
    expect(reasonOf(() => total('small', count))).toBe('INVALID_COUNT');
  });

  it('rejects an unknown size', () => {
    expect(reasonOf(() => total('nope', 1))).toBe('UNKNOWN_SIZE');
  });
});
