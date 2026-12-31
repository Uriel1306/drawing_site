import type { CartStore } from '../cart/store';
import type { OpenOrderStore } from './open-order';

/** Call only once the server says the order is paid. Items added to the cart since then stay. */
export function settlePaidOrder(orderId: string, { cart, openOrder }: { cart: CartStore; openOrder: OpenOrderStore }) {
  const open = openOrder.load();
  if (open?.orderId !== orderId) return;
  cart.removeAll(open.itemKeys);
  openOrder.clear(orderId);
}
