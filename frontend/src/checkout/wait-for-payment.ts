import type { OrderStatus } from '@shira/shared';
import { ApiRequestError } from '../api';

const TIMEOUT_MS = 40_000;
const INTERVAL_MS = 2_000;

export type PaymentCheck =
  | { kind: 'paid' | 'attention' | 'cancelled'; status: OrderStatus }
  | { kind: 'not-found' }
  /** No answer yet. The payment may still arrive, so nothing may be cleared. */
  | { kind: 'waiting'; status: OrderStatus | null };

interface WaitOptions {
  fetchStatus: (orderId: string, signal: AbortSignal) => Promise<OrderStatus>;
  signal: AbortSignal;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

export function classifyStatus(status: OrderStatus): PaymentCheck {
  if (status.paymentStatus === 'paid') return { kind: 'paid', status };
  if (status.needsAttention) return { kind: 'attention', status };
  return { kind: status.paymentStatus === 'cancelled' ? 'cancelled' : 'waiting', status };
}

/** Asks for the order's status until something is known, for up to 40 seconds. */
export async function waitForPayment(
  orderId: string,
  { fetchStatus, signal, now = Date.now, sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)) }: WaitOptions,
): Promise<PaymentCheck> {
  const deadline = now() + TIMEOUT_MS;
  let latest: OrderStatus | null = null;
  for (;;) {
    signal.throwIfAborted();
    try {
      const check = classifyStatus(await fetchStatus(orderId, signal));
      if (check.kind !== 'waiting') return check;
      latest = check.status;
    } catch (error) {
      signal.throwIfAborted();
      if (error instanceof ApiRequestError && error.code === 'NOT_FOUND') return { kind: 'not-found' };
      // Anything else, such as a lost connection, may pass.
    }
    if (now() >= deadline) return { kind: 'waiting', status: latest };
    await sleep(Math.min(INTERVAL_MS, deadline - now()));
  }
}
