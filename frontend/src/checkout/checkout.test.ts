import { MAX_ITEMS_PER_ORDER, type OrderStatus } from '@shira/shared';
import { describe, expect, it, vi } from 'vitest';
import { ApiRequestError } from '../api';
import type { CartItem } from '../cart/schema';
import { createCartStore } from '../cart/store';
import { toCheckoutError } from './errors';
import { createOpenOrderStore, OPEN_ORDER_KEY } from './open-order';
import { settlePaidOrder } from './settle';
import { waitForPayment } from './wait-for-payment';

const ID = '3f2b1c9e-0000-4000-8000-000000000001';
const OTHER = '3f2b1c9e-0000-4000-8000-000000000002';

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
}

const item = (name: string): CartItem => ({
  objectKeys: { raw: `private-orders/${name}`, display: `private-orders/${name}`, thumb: `private-orders/${name}-t` },
  previewPath: null,
  uploadedAt: 1,
  sizeId: 'small',
  frame: 'שחור',
  selectedFiguresCount: 1,
  notes: '',
});

const status = (changes: Partial<OrderStatus> = {}): OrderStatus => ({
  orderNumber: 'SB-2026-ABCDEF',
  paymentStatus: 'pending_payment',
  totalIls: 100,
  receiptRef: null,
  receiptUrl: null,
  needsAttention: false,
  ...changes,
});

describe('open order storage', () => {
  it('survives a reload and is cleared only by its own order', () => {
    const storage = memoryStorage();
    createOpenOrderStore(storage).save({ orderId: ID, itemKeys: ['private-orders/a'] });
    const store = createOpenOrderStore(storage);
    expect(store.load()).toEqual({ orderId: ID, itemKeys: ['private-orders/a'] });
    store.clear(OTHER);
    expect(store.load()).not.toBeNull();
    store.clear(ID);
    expect(storage.values.has(OPEN_ORDER_KEY)).toBe(false);
  });

  it.each(['{oops', '{}', '{"schemaVersion":1,"orderId":"SB-2026-ABCDEF","itemKeys":[]}', '{"schemaVersion":9}'])('ignores %s', (raw) => {
    const storage = memoryStorage();
    storage.values.set(OPEN_ORDER_KEY, raw);
    expect(createOpenOrderStore(storage).load()).toBeNull();
  });

  it('works for the visit when storage is blocked', () => {
    const blocked = () => {
      throw new Error('SecurityError');
    };
    for (const storage of [null, { getItem: blocked, setItem: blocked, removeItem: blocked }]) {
      const store = createOpenOrderStore(storage);
      store.save({ orderId: ID, itemKeys: [] });
      expect(store.load()?.orderId).toBe(ID);
      store.clear(ID);
      expect(store.load()).toBeNull();
    }
  });
});

describe('settlePaidOrder', () => {
  it('removes exactly the paid items, also for other tabs', () => {
    const storage = memoryStorage();
    const cart = createCartStore(storage);
    const otherTab = createCartStore(storage);
    for (const name of ['a', 'b', 'added-later']) cart.add(item(name));
    const openOrder = createOpenOrderStore(storage);
    openOrder.save({ orderId: ID, itemKeys: ['private-orders/a', 'private-orders/b'] });

    settlePaidOrder(OTHER, { cart, openOrder });
    expect(cart.getSnapshot().items).toHaveLength(3);

    settlePaidOrder(ID, { cart, openOrder });
    expect(cart.getSnapshot().items).toEqual([item('added-later')]);
    expect(openOrder.load()).toBeNull();
    otherTab.syncFromStorage();
    expect(otherTab.getSnapshot().items).toEqual([item('added-later')]);
  });
});

describe('the cart limit', () => {
  it('refuses one portrait too many', () => {
    const cart = createCartStore(memoryStorage());
    for (let index = 0; index < MAX_ITEMS_PER_ORDER; index += 1) expect(cart.add(item(`p${index}`))).toBe(true);
    expect(cart.add(item('p0'))).toBe(true);
    expect(cart.add(item('extra'))).toBe(false);
    expect(cart.getSnapshot().items).toHaveLength(MAX_ITEMS_PER_ORDER);
  });
});

describe('waitForPayment', () => {
  function setup(answers: (OrderStatus | Error)[]) {
    let time = 0;
    const fetchStatus = vi.fn(async () => {
      const answer = answers.length > 1 ? answers.shift()! : answers[0]!;
      if (answer instanceof Error) throw answer;
      return answer;
    });
    const run = (signal = new AbortController().signal) =>
      waitForPayment(ID, {
        fetchStatus,
        signal,
        now: () => time,
        sleep: async (ms) => {
          time += ms;
        },
      });
    return { run, fetchStatus, elapsed: () => time };
  }

  it('returns as soon as the order is paid', async () => {
    const { run, fetchStatus } = setup([status(), status(), status({ paymentStatus: 'paid' })]);
    expect(await run()).toMatchObject({ kind: 'paid', status: { orderNumber: 'SB-2026-ABCDEF' } });
    expect(fetchStatus).toHaveBeenCalledTimes(3);
  });

  it('gives up after 40 seconds and about 20 requests', async () => {
    const { run, fetchStatus, elapsed } = setup([status()]);
    expect(await run()).toMatchObject({ kind: 'waiting', status: { orderNumber: 'SB-2026-ABCDEF' } });
    expect(elapsed()).toBe(40_000);
    expect(fetchStatus.mock.calls.length).toBeLessThanOrEqual(21);
  });

  it('keeps asking through a lost connection or a busy server', async () => {
    const { run } = setup([new ApiRequestError('NETWORK'), new ApiRequestError('RATE_LIMITED', 5), status({ paymentStatus: 'paid' })]);
    expect((await run()).kind).toBe('paid');
    expect(await setup([new ApiRequestError('NETWORK')]).run()).toEqual({ kind: 'waiting', status: null });
  });

  it.each<[string, OrderStatus | Error, string]>([
    ['flagged', status({ needsAttention: true }), 'attention'],
    ['flagged after cancelling', status({ paymentStatus: 'cancelled', needsAttention: true }), 'attention'],
    ['replaced', status({ paymentStatus: 'cancelled' }), 'cancelled'],
    ['unknown', new ApiRequestError('NOT_FOUND'), 'not-found'],
  ])('stops at once for an order that is %s', async (_name, answer, kind) => {
    const { run, fetchStatus } = setup([answer]);
    expect((await run()).kind).toBe(kind);
    expect(fetchStatus).toHaveBeenCalledTimes(1);
  });

  it('stops when the page is left', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(setup([status()]).run(controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
  });
});

describe('toCheckoutError', () => {
  it('names the items the server refused', () => {
    const fields = { 'items.0': 'x', 'items.2': 'x' };
    expect(toCheckoutError(new ApiRequestError('ALREADY_ORDERED', null, undefined, fields), 0)).toMatchObject({ kind: 'items', items: [0, 2] });
    expect(toCheckoutError(new ApiRequestError('UPLOAD_EXPIRED', null, undefined, fields), 0)).toMatchObject({ kind: 'items', items: [0, 2] });
    expect(toCheckoutError(new ApiRequestError('VALIDATION_FAILED', null, undefined, { 'items.1.frame': 'x' }), 0)).toMatchObject({ kind: 'items', items: [1] });
  });

  it.each(['NETWORK', 'PAYMENT_FAILED', 'INTERNAL', 'VALIDATION_FAILED'] as const)('treats %s as a general error', (code) => {
    expect(toCheckoutError(new ApiRequestError(code), 0).kind).toBe('system');
  });

  it('separates a price change and a rate limit', () => {
    expect(toCheckoutError(new ApiRequestError('PRICE_CHANGED'), 0).kind).toBe('price');
    expect(toCheckoutError(new ApiRequestError('RATE_LIMITED', 90), 1000)).toMatchObject({ kind: 'system', retryAt: 1090 });
  });
});
