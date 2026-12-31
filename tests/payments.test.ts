import { afterEach, describe, expect, it, vi } from 'vitest';
import { hmacHex } from '../backend/src/lib/hmac';
import { nowSeconds } from '../backend/src/lib/time';
import { applyPayment } from '../backend/src/services/apply-payment';
import { orderRequest } from './helpers/orders';
import { createShop } from './helpers/shop';

async function withOrder(changes: Partial<Env> = {}) {
  const shop = createShop(changes);
  await shop.upload('a');
  const placed = await shop.placeOrder(orderRequest(['a']));
  const payload = (body: object = {}) =>
    JSON.stringify({ orderId: placed.orderId, paymentRef: 'ref-1', amountIls: 100, outcome: 'paid', ...body });
  const callback = async (body: string, signature?: string) =>
    shop.request('/api/payments/webhook', {
      method: 'POST',
      body,
      headers: { 'X-Mock-Signature': signature ?? (await hmacHex(new TextEncoder().encode(body), 'webhook-secret')) },
    });
  const press = (action: string) => shop.request(`${placed.paymentUrl}/${action}`, { method: 'POST' });
  const issues = async () => JSON.parse(((await shop.order(placed.orderId)).payment_issue as string) ?? '[]') as object[];
  return { ...shop, ...placed, payload, callback, press, issues };
}

afterEach(() => vi.restoreAllMocks());

describe('POST /api/payments/webhook', () => {
  it('marks the order paid and mails each recipient once, however often it is sent', async () => {
    const shop = await withOrder();
    for (let call = 0; call < 3; call += 1) {
      expect((await shop.callback(shop.payload({ receipt: { ref: 'R-1', url: null } }))).status).toBe(200);
      await shop.settle();
    }
    expect(await shop.order(shop.orderId)).toMatchObject({ payment_status: 'paid', payment_ref: 'ref-1', receipt_ref: 'R-1', payment_issue: null });
    expect(await shop.emails(shop.orderId)).toMatchObject([
      { recipient: 'customer', status: 'sent', attempts: 1 },
      { recipient: 'artist', status: 'sent', attempts: 1 },
    ]);
    expect(shop.previews()).toHaveLength(2);
  });

  it('checks the signature over the exact bytes before touching the database', async () => {
    const shop = await withOrder();
    const body = shop.payload();
    const signature = await hmacHex(new TextEncoder().encode(body), 'webhook-secret');
    const queries = shop.db.queries.length;

    for (const [sent, sentSignature] of [
      [body.replace('100', '101'), signature],
      [`${body} `, signature],
      [body, 'ab'.repeat(32)],
      [body, ''],
      [body, 'not hex'],
    ] as const) {
      expect((await shop.callback(sent, sentSignature)).status).toBe(401);
    }
    expect(shop.db.queries).toHaveLength(queries);
  });

  it('refuses everything without a secret, and signed nonsense', async () => {
    const shop = await withOrder({ WEBHOOK_SECRET: '' } as Partial<Env>);
    expect((await shop.callback(shop.payload(), 'ab'.repeat(32))).status).toBe(401);
    expect((await (await withOrder()).callback('{"orderId":1}')).status).toBe(400);
  });

  it.each(['declined', 'cancelled'])('leaves an open order payable after %s, and a paid one paid', async (outcome) => {
    const shop = await withOrder();
    expect((await shop.callback(shop.payload({ outcome, paymentRef: 'x' }))).status).toBe(200);
    expect((await shop.order(shop.orderId)).payment_status).toBe('pending_payment');

    await shop.callback(shop.payload());
    expect((await shop.callback(shop.payload({ outcome }))).status).toBe(200);
    expect(await shop.order(shop.orderId)).toMatchObject({ payment_status: 'paid', payment_issue: null });
  });

  it('flags a wrong amount once, sends nothing, and still accepts the right payment', async () => {
    const shop = await withOrder();
    for (let call = 0; call < 2; call += 1) expect((await shop.callback(shop.payload({ amountIls: 60 }))).status).toBe(200);
    await shop.settle();
    expect(await shop.issues()).toEqual([{ ref: 'ref-1', amountIls: 60, at: expect.any(Number), reason: 'wrong_amount' }]);
    expect((await shop.order(shop.orderId)).payment_status).toBe('pending_payment');
    expect(await shop.emails(shop.orderId)).toEqual([]);
    expect(await (await shop.request(`/api/orders/${shop.orderId}/status`)).json()).toMatchObject({ needsAttention: true });

    await shop.callback(shop.payload({ paymentRef: 'ref-2' }));
    expect((await shop.order(shop.orderId)).payment_status).toBe('paid');
    expect(await (await shop.request(`/api/orders/${shop.orderId}/status`)).json()).toMatchObject({ needsAttention: false });
  });

  it('flags a second payment but keeps the order in production', async () => {
    const shop = await withOrder();
    await shop.callback(shop.payload());
    await shop.callback(shop.payload({ paymentRef: 'ref-2' }));
    await shop.settle();
    expect(await shop.issues()).toMatchObject([{ ref: 'ref-2', reason: 'second_payment' }]);
    expect(await shop.order(shop.orderId)).toMatchObject({ payment_status: 'paid', payment_ref: 'ref-1' });
    expect(await shop.emails(shop.orderId)).toMatchObject([{ status: 'sent' }, { status: 'sent' }]);
  });

  it('does not let one payment pay for two orders', async () => {
    const shop = await withOrder();
    await shop.upload('b');
    const other = await shop.placeOrder(orderRequest(['b']));
    await shop.callback(shop.payload());
    expect((await shop.callback(shop.payload({ orderId: other.orderId }))).status).toBe(200);
    expect(await shop.order(other.orderId)).toMatchObject({ payment_status: 'pending_payment' });
    expect((await shop.order(other.orderId)).payment_issue).toContain('reused_reference');
  });

  it('acknowledges an unknown order, and asks for a retry when the database fails', async () => {
    const shop = await withOrder();
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await shop.callback(shop.payload({ orderId: crypto.randomUUID() }))).status).toBe(200);
    expect(log).toHaveBeenCalled();
    vi.spyOn(shop.db, 'batch').mockRejectedValueOnce(new Error('D1 down'));
    expect((await shop.callback(shop.payload())).status).toBe(500);
    expect((await shop.callback(shop.payload())).status).toBe(200);
    expect((await shop.order(shop.orderId)).payment_status).toBe('paid');
  });
});

describe('the mock payment page', () => {
  it.each([{ PAYMENT_ADAPTER: 'cardcom' }, { PAYMENT_ADAPTER: '' }, { ENVIRONMENT: 'production' }, { ENVIRONMENT: '' }])(
    'does not exist with %o',
    async (changes) => {
      const shop = await withOrder();
      Object.assign(shop.env, changes);
      expect((await shop.request(shop.paymentUrl)).status).toBe(404);
      expect((await shop.press('pay')).status).toBe(404);
      expect((await shop.order(shop.orderId)).payment_status).toBe('pending_payment');
    },
  );

  it('shows the order and rejects unknown sessions and actions', async () => {
    const shop = await withOrder();
    const page = await shop.request(shop.paymentUrl);
    expect(page.headers.get('Content-Type')).toContain('text/html');
    expect(await page.text()).toContain('₪100');
    expect((await shop.request(`/api/mock-payment/${crypto.randomUUID()}`)).status).toBe(404);
    expect((await shop.press('constructor')).status).toBe(404);
  });

  it.each<[string, string, number, string | null]>([
    ['pay', 'paid', 303, 'confirmation'],
    ['twice', 'paid', 303, 'confirmation'],
    ['close', 'paid', 200, null],
    ['lost', 'pending_payment', 303, 'confirmation'],
    ['decline', 'pending_payment', 303, '/checkout'],
    ['cancel', 'pending_payment', 303, '/checkout'],
    ['wrong-amount', 'pending_payment', 303, 'confirmation'],
    ['late', 'cancelled', 303, 'confirmation'],
  ])('%s leaves the order %s', async (action, status, code, location) => {
    const shop = await withOrder();
    const response = await shop.press(action);
    await shop.settle();
    expect(response.status).toBe(code);
    if (location) {
      expect(response.headers.get('Location')).toBe(
        location === 'confirmation' ? `/order-confirmation#${shop.orderId}` : location,
      );
    }
    expect((await shop.order(shop.orderId)).payment_status).toBe(status);
    expect(await shop.issues()).toHaveLength(['wrong-amount', 'late'].includes(action) ? 1 : 0);
    expect(await shop.emails(shop.orderId)).toHaveLength(status === 'paid' ? 2 : 0);
    if (status === 'paid') expect((await shop.order(shop.orderId)).receipt_ref).toMatch(/^MOCK-R-/);
  });
});

it('applies the same result only once', async () => {
  const shop = await withOrder();
  const result = { orderId: shop.orderId, paymentRef: 'r', amountIls: 100, outcome: 'paid' as const };
  const outcomes = [await applyPayment(shop.db, result, nowSeconds()), await applyPayment(shop.db, result, nowSeconds())];
  expect(outcomes).toEqual(['paid', 'duplicate']);
});
