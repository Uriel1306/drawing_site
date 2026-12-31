import type { Pricing } from './config';

export type PricingErrorReason = 'UNKNOWN_SIZE' | 'TOO_MANY_FIGURES' | 'INVALID_COUNT';

export class PricingError extends Error {
  constructor(readonly reason: PricingErrorReason) {
    super(reason);
    this.name = 'PricingError';
  }
}

/** Price of one order item in whole ILS (SPEC §3). A count of 0 is charged as 1. */
export function calculateItemTotal(pricing: Pricing, item: { sizeId: string; figuresCount: number }): number {
  const { sizeId, figuresCount } = item;
  if (!Number.isInteger(figuresCount) || figuresCount < 0) throw new PricingError('INVALID_COUNT');
  if (figuresCount > pricing.maxFiguresPerImage) throw new PricingError('TOO_MANY_FIGURES');

  const size = pricing.sizes.find((candidate) => candidate.id === sizeId);
  if (!size) throw new PricingError('UNKNOWN_SIZE');

  return size.priceIls + pricing.extraFigureFeeIls * (Math.max(1, figuresCount) - 1);
}
