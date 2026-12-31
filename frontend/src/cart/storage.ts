import { CART_SCHEMA_VERSION, cartSchema, type CartItem } from './schema';

export const CART_STORAGE_KEY = 'shira.cart';

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export type LoadResult =
  | { status: 'ok' | 'reset'; items: CartItem[] }
  /** `newer`: written by a later version of the site. `blocked`: storage cannot be used. Neither may be overwritten. */
  | { status: 'newer' | 'blocked' };

/** Even reading the `localStorage` property throws when the browser blocks storage. */
export function browserStorage(): StorageLike | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadCart(storage: StorageLike | null): LoadResult {
  let raw: string | null;
  try {
    if (!storage) return { status: 'blocked' };
    raw = storage.getItem(CART_STORAGE_KEY);
  } catch {
    return { status: 'blocked' };
  }
  if (raw === null) return { status: 'ok', items: [] };

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { status: 'reset', items: [] };
  }
  const cart = cartSchema.safeParse(data);
  if (cart.success) return { status: 'ok', items: cart.data.items };

  const version = (data as { schemaVersion?: unknown } | null)?.schemaVersion;
  return typeof version === 'number' && version > CART_SCHEMA_VERSION
    ? { status: 'newer' }
    : { status: 'reset', items: [] };
}

/** False when the browser refuses, for example in private mode or when storage is full. */
export function saveCart(storage: StorageLike | null, items: CartItem[]): boolean {
  try {
    if (!storage) return false;
    storage.setItem(CART_STORAGE_KEY, JSON.stringify({ schemaVersion: CART_SCHEMA_VERSION, items }));
    return true;
  } catch {
    return false;
  }
}
