import { calculateItemTotal, PricingError, UPLOAD_GRACE_SECONDS, type Pricing, type Size } from '@shira/shared';
import type { CartItem } from './schema';

/** Leaves time to finish checkout. The server makes the final decision. */
export const EXPIRY_MARGIN_SECONDS = 30 * 60;

export const isUploadExpired = (uploadedAt: number, now: number) =>
  now >= uploadedAt + UPLOAD_GRACE_SECONDS - EXPIRY_MARGIN_SECONDS;

export type ResolvedItem =
  | { status: 'ready'; size: Size; total: number }
  | { status: 'expired' }
  /** The size, frame or figure count is no longer offered. */
  | { status: 'unavailable' };

export function resolveCartItem(item: CartItem, pricing: Pricing, now: number): ResolvedItem {
  if (isUploadExpired(item.uploadedAt, now)) return { status: 'expired' };

  const size = pricing.sizes.find((candidate) => candidate.id === item.sizeId);
  if (!size || !pricing.frames.includes(item.frame)) return { status: 'unavailable' };
  try {
    const total = calculateItemTotal(pricing, { sizeId: item.sizeId, figuresCount: item.selectedFiguresCount });
    return { status: 'ready', size, total };
  } catch (error) {
    if (error instanceof PricingError) return { status: 'unavailable' };
    throw error;
  }
}

export function summarizeCart(items: CartItem[], pricing: Pricing, now: number) {
  const lines = items.map((item) => ({ item, resolved: resolveCartItem(item, pricing, now) }));
  return {
    lines,
    total: lines.reduce((sum, { resolved }) => sum + (resolved.status === 'ready' ? resolved.total : 0), 0),
    hasProblems: lines.some(({ resolved }) => resolved.status !== 'ready'),
  };
}
