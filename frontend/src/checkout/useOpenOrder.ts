import { useEffect, useSyncExternalStore } from 'react';
import { fetchOrderStatus } from '../api';
import { browserStorage } from '../cart/storage';
import { cartStore } from '../cart/useCart';
import { createOpenOrderStore } from './open-order';
import { settlePaidOrder } from './settle';
import { classifyStatus, type PaymentCheck } from './wait-for-payment';

export const openOrderStore = createOpenOrderStore(browserStorage());

export const settlePaid = (orderId: string) => settlePaidOrder(orderId, { cart: cartStore, openOrder: openOrderStore });

/** What became of the open order since the last visit. */
let current: PaymentCheck | null = null;
let checking = false;
const listeners = new Set<() => void>();

function publish(next: PaymentCheck | null) {
  current = next;
  for (const listener of listeners) listener();
}

/** Asks once about an order left unfinished, for example because the tab was closed after paying. */
export async function checkOpenOrder(): Promise<void> {
  const open = openOrderStore.load();
  if (!open || checking) return;
  checking = true;
  try {
    const check = classifyStatus(await fetchOrderStatus(open.orderId));
    if (check.kind === 'paid') settlePaid(open.orderId);
    if (check.kind === 'cancelled') openOrderStore.clear(open.orderId);
    publish(check);
  } catch (error) {
    // Not urgent: the next visit asks again.
    console.error(error);
  } finally {
    checking = false;
  }
}

export const dismissOpenOrder = () => publish(null);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const useOpenOrder = () => useSyncExternalStore(subscribe, () => current);

/** Once per page load, except on the confirmation page, which follows the order by itself. */
export function useOpenOrderCheck() {
  useEffect(() => {
    if (window.location.pathname !== '/order-confirmation') void checkOpenOrder();
  }, []);
}

