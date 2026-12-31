import { cartItemSchema, type CartItem } from './schema';
import { loadCart, saveCart, type StorageLike } from './storage';

/**
 * `memory`: the cart lasts until the page closes. `reset`: an unreadable cart was emptied.
 * `newer`: this tab is outdated and must be refreshed.
 */
export type CartNotice = 'memory' | 'reset' | 'newer' | null;

export interface CartSnapshot {
  items: CartItem[];
  notice: CartNotice;
}

export type CartStore = ReturnType<typeof createCartStore>;

export function createCartStore(storage: StorageLike | null) {
  const listeners = new Set<() => void>();
  let memoryOnly = false;
  let snapshot: CartSnapshot = { items: [], notice: null };

  function publish(next: CartSnapshot) {
    snapshot = next;
    for (const listener of listeners) listener();
  }

  /** The latest saved cart, or the one in memory when storage is off limits. */
  function read(): CartSnapshot {
    if (memoryOnly) return snapshot;
    const result = loadCart(storage);
    if (result.status === 'ok') return { items: result.items, notice: snapshot.notice };
    if (result.status === 'reset') return { items: [], notice: 'reset' };
    memoryOnly = true;
    return { items: snapshot.items, notice: result.status === 'newer' ? 'newer' : 'memory' };
  }

  /** Starts from storage, not from this tab's copy, so tabs do not undo each other's changes. */
  function change(update: (items: CartItem[]) => CartItem[]) {
    const current = read();
    const items = update(current.items);
    if (items === current.items) {
      if (current.items.length !== snapshot.items.length) publish(current);
      return;
    }
    if (!memoryOnly && !saveCart(storage, items)) {
      memoryOnly = true;
      current.notice = 'memory';
    }
    publish({ items, notice: current.notice === 'reset' ? null : current.notice });
  }

  snapshot = read();

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Adding the same upload twice changes nothing. */
    add(item: CartItem) {
      const parsed = cartItemSchema.parse(item);
      change((items) =>
        items.some((other) => other.objectKeys.raw === parsed.objectKeys.raw) ? items : [...items, parsed],
      );
    },
    remove(rawKey: string) {
      change((items) => {
        const rest = items.filter((item) => item.objectKeys.raw !== rawKey);
        return rest.length === items.length ? items : rest;
      });
    },
    /** Call when another tab wrote to storage. */
    syncFromStorage() {
      if (!memoryOnly) publish(read());
    },
  };
}
