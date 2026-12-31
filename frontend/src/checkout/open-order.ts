import { z } from 'zod';
import type { StorageLike } from '../cart/storage';

export const OPEN_ORDER_KEY = 'shira.openOrder';

const openOrderSchema = z.object({
  schemaVersion: z.literal(1),
  /** The unguessable id, never the order number: whoever has it can read the order's status. */
  orderId: z.uuid(),
  /** `objectKeys.raw` of the items in this order; only these leave the cart once it is paid. */
  itemKeys: z.array(z.string()),
});

export interface OpenOrder {
  orderId: string;
  itemKeys: string[];
}

export type OpenOrderStore = ReturnType<typeof createOpenOrderStore>;

/** The order the customer left to pay for. Kept until it is known to be paid or replaced. */
export function createOpenOrderStore(storage: (StorageLike & Pick<Storage, 'removeItem'>) | null) {
  let memory: OpenOrder | null = null;

  function load(): OpenOrder | null {
    try {
      const raw = storage?.getItem(OPEN_ORDER_KEY);
      if (!raw) return memory;
      const { orderId, itemKeys } = openOrderSchema.parse(JSON.parse(raw));
      return { orderId, itemKeys };
    } catch {
      return memory;
    }
  }

  return {
    load,
    save(order: OpenOrder) {
      memory = order;
      try {
        storage?.setItem(OPEN_ORDER_KEY, JSON.stringify({ schemaVersion: 1, ...order }));
      } catch {
        // Blocked storage: the return address carries the id as well.
      }
    },
    /** Does nothing if another order has been opened since. */
    clear(orderId: string) {
      if (load()?.orderId !== orderId) return;
      memory = null;
      try {
        storage?.removeItem(OPEN_ORDER_KEY);
      } catch {
        // Nothing was stored.
      }
    },
  };
}
