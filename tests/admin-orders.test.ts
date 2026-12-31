import { afterEach, describe, expect, it, vi } from 'vitest';
import { nowSeconds } from '../backend/src/lib/time';
import { applyPayment } from '../backend/src/services/apply-payment';
import { cleanupOrphans } from '../backend/src/services/cleanup';
import { deliverDueEmails, deliverEmail } from '../backend/src/services/order-emails';
import { adminOrderSchema, orderListSchema, summarySchema, type AdminOrder } from '../shared/src';
import { orderItem, orderRequest, photoKeys } from './helpers/orders';
import { createShop, errorOf } from './helpers/shop';

const DAY = 24 * 60 * 60;
type Shop = ReturnType<typeof createShop>;

async function place(shop: Shop, name: string, { paid = true, changes = {}, amountIls = 100 }: { paid?: boolean; changes?: object; amountIls?: number } = {}) {
  await shop.upload(name);
  await shop.all('DELETE FROM rate_limits');
  const { orderId, orderNumber } = await shop.placeOrder(orderRequest([name], changes));
  if (paid) await pay(shop, orderId, `ref-${name}`, amountIls);
  return { id: orderId, number: orderNumber };
}
const pay = (shop: Shop, orderId: string, paymentRef: string, amountIls = 100) =>
  applyPayment(shop.db, { orderId, paymentRef, amountIls, outcome: 'paid' }, nowSeconds());

const list = async (shop: Shop, query = '') => {
  const response = await shop.admin(`/orders${query}`);
  expect(response.status).toBe(200);
  return orderListSchema.parse(await response.json());
};
const ids = async (shop: Shop, query = '') => (await list(shop, query)).orders.map((order) => order.id);
const read = async (shop: Shop, id: string): Promise<AdminOrder> => adminOrderSchema.parse(await (await shop.admin(`/orders/${id}`)).json());

afterEach(() => vi.restoreAllMocks());

describe('order list', () => {
  it('shows paid orders and open payment issues, and the rest only on request', async () => {
    const shop = createShop();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const paid = await place(shop, 'paid');
    const open = await place(shop, 'open', { paid: false });
    const flagged = await place(shop, 'flagged', { amountIls: 1 });
    const cancelled = await place(shop, 'cancelled', { paid: false });
    await shop.all("UPDATE orders SET payment_status = 'cancelled' WHERE id = ? RETURNING 1", cancelled.id);

    expect((await ids(shop)).sort()).toEqual([paid.id, flagged.id].sort());
    expect((await ids(shop, '?include=pending')).sort()).toEqual([paid.id, flagged.id, open.id].sort());
    expect(await ids(shop, '?include=pending,cancelled')).toHaveLength(4);
    const row = (await list(shop)).orders.find((order) => order.id === flagged.id);
    expect(row).toMatchObject({ openIssues: 1, paymentStatus: 'pending_payment', customerName: 'נועה לוי', itemsCount: 1 });
    expect((await shop.admin('/orders?include=everything')).status).toBe(400);
  });

  it('finds by number, name, email and any way of writing the phone', async () => {
    const shop = createShop();
    const noa = await place(shop, 'a');
    const customer = { firstName: 'דן 50%', lastName: '', phone: '054-999-8877', email: 'dan_100@example.test' };
    const dan = await place(shop, 'b', { changes: { customer } });

    for (const q of [noa.number, noa.number.toLowerCase(), noa.number.slice(-4), 'נועה לוי', '052-1234567', '0521234567', '+972 52 123', '123-4567', '\u200e052-123\u200f']) {
      expect(await ids(shop, `?q=${encodeURIComponent(q)}`), q).toEqual([noa.id]);
    }
    for (const q of ['דן', 'n_100', '0549998877']) expect(await ids(shop, `?q=${encodeURIComponent(q)}`), q).toEqual([dan.id]);
    expect(await ids(shop, `?q=${encodeURIComponent('%')}`)).toEqual([dan.id]);
    expect(await ids(shop, '?q=nobody')).toEqual([]);
    expect((await shop.admin(`/orders?q=${'x'.repeat(101)}`)).status).toBe(400);
  });

  it('filters by work status', async () => {
    const shop = createShop();
    const a = await place(shop, 'a');
    await place(shop, 'b');
    await shop.admin(`/orders/${a.id}/status`, 'PATCH', { from: 'new', to: 'in_progress' });
    expect(await ids(shop, '?fulfillment=in_progress')).toEqual([a.id]);
  });

  it('shows active orders or open payment issues with `view`, and is unchanged without it', async () => {
    const shop = createShop();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const fresh = await place(shop, 'fresh');
    const done = await place(shop, 'done');
    const dropped = await place(shop, 'dropped');
    await place(shop, 'unpaid', { paid: false });
    const flagged = await place(shop, 'flagged', { amountIls: 1 });
    await shop.admin(`/orders/${done.id}/status`, 'PATCH', { from: 'new', to: 'completed' });
    await shop.admin(`/orders/${dropped.id}/status`, 'PATCH', { from: 'new', to: 'cancelled' });

    expect((await ids(shop, '?view=active')).sort()).toEqual([fresh.id, flagged.id].sort());
    expect(await ids(shop, '?view=issues')).toEqual([flagged.id]);
    expect(await ids(shop)).toHaveLength(4);
    expect(await ids(shop, `?view=active&q=${done.number}`)).toEqual([]);
    expect(await ids(shop, `?view=issues&q=${flagged.number}`)).toEqual([flagged.id]);
    expect((await shop.admin('/orders?view=everything')).status).toBe(400);

    // Money that arrives twice brings a finished order back.
    await pay(shop, done.id, 'again');
    expect(await ids(shop, '?view=active')).toContain(done.id);
    await shop.admin(`/orders/${done.id}/issues/resolve`, 'POST', { ref: 'again' });
    expect(await ids(shop, '?view=active')).not.toContain(done.id);

    const csv = await (await shop.admin('/orders/export.csv?view=issues')).text();
    expect(csv.trim().split('\r\n')).toHaveLength(2);
    expect(csv).toContain(flagged.number);
  });

  it('pages a view without gaps', async () => {
    const shop = createShop();
    const active = [];
    for (let index = 0; index < 32; index += 1) {
      const { id } = await place(shop, `v${index}`);
      if (index % 6 === 0) await shop.admin(`/orders/${id}/status`, 'PATCH', { from: 'new', to: 'completed' });
      else active.push(id);
    }
    const first = await list(shop, '?view=active');
    const second = await list(shop, `?view=active&cursor=${first.nextCursor}`);
    expect([first.orders.length, second.orders.length, second.nextCursor]).toEqual([25, 1, null]);
    expect([...first.orders, ...second.orders].map((order) => order.id).sort()).toEqual(active.sort());
  });

  it('pages without gaps or repeats when many orders share a second', async () => {
    const shop = createShop();
    const all = [];
    for (let index = 0; index < 27; index += 1) all.push((await place(shop, `p${index}`)).id);
    await shop.all('UPDATE orders SET created_at = 1800000000 RETURNING 1');

    const first = await list(shop);
    expect(first.orders).toHaveLength(25);
    const second = await list(shop, `?cursor=${first.nextCursor}`);
    expect(second.nextCursor).toBeNull();
    expect([...first.orders, ...second.orders].map((order) => order.id).sort()).toEqual(all.sort());
    expect((await shop.admin('/orders?cursor=nonsense')).status).toBe(400);
  });
});

describe('order detail', () => {
  it('shows the stored order with fresh links, and the original as a download', async () => {
    const shop = createShop();
    const { id, number } = await place(shop, 'a', { changes: { items: [orderItem('a', { notes: 'בלי הכובע' })] } });
    await shop.all("UPDATE site_config SET business_phone = '050-000-0000', pickup_location = 'אחר' RETURNING 1");

    const order = await read(shop, id);
    expect(order).toMatchObject({
      orderNumber: number,
      totalIls: 100,
      customer: { firstName: 'נועה', phone: '+972521234567' },
      snapshot: { pickupLocation: 'חולון', contact: { phone: '052-646-6930' } },
      emails: [{ recipient: 'customer', to: 'noa@example.test', status: 'pending', sending: false }, { recipient: 'artist' }],
      items: [{ sizeDimensions: '13×18 ס״מ', frameLabel: 'שחור', selectedFiguresCount: 1, notes: 'בלי הכובע' }],
    });
    const [item] = order.items;
    for (const url of [item!.thumbUrl, item!.displayUrl]) {
      expect((await shop.request(url!)).headers.get('Content-Disposition')).toBeNull();
      expect(Number(new URL(url!, 'http://x').searchParams.get('exp'))).toBeCloseTo(nowSeconds() + 15 * 60, -1);
    }
    const download = await shop.request(item!.downloadUrl!);
    expect(download.status).toBe(200);
    expect(download.headers.get('Content-Disposition')).toBe(`attachment; filename="${number}-1.jpg"`);
  });

  it('ignores a download name that is not plain, and still checks the signature', async () => {
    const shop = createShop();
    const { id } = await place(shop, 'a');
    const url = (await read(shop, id)).items[0]!.displayUrl!;
    for (const name of ['a.b', '../x', 'a"b', 'a\r\nX: 1', 'x'.repeat(61), '']) {
      const response = await shop.request(`${url}&download=${encodeURIComponent(name)}`);
      expect(response.headers.get('Content-Disposition')).toBeNull();
    }
    expect((await shop.request(`${url.replace(/sig=./, 'sig=x')}&download=a`)).status).toBe(401);
  });

  it('marks deleted files and keeps the rest', async () => {
    const shop = createShop();
    const { id } = await place(shop, 'a');
    shop.r2.objects.delete(photoKeys('a').raw);
    expect((await read(shop, id)).items[0]).toMatchObject({ displayUrl: null, downloadUrl: null, thumbUrl: expect.any(String) });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await shop.r2.bucket.put(photoKeys('a').raw, 'x');
    shop.r2.failNext('head');
    // A storage hiccup is not a deleted file.
    expect((await read(shop, id)).items[0]).toMatchObject({ displayUrl: expect.any(String), thumbUrl: expect.any(String) });
  });

  it('answers 404 for an unknown order', async () => {
    expect((await createShop().admin('/orders/nope')).status).toBe(404);
  });
});

describe('work status', () => {
  const set = (shop: Shop, id: string, from: string, to: string) => shop.admin(`/orders/${id}/status`, 'PATCH', { from, to });

  it('changes only paid orders, only from what the admin saw, and never back to new', async () => {
    const shop = createShop();
    const { id } = await place(shop, 'a');
    const unpaid = await place(shop, 'b', { paid: false });

    expect(await (await set(shop, id, 'new', 'ready_for_pickup')).json()).toEqual({ fulfillmentStatus: 'ready_for_pickup' });
    const stale = await set(shop, id, 'new', 'cancelled');
    expect([stale.status, (await errorOf(stale)).code]).toEqual([409, 'CONFLICT']);
    expect((await set(shop, unpaid.id, 'new', 'in_progress')).status).toBe(409);
    expect((await set(shop, id, 'ready_for_pickup', 'new')).status).toBe(400);
    expect((await set(shop, 'nope', 'new', 'in_progress')).status).toBe(404);
    expect(await shop.order(id)).toMatchObject({ fulfillment_status: 'ready_for_pickup', payment_status: 'paid' });
    expect((await shop.order(unpaid.id)).fulfillment_status).toBe('new');
  });
});

describe('payment issues', () => {
  it('are resolved one by one and never erased', async () => {
    const shop = createShop();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { id } = await place(shop, 'a');
    await pay(shop, id, 'second');
    const resolve = (ref: string, note?: string) => shop.admin(`/orders/${id}/issues/resolve`, 'POST', { ref, ...(note && { note }) });

    expect((await resolve('second', ' הוחזר ')).status).toBe(200);
    expect((await resolve('second', 'again')).status).toBe(409);
    expect((await resolve('unknown')).status).toBe(409);
    expect((await list(shop)).orders[0]!.openIssues).toBe(0);

    // A new issue after the first was closed opens the order again.
    await pay(shop, id, 'third');
    const { issues } = await read(shop, id);
    expect(issues).toMatchObject([
      { ref: 'second', reason: 'second_payment', amountIls: 100, note: 'הוחזר', resolvedAt: expect.any(Number) },
      { ref: 'third', reason: 'second_payment' },
    ]);
    expect(issues[1]!.resolvedAt ?? null).toBeNull();
    expect((await list(shop)).orders[0]!.openIssues).toBe(1);
    expect((await shop.admin(`/orders/${id}/issues/resolve`, 'POST', { ref: 'third', note: 'x'.repeat(501) })).status).toBe(400);
  });

  it('keep the photos of an unpaid order safe after being resolved', async () => {
    const shop = createShop();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { id } = await place(shop, 'a', { amountIls: 1 });
    expect((await shop.admin(`/orders/${id}/issues/resolve`, 'POST', { ref: 'ref-a' })).status).toBe(200);
    await cleanupOrphans({ db: shop.db, storage: shop.r2.bucket, now: nowSeconds() + 60 * DAY });
    expect(shop.r2.objects.has(photoKeys('a').raw)).toBe(true);
  });
});

describe('sending a mail again', () => {
  const resend = (shop: Shop, id: string, expectedAttempts: number, recipient = 'artist') =>
    shop.admin(`/orders/${id}/emails/${recipient}/resend`, 'POST', { expectedAttempts });

  it('works at once after a failure, and after the 24 hours', async () => {
    const shop = createShop({ MOCK_EMAIL_FAIL: 'artist' } as Partial<Env>);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { id } = await place(shop, 'a');
    await deliverDueEmails(shop.env, nowSeconds());

    const failed = await resend(shop, id, 1);
    expect(failed.status).toBe(200);
    expect(await failed.json()).toMatchObject({ email: { status: 'failed', attempts: 2, sending: false, lastError: expect.stringContaining('MOCK') } });

    Object.assign(shop.env, { MOCK_EMAIL_FAIL: '' });
    await shop.all('UPDATE orders SET paid_at = paid_at - ? RETURNING 1', 3 * DAY);
    expect(await (await resend(shop, id, 2)).json()).toMatchObject({ email: { status: 'sent', attempts: 3, lastError: null } });
  });

  it('sends one mail for a double click, also when it was already sent', async () => {
    const shop = createShop();
    const { id } = await place(shop, 'a');
    await deliverDueEmails(shop.env, nowSeconds());
    expect(shop.previews()).toHaveLength(2);

    const statuses = (await Promise.all([resend(shop, id, 1), resend(shop, id, 1)])).map((response) => response.status);
    expect(statuses.sort()).toEqual([200, 409]);
    expect(shop.previews()).toHaveLength(3);
  });

  it('finishes even when the admin leaves the page', async () => {
    const shop = createShop();
    const { id } = await place(shop, 'a');
    await shop.settle();
    const waitUntil = vi.spyOn(shop.context, 'waitUntil');
    expect((await resend(shop, id, 0)).status).toBe(200);
    expect(waitUntil).toHaveBeenCalledTimes(1);
  });

  it('refuses while the cron is sending, and the cron while the admin is', async () => {
    const shop = createShop();
    const { id } = await place(shop, 'a');
    await shop.all('UPDATE order_emails SET attempts = 1, lease_until = ? RETURNING 1', nowSeconds() + 300);
    expect((await read(shop, id)).emails[0]!.sending).toBe(true);
    expect((await resend(shop, id, 1)).status).toBe(409);
    await deliverEmail(shop.env, id, 'artist', nowSeconds());
    expect(shop.previews()).toEqual([]);
  });

  it('never mails an unpaid order or an unknown recipient', async () => {
    const shop = createShop();
    const { id } = await place(shop, 'a', { paid: false });
    expect((await resend(shop, id, 0)).status).toBe(409);
    expect((await resend(shop, id, 0, 'someone')).status).toBe(404);
  });
});

describe('summary and export', () => {
  it('counts by status and leaves cancelled orders out of the revenue', async () => {
    const shop = createShop({ MOCK_EMAIL_FAIL: 'artist' } as Partial<Env>);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(summarySchema.parse(await (await shop.admin('/summary')).json())).toMatchObject({ new: 0, paidRevenueIls: 0 });
    const a = await place(shop, 'a');
    const b = await place(shop, 'b');
    await place(shop, 'c');
    await place(shop, 'd', { paid: false });
    await place(shop, 'e', { amountIls: 1 });
    await shop.admin(`/orders/${a.id}/status`, 'PATCH', { from: 'new', to: 'cancelled' });
    await shop.admin(`/orders/${b.id}/status`, 'PATCH', { from: 'new', to: 'awaiting_approval' });
    await deliverEmail(shop.env, b.id, 'artist', nowSeconds());
    expect(await (await shop.admin('/summary')).json()).toEqual({
      new: 1, awaitingApproval: 1, inProgress: 0, readyForPickup: 0, openIssues: 1, failedEmails: 1, paidRevenueIls: 200,
    });
  });

  it('exports the filtered orders for Excel', async () => {
    const shop = createShop();
    const customer = { firstName: '=HYPERLINK("http://evil")', lastName: '', phone: '0521234567', email: 'a@example.test' };
    const { number } = await place(shop, 'a', { changes: { customer } });
    await place(shop, 'b', { paid: false });

    const response = await shop.admin('/orders/export.csv');
    expect(response.headers.get('Content-Type')).toBe('text/csv; charset=utf-8');
    expect(response.headers.get('Content-Disposition')).toContain('attachment');
    expect(response.headers.get('X-Export-Truncated')).toBeNull();
    const bytes = new Uint8Array(await response.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const text = new TextDecoder().decode(bytes);
    expect(text.trim().split('\r\n')).toHaveLength(2);
    expect(text).toContain(number);
    expect(text).toContain('"052-123-4567"');
    expect(text).toContain('"\'=HYPERLINK(""http://evil"")"');
  });
});
