import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyPayment } from '../backend/src/services/apply-payment';
import { nowSeconds } from '../backend/src/lib/time';
import { configSnapshotSchema, orderResponseSchema, UPLOAD_GRACE_SECONDS } from '../shared/src';
import { orderItem, orderRequest, photoKeys } from './helpers/orders';
import { createShop, errorOf } from './helpers/shop';

const paid = (orderId: string, amountIls = 100, paymentRef = 'ref-1') => ({ orderId, paymentRef, amountIls, outcome: 'paid' as const });

afterEach(() => vi.restoreAllMocks());

describe('POST /api/orders', () => {
  it('stores the order, its items, notes and photos', async () => {
    const shop = createShop();
    await shop.upload('a');
    const items = [orderItem('a', { sizeId: 'large', frame: 'עץ', selectedFiguresCount: 3, notes: ' בלי הרקע ' })];
    const response = await shop.postOrder(orderRequest(['a'], { items, expectedTotalIls: 250 }));

    expect(response.status).toBe(201);
    const body = orderResponseSchema.parse(await response.json());
    expect(body.orderNumber).toMatch(/^SB-\d{4}-[A-HJ-NP-Z2-9]{6}$/);
    expect(await shop.order(body.orderId)).toMatchObject({
      payment_status: 'pending_payment',
      customer_first_name: 'נועה',
      customer_phone: '+972521234567',
      customer_notes: null,
      total_ils: 250,
      payment_provider: 'mock',
      payment_issue: null,
    });
    expect(await shop.all('SELECT * FROM order_items')).toMatchObject([
      {
        size_label: 'ציור גדול',
        frame_label: 'עץ',
        base_price_ils: 150,
        extra_figure_fee_ils: 50,
        figures_count: 3,
        item_total_ils: 250,
        item_notes: 'בלי הרקע',
        raw_object_key: photoKeys('a').raw,
        display_object_key: photoKeys('a').raw,
      },
    ]);
    expect(Object.values(await shop.claims())).toEqual([body.orderId, body.orderId]);
  });

  it('reads the config once and keeps that snapshot when the config changes', async () => {
    const shop = createShop();
    await shop.upload('a');
    const { orderId } = await shop.placeOrder(orderRequest(['a']));
    expect(shop.db.queries.filter((sql) => sql.includes('FROM site_config'))).toHaveLength(1);

    const before = (await shop.order(orderId)).config_snapshot_json as string;
    await shop.all("UPDATE site_config SET extra_figure_fee_ils = 999, business_phone = '050-0000000' RETURNING id");
    expect((await shop.order(orderId)).config_snapshot_json).toBe(before);
    expect(configSnapshotSchema.parse(JSON.parse(before))).toMatchObject({
      pricing: { extraFigureFeeIls: 50 },
      contact: { phone: '052-646-6930', turnaroundText: '7–10 ימי עסקים' },
      pickupLocation: 'חולון',
    });
  });

  it('refuses a total the customer did not see', async () => {
    const shop = createShop();
    await shop.upload('a');
    const response = await shop.postOrder(orderRequest(['a'], { expectedTotalIls: 99 }));
    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe('PRICE_CHANGED');
    expect(await shop.all('SELECT * FROM orders')).toEqual([]);
  });

  it.each([
    ['sizeId', { sizeId: 'gone' }],
    ['frame', { frame: 'זהב' }],
    ['selectedFiguresCount', { selectedFiguresCount: 6 }],
  ])('names an item whose %s is not offered', async (field, changes) => {
    const shop = createShop();
    await shop.upload('a');
    const response = await shop.postOrder(orderRequest(['a'], { items: [orderItem('a', changes)] }));
    expect(response.status).toBe(400);
    expect(await errorOf(response)).toMatchObject({ code: 'VALIDATION_FAILED', fieldErrors: { [`items.0.${field}`]: expect.any(String) } });
  });

  it('reports invalid fields and broken JSON', async () => {
    const shop = createShop();
    const request = orderRequest(['a']);
    const response = await shop.postOrder({ ...request, customer: { ...request.customer, phone: '123' } });
    expect(response.status).toBe(400);
    expect((await errorOf(response)).fieldErrors).toHaveProperty(['customer.phone']);
    expect((await shop.request('/api/orders', { method: 'POST', body: '{oops' })).status).toBe(400);
  });

  it.each<[string, (shop: ReturnType<typeof createShop>) => Promise<unknown>]>([
    ['is unknown', async () => {}],
    ['expired', (shop) => shop.upload('b', { age: UPLOAD_GRACE_SECONDS + 1 })],
    ['is missing from R2', async (shop) => {
      await shop.upload('b');
      shop.r2.objects.delete(photoKeys('b').raw);
    }],
    ['cannot be displayed', (shop) => shop.upload('b', { heic: true })],
  ])('names the item whose photo %s and writes nothing', async (_name, prepare) => {
    const shop = createShop();
    await shop.upload('a');
    await prepare(shop);
    const response = await shop.postOrder(orderRequest(['a', 'b']));
    expect(response.status).toBe(409);
    expect(await errorOf(response)).toMatchObject({ code: 'UPLOAD_EXPIRED', fieldErrors: { 'items.1': expect.any(String) } });
    expect(await shop.all('SELECT * FROM orders')).toEqual([]);
    expect((await shop.claims())[photoKeys('a').raw]).toBeNull();
  });

  it('refuses a thumbnail sent as the photo of another item', async () => {
    const shop = createShop();
    await shop.upload('a');
    await shop.upload('b');
    const keys = { raw: photoKeys('b').thumb, display: photoKeys('b').thumb, thumb: photoKeys('a').thumb };
    const response = await shop.postOrder(orderRequest(['a'], { items: [orderItem('a', { objectKeys: keys })] }));
    expect((await errorOf(response)).code).toBe('UPLOAD_EXPIRED');
  });

  it('returns the open order for the same request, even when sent in parallel', async () => {
    const shop = createShop();
    await shop.upload('a');
    const responses = await Promise.all([1, 2, 3].map(() => shop.postOrder(orderRequest(['a']))));
    expect(responses.map((response) => response.status).sort()).toEqual([200, 200, 201]);
    const ids = await Promise.all(responses.map(async (response) => ((await response.json()) as { orderId: string }).orderId));
    expect(new Set(ids).size).toBe(1);
    expect(await shop.all('SELECT * FROM orders')).toHaveLength(1);
  });

  it('replaces the open order when the cart or the customer changed', async () => {
    const shop = createShop();
    await shop.upload('a');
    await shop.upload('b');
    const first = await shop.placeOrder(orderRequest(['a']));
    const second = await shop.placeOrder(orderRequest(['a', 'b']));

    expect((await shop.order(first.orderId)).payment_status).toBe('cancelled');
    expect(new Set(Object.values(await shop.claims()))).toEqual(new Set([second.orderId]));

    const request = orderRequest(['a', 'b']);
    const third = await shop.placeOrder({ ...request, customer: { ...request.customer, email: 'new@example.test' } });
    expect(third.orderId).not.toBe(second.orderId);
    expect((await shop.order(second.orderId)).payment_status).toBe('cancelled');
  });

  it('never takes photos from an order that was paid first', async () => {
    const shop = createShop();
    await shop.upload('a');
    await shop.upload('b');
    const { orderId } = await shop.placeOrder(orderRequest(['a']));
    await applyPayment(shop.db, paid(orderId), nowSeconds());

    const response = await shop.postOrder(orderRequest(['a', 'b']));
    expect(response.status).toBe(409);
    expect(await errorOf(response)).toMatchObject({ code: 'ALREADY_ORDERED', fieldErrors: { 'items.0': expect.any(String) } });
    expect((await shop.order(orderId)).payment_status).toBe('paid');
    expect(await shop.claims()).toMatchObject({ [photoKeys('a').raw]: orderId, [photoKeys('b').raw]: null });
  });

  it('aborts as a whole when the payment lands between the check and the batch', async () => {
    const shop = createShop();
    await shop.upload('a');
    await shop.upload('b');
    const { orderId } = await shop.placeOrder(orderRequest(['a']));

    const batch = shop.db.batch.bind(shop.db);
    let raced = false;
    vi.spyOn(shop.db, 'batch').mockImplementation(async (statements) => {
      if (!raced) {
        raced = true;
        expect(await applyPayment(shop.db, paid(orderId), nowSeconds())).toBe('paid');
      }
      return batch(statements);
    });

    const response = await shop.postOrder(orderRequest(['a', 'b']));
    expect((await errorOf(response)).code).toBe('ALREADY_ORDERED');
    expect(await shop.order(orderId)).toMatchObject({ payment_status: 'paid', payment_issue: null });
    expect(await shop.all('SELECT * FROM orders')).toHaveLength(1);
    expect((await shop.claims())[photoKeys('b').raw]).toBeNull();
  });

  it('flags the payment when the replacement won the race', async () => {
    const shop = createShop();
    await shop.upload('a');
    await shop.upload('b');
    const { orderId } = await shop.placeOrder(orderRequest(['a']));
    await shop.placeOrder(orderRequest(['a', 'b']));
    expect(await applyPayment(shop.db, paid(orderId), nowSeconds())).toBe('flagged');
    expect(await shop.order(orderId)).toMatchObject({ payment_status: 'cancelled', paid_at: null });
    expect(await shop.emails(orderId)).toEqual([]);
  });

  it('does not reuse or replace a flagged order', async () => {
    const shop = createShop();
    await shop.upload('a');
    const { orderId } = await shop.placeOrder(orderRequest(['a']));
    await applyPayment(shop.db, paid(orderId, 60), nowSeconds());
    expect((await errorOf(await shop.postOrder(orderRequest(['a'])))).code).toBe('ALREADY_ORDERED');
    expect((await shop.order(orderId)).payment_status).toBe('pending_payment');
  });

  it('keeps the order when the payment page fails, and reuses it next time', async () => {
    const shop = createShop();
    await shop.upload('a');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    shop.r2.failNext('put');
    const failed = await shop.postOrder(orderRequest(['a']));
    expect(failed.status).toBe(502);
    expect((await errorOf(failed)).code).toBe('PAYMENT_FAILED');
    expect((await shop.postOrder(orderRequest(['a']))).status).toBe(200);
  });

  it.each([{ PAYMENT_ADAPTER: '' }, { ENVIRONMENT: 'production' }])('writes nothing without a payment adapter: %o', async (changes) => {
    const shop = createShop(changes as Partial<Env>);
    await shop.upload('a');
    const response = await shop.postOrder(orderRequest(['a']));
    expect((await errorOf(response)).code).toBe('PAYMENT_FAILED');
    expect(await shop.all('SELECT * FROM orders')).toEqual([]);
  });

  it('limits orders per address', async () => {
    const shop = createShop();
    for (let call = 0; call < 20; call += 1) await shop.postOrder({});
    const response = await shop.postOrder({});
    expect(response.status).toBe(429);
    expect(Number(response.headers.get('Retry-After'))).toBeGreaterThan(0);
  });
});

describe('GET /api/orders/:id/status', () => {
  it('answers by id only, uncached, with nothing personal', async () => {
    const shop = createShop();
    await shop.upload('a');
    const { orderId, orderNumber } = await shop.placeOrder(orderRequest(['a']));
    const response = await shop.request(`/api/orders/${orderId}/status`);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({
      orderNumber,
      paymentStatus: 'pending_payment',
      totalIls: 100,
      receiptRef: null,
      receiptUrl: null,
      needsAttention: false,
    });
    for (const id of [orderNumber, crypto.randomUUID(), "x' OR 1=1"]) {
      const missing = await shop.request(`/api/orders/${encodeURIComponent(id)}/status`);
      expect(missing.status).toBe(404);
      expect(missing.headers.get('Cache-Control')).toBe('no-store');
    }
  });

  it('allows many full polling rounds', async () => {
    const shop = createShop();
    await shop.upload('a');
    const { orderId } = await shop.placeOrder(orderRequest(['a']));
    for (let call = 0; call < 300; call += 1) {
      expect((await shop.request(`/api/orders/${orderId}/status`)).status).toBe(200);
    }
    expect((await shop.request(`/api/orders/${orderId}/status`)).status).toBe(429);
  });
});
