import { MAX_ITEM_NOTES_LENGTH, UPLOAD_GRACE_SECONDS, type Pricing } from '@shira/shared';
import { describe, expect, it } from 'vitest';
import { EXPIRY_MARGIN_SECONDS, resolveCartItem, summarizeCart } from './resolve';
import { CART_SCHEMA_VERSION, type CartItem } from './schema';
import { CART_STORAGE_KEY, type StorageLike } from './storage';
import { createCartStore } from './store';

const SIG = 'a'.repeat(64);
const item = (id: string, changes: Partial<CartItem> = {}): CartItem => ({
  objectKeys: { raw: `private-orders/${id}.jpg`, display: `private-orders/${id}.jpg`, thumb: `private-orders/${id}-t.jpg` },
  previewPath: `/api/media/private/private-orders%2F${id}-t.jpg?exp=2000000000&sig=${SIG}`,
  uploadedAt: 1_800_000_000,
  sizeId: 'small',
  frame: 'שחור',
  selectedFiguresCount: 2,
  notes: '',
  ...changes,
});

function memoryStorage(initial?: unknown): StorageLike & { value: string | null } {
  return {
    value: initial === undefined ? null : typeof initial === 'string' ? initial : JSON.stringify(initial),
    getItem() {
      return this.value;
    },
    setItem(_key: string, value: string) {
      this.value = value;
    },
  };
}

const saved = (items: unknown[], schemaVersion = CART_SCHEMA_VERSION) => ({ schemaVersion, items });

describe('cart store', () => {
  it('survives a reload', () => {
    const storage = memoryStorage();
    createCartStore(storage).add(item('a', { notes: '  כלב  ' }));

    const { items, notice } = createCartStore(storage).getSnapshot();
    expect(items).toEqual([item('a', { notes: 'כלב' })]);
    expect(notice).toBeNull();
    expect(JSON.parse(storage.value!).schemaVersion).toBe(CART_SCHEMA_VERSION);
  });

  it('adds the same upload only once', () => {
    const store = createCartStore(memoryStorage());
    store.add(item('a'));
    const before = store.getSnapshot();
    store.add(item('a', { sizeId: 'large' }));
    expect(store.getSnapshot()).toBe(before);
    expect(before.items).toHaveLength(1);
  });

  it('removes by raw key and tells subscribers', () => {
    const store = createCartStore(memoryStorage(saved([item('a'), item('b')])));
    let calls = 0;
    const stop = store.subscribe(() => (calls += 1));
    store.remove(item('a').objectKeys.raw);
    expect(store.getSnapshot().items).toEqual([item('b')]);
    stop();
    store.remove(item('b').objectKeys.raw);
    expect(calls).toBe(1);
  });

  it('keeps an item another tab added in the meantime', () => {
    const storage = memoryStorage();
    const [first, second] = [createCartStore(storage), createCartStore(storage)];
    first.add(item('a'));
    second.add(item('b'));
    expect(second.getSnapshot().items).toHaveLength(2);

    first.syncFromStorage();
    expect(first.getSnapshot().items).toHaveLength(2);
  });

  it.each([
    ['broken JSON', '{oops'],
    ['an older version', saved([item('a')], 0)],
    ['an unsigned preview link', saved([item('a', { previewPath: '/api/media/private/private-orders%2Fa.jpg' })])],
    ['a foreign preview link', saved([item('a', { previewPath: 'https://example.com/a.jpg' })])],
    ['a foreign object key', saved([item('a', { objectKeys: { raw: 'x', display: 'x', thumb: 'x' } })])],
    ['too long notes', saved([item('a', { notes: 'x'.repeat(MAX_ITEM_NOTES_LENGTH + 1) })])],
  ])('starts empty on %s and works afterwards', (_name, content) => {
    const storage = memoryStorage(content);
    const store = createCartStore(storage);
    expect(store.getSnapshot()).toEqual({ items: [], notice: 'reset' });
    store.add(item('b'));
    expect(createCartStore(storage).getSnapshot().items).toEqual([item('b')]);
  });

  it('never overwrites a cart written by a newer version of the site', () => {
    const storage = memoryStorage(saved([{ future: true }], CART_SCHEMA_VERSION + 1));
    const before = storage.value;
    const store = createCartStore(storage);
    store.add(item('a'));
    expect(store.getSnapshot()).toEqual({ items: [item('a')], notice: 'newer' });
    expect(storage.value).toBe(before);
  });

  it.each([
    ['no storage', null],
    ['getItem throws', { getItem: () => { throw new Error('SecurityError'); }, setItem: () => {} }],
    ['setItem throws', { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } }],
  ])('falls back to memory: %s', (_name, storage) => {
    const store = createCartStore(storage);
    store.add(item('a'));
    store.add(item('b'));
    store.remove(item('a').objectKeys.raw);
    store.syncFromStorage();
    expect(store.getSnapshot()).toEqual({ items: [item('b')], notice: 'memory' });
  });

  it('uses one storage key', () => {
    expect(CART_STORAGE_KEY).toBe('shira.cart');
  });
});

const pricing: Pricing = {
  sizes: [{ id: 'small', label: 'קטן', dimensions: '13×18 ס״מ', priceIls: 100 }],
  frames: ['שחור'],
  extraFigureFeeIls: 50,
  maxFiguresPerImage: 5,
};

describe('resolveCartItem', () => {
  const now = 1_800_000_100;

  it('computes the price from the current config', () => {
    expect(resolveCartItem(item('a'), pricing, now)).toMatchObject({ status: 'ready', total: 150 });
    expect(resolveCartItem(item('a'), { ...pricing, extraFigureFeeIls: 60 }, now)).toMatchObject({ total: 160 });
  });

  it.each([
    ['size', { sizeId: 'gone' }],
    ['frame', { frame: 'זהב' }],
    ['figure count', { selectedFiguresCount: 6 }],
  ])('reports a %s that is no longer offered', (_name, changes) => {
    expect(resolveCartItem(item('a', changes), pricing, now)).toEqual({ status: 'unavailable' });
  });

  it('expires half an hour before the server would refuse the upload', () => {
    const edge = item('a').uploadedAt + UPLOAD_GRACE_SECONDS - EXPIRY_MARGIN_SECONDS;
    expect(resolveCartItem(item('a'), pricing, edge - 1).status).toBe('ready');
    expect(resolveCartItem(item('a'), pricing, edge)).toEqual({ status: 'expired' });
  });

  it('leaves unusable items out of the total', () => {
    const summary = summarizeCart([item('a'), item('b', { sizeId: 'gone' })], pricing, now);
    expect(summary).toMatchObject({ total: 150, hasProblems: true });
    expect(summarizeCart([item('a')], pricing, now)).toMatchObject({ total: 150, hasProblems: false });
  });
});
