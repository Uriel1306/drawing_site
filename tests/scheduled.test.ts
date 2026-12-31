import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../backend/src/index';
import { nowSeconds } from '../backend/src/lib/time';
import { runScheduledJob } from '../backend/src/services/scheduled';
import { orderRequest, photoKeys } from './helpers/orders';
import { createShop } from './helpers/shop';

const HOUR = 3600;
const DAY = 24 * HOUR;

async function withOrder() {
  const shop = createShop();
  await shop.upload('a');
  const placed = await shop.placeOrder(orderRequest(['a']));
  return { ...shop, ...placed, press: (action: string) => shop.request(`${placed.paymentUrl}/${action}`, { method: 'POST' }) };
}

afterEach(() => vi.restoreAllMocks());

describe('the scheduled job', () => {
  it('finds a payment whose callback was lost, and mails it in the same run', async () => {
    const shop = await withOrder();
    await shop.press('lost');
    await runScheduledJob(shop.env, nowSeconds());
    expect((await shop.order(shop.orderId)).payment_status).toBe('pending_payment');

    await runScheduledJob(shop.env, nowSeconds() + HOUR);
    expect((await shop.order(shop.orderId)).payment_status).toBe('paid');
    expect(await shop.emails(shop.orderId)).toMatchObject([{ status: 'sent' }, { status: 'sent' }]);
  });

  it('leaves declined and untouched orders open', async () => {
    const shop = await withOrder();
    await runScheduledJob(shop.env, nowSeconds() + HOUR);
    await shop.press('decline');
    await runScheduledJob(shop.env, nowSeconds() + HOUR);
    expect(await shop.order(shop.orderId)).toMatchObject({ payment_status: 'pending_payment', payment_issue: null });
  });

  it('runs every duty even when one fails', async () => {
    const shop = await withOrder();
    await shop.press('lost');
    await shop.upload('old', { age: 3 * DAY });
    await shop.all("INSERT INTO rate_limits (key, window_start, count) VALUES ('old', 1, 1) RETURNING key");
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    shop.r2.failNext('delete');

    await runScheduledJob(shop.env, nowSeconds() + HOUR);
    expect(log).toHaveBeenCalled();
    expect((await shop.order(shop.orderId)).payment_status).toBe('paid');
    expect(await shop.all("SELECT * FROM rate_limits WHERE key = 'old'")).toEqual([]);
    expect(await shop.all("SELECT * FROM rate_limits WHERE key LIKE 'order:%'")).toHaveLength(1);
  });

  it('keeps the photos of a flagged order, and removes those of an abandoned one', async () => {
    const flagged = await withOrder();
    await flagged.press('wrong-amount');
    await runScheduledJob(flagged.env, nowSeconds() + 31 * DAY);
    expect((await flagged.order(flagged.orderId)).payment_status).toBe('pending_payment');
    expect(flagged.r2.objects.has(photoKeys('a').raw)).toBe(true);

    const late = await withOrder();
    await late.press('late');
    await runScheduledJob(late.env, nowSeconds() + 31 * DAY);
    expect(late.r2.objects.has(photoKeys('a').raw)).toBe(true);

    const abandoned = await withOrder();
    await runScheduledJob(abandoned.env, nowSeconds() + 31 * DAY);
    expect((await abandoned.order(abandoned.orderId)).payment_status).toBe('cancelled');
    expect(abandoned.r2.objects.has(photoKeys('a').raw)).toBe(false);
  });

  it('never touches development mails and payments, which are not uploads', async () => {
    const shop = await withOrder();
    await shop.press('pay');
    await shop.settle();
    const dev = () => [...shop.r2.objects.keys()].filter((key) => key.startsWith('private-orders/_dev-')).sort();
    const before = dev();
    expect(before.some((key) => key.includes('_dev-emails/'))).toBe(true);
    expect(before.some((key) => key.includes('_dev-payments/'))).toBe(true);

    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    await runScheduledJob(shop.env, nowSeconds() + 60 * DAY);
    expect(dev()).toEqual(before);
    expect(log).not.toHaveBeenCalled();
  });

  it('uses the time of the event', async () => {
    const shop = await withOrder();
    await shop.press('lost');
    await worker.scheduled({ scheduledTime: Date.now() + HOUR * 1000, cron: '0 * * * *', noRetry() {} } as ScheduledController, shop.env);
    expect((await shop.order(shop.orderId)).payment_status).toBe('paid');
  });
});
