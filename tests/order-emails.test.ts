import { afterEach, describe, expect, it, vi } from 'vitest';
import { publicBaseUrl } from '../backend/src/config/env';
import { escapeHtml } from '../backend/src/lib/escape-html';
import { formatIsraelTime } from '../backend/src/lib/israel-time';
import { nowSeconds } from '../backend/src/lib/time';
import { applyPayment } from '../backend/src/services/apply-payment';
import { deliverDueEmails, deliverEmail } from '../backend/src/services/order-emails';
import { orderItem, orderRequest, photoKeys } from './helpers/orders';
import { createShop } from './helpers/shop';

const HOUR = 3600;

async function paidOrder(changes: Partial<Env> = {}, request = orderRequest(['a'])) {
  const shop = createShop(changes);
  await shop.upload('a');
  const { orderId, orderNumber } = await shop.placeOrder(request);
  const now = nowSeconds();
  await applyPayment(
    shop.db,
    { orderId, paymentRef: 'r', amountIls: request.expectedTotalIls, outcome: 'paid', receipt: { ref: 'MOCK-R-7', url: null } },
    now,
  );
  return { ...shop, orderId, orderNumber, now };
}

afterEach(() => vi.restoreAllMocks());

describe('order emails', () => {
  it('retries only the recipient that failed', async () => {
    const shop = await paidOrder({ MOCK_EMAIL_FAIL: 'artist' } as Partial<Env>);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await deliverDueEmails(shop.env, shop.now);
    expect(await shop.emails(shop.orderId)).toMatchObject([
      { recipient: 'customer', status: 'sent', attempts: 1, last_error: null, sent_at: shop.now },
      { recipient: 'artist', status: 'failed', attempts: 1, last_error: expect.stringContaining('MOCK_EMAIL_FAIL'), sent_at: null },
    ]);

    Object.assign(shop.env, { MOCK_EMAIL_FAIL: '' });
    await deliverDueEmails(shop.env, shop.now + 60);
    expect((await shop.emails(shop.orderId))[1]).toMatchObject({ status: 'failed', attempts: 1 });
    await deliverDueEmails(shop.env, shop.now + HOUR);
    expect(await shop.emails(shop.orderId)).toMatchObject([
      { recipient: 'customer', status: 'sent', attempts: 1 },
      { recipient: 'artist', status: 'sent', attempts: 2, last_error: null },
    ]);
    expect(shop.previews()).toHaveLength(2);
  });

  it('sends once when the callback and the cron run together', async () => {
    const shop = await paidOrder();
    await Promise.all([1, 2, 3].map(() => deliverEmail(shop.env, shop.orderId, 'customer', shop.now)));
    expect((await shop.emails(shop.orderId))[0]).toMatchObject({ status: 'sent', attempts: 1 });
    expect(shop.previews()).toHaveLength(1);
  });

  it('picks up a mail whose sender stopped halfway', async () => {
    const shop = await paidOrder();
    await shop.all("UPDATE order_emails SET attempts = 1, next_retry_at = ? WHERE recipient = 'customer' RETURNING 1", shop.now + 300);
    await deliverDueEmails(shop.env, shop.now + HOUR);
    expect((await shop.emails(shop.orderId))[0]).toMatchObject({ status: 'sent', attempts: 2 });
  });

  it('gives up 24 hours after the payment', async () => {
    const shop = await paidOrder({ MOCK_EMAIL_FAIL: 'all' } as Partial<Env>);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    for (let hour = 0; hour < 30; hour += 1) await deliverDueEmails(shop.env, shop.now + hour * HOUR);
    const [customer] = await shop.emails(shop.orderId);
    expect(customer).toMatchObject({ status: 'failed', attempts: 25 });
  });

  it('never mails an order that is flagged and not paid', async () => {
    const shop = createShop();
    await shop.upload('a');
    const { orderId } = await shop.placeOrder(orderRequest(['a']));
    await applyPayment(shop.db, { orderId, paymentRef: 'r', amountIls: 1, outcome: 'paid' }, nowSeconds());
    await deliverDueEmails(shop.env, nowSeconds());
    await deliverEmail(shop.env, orderId, 'artist', nowSeconds());
    expect(shop.previews()).toEqual([]);
  });

  it('builds both mails with escaped text, an inline photo and a 14-day link', async () => {
    const evil = '<img src=x onerror=alert(1)> & "quotes"';
    const request = orderRequest(['a'], { items: [orderItem('a', { notes: evil })] });
    request.customer.firstName = '<b>נועה</b>';
    const shop = await paidOrder({}, request);
    await deliverDueEmails(shop.env, shop.now);

    const mails = shop.previews();
    expect(mails).toHaveLength(2);
    for (const html of mails) {
      expect(html).toContain(shop.orderNumber);
      expect(html).toContain('₪100');
      expect(html).toContain('חולון');
      expect(html).not.toContain('<img src=x');
      expect(html).not.toContain('<b>נועה</b>');
      expect(html).toContain('&lt;img src=x');
      expect(html).toContain('data:image/jpeg;base64,');
      // A receipt without an address is plain text, not a dead link.
      expect(html).toContain('MOCK-R-7');
      expect(html).not.toMatch(/<a [^>]*>[^<]*MOCK-R-7/);

      const link = /href="(https:\/\/shop\.example\.test\/api\/media\/private\/[^"]+)"/.exec(html)![1]!.replaceAll('&amp;', '&');
      expect(link).toContain(encodeURIComponent(photoKeys('a').raw));
      expect(new URL(link).searchParams.get('exp')).toBe(String(shop.now + 14 * 24 * HOUR));
      expect((await shop.request(new URL(link).pathname + new URL(link).search)).status).toBe(200);
    }
    expect(mails.filter((html) => html.includes('052-123-4567'))).not.toHaveLength(0);
  });

  it('keeps dimensions and ranges readable inside Hebrew', async () => {
    const shop = await paidOrder();
    await deliverDueEmails(shop.env, shop.now);
    for (const html of shop.previews()) expect(html).toContain('<bdi dir="ltr">13×18</bdi> ס״מ');
    expect(shop.previews().some((html) => html.includes('<bdi dir="ltr">7–10</bdi> ימי עסקים'))).toBe(true);
  });

  it('links the receipt when it has an https address', async () => {
    const shop = await paidOrder();
    await shop.all("UPDATE orders SET receipt_url = 'https://pay.example.test/r/7' RETURNING 1");
    await deliverDueEmails(shop.env, shop.now);
    expect(shop.previews()[0]).toContain('href="https://pay.example.test/r/7"');
  });

  it('still sends when a photo is gone', async () => {
    const shop = await paidOrder();
    shop.r2.objects.delete(photoKeys('a').thumb);
    await deliverDueEmails(shop.env, shop.now);
    expect(await shop.emails(shop.orderId)).toMatchObject([{ status: 'sent' }, { status: 'sent' }]);
  });

  it('fails visibly without a public address outside local', async () => {
    expect(publicBaseUrl({ ENVIRONMENT: 'local', PUBLIC_BASE_URL: '' } as Env)).toBe('http://localhost:5173');
    expect(publicBaseUrl({ ENVIRONMENT: 'production', PUBLIC_BASE_URL: 'https://a.example/' } as Env)).toBe('https://a.example');
    for (const value of ['', 'http://a.example', 'nonsense']) {
      expect(() => publicBaseUrl({ ENVIRONMENT: 'production', PUBLIC_BASE_URL: value } as Env)).toThrow('PUBLIC_BASE_URL');
    }
  });
});

describe('email helpers', () => {
  it('escapes every character that matters in HTML', () => {
    expect(escapeHtml(`<a href="x" title='y'>&</a>`)).toBe('&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;');
  });

  it('uses the Israeli date, in winter and in summer', () => {
    expect(formatIsraelTime(Date.UTC(2026, 11, 31, 23, 30) / 1000)).toBe('01.01.2027, 01:30');
    expect(formatIsraelTime(Date.UTC(2026, 6, 1, 21, 30) / 1000)).toBe('02.07.2026, 00:30');
  });
});
