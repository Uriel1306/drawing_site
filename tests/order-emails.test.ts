import { afterEach, describe, expect, it, vi } from 'vitest';
import { publicBaseUrl } from '../backend/src/config/env';
import { escapeHtml } from '../backend/src/lib/escape-html';
import { formatIsraelTime } from '../backend/src/lib/israel-time';
import { nowSeconds } from '../backend/src/lib/time';
import { applyPayment } from '../backend/src/services/apply-payment';
import { deliverDueEmails, deliverEmail, deliverOrderEmails } from '../backend/src/services/order-emails';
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
    for (const html of shop.previews()) expect(html).toContain('<span dir="ltr">13×18</span> ס״מ');
    expect(shop.previews().some((html) => html.includes('<span dir="ltr">7–10</span> ימי עסקים'))).toBe(true);
  });

  it('sets the direction and language inside the body, where mail clients keep them', async () => {
    const shop = await paidOrder();
    await deliverDueEmails(shop.env, shop.now);
    for (const html of shop.previews()) expect(html).toMatch(/<body[^>]*>\s*<div dir="rtl" lang="he" style="[^"]*font-family/);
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

describe('order emails through Resend', () => {
  const RESEND = {
    EMAIL_ADAPTER: 'resend',
    RESEND_API_KEY: 're_test_not_a_real_key',
    EMAIL_FROM: 'orders@shop.example.test',
  } as Partial<Env>;
  const DAY = 24 * HOUR;

  /** `answer` decides each reply by the address the mail goes to. */
  async function resendShop(answer: (to: string) => Response | Promise<Response> = () => new Response('{}')) {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const shop = await paidOrder(RESEND);
    const calls: { key: string; body: string; to: string; replyTo: string }[] = [];
    const reply = { answer };
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      const body = init.body as string;
      const { to, reply_to: replyTo } = JSON.parse(body) as { to: string; reply_to: string };
      calls.push({ key: new Headers(init.headers).get('Idempotency-Key')!, body, to, replyTo });
      return reply.answer(to);
    });
    const [order] = await shop.all('SELECT customer_email, config_snapshot_json FROM orders');
    const customer = order!.customer_email as string;
    const studio = (JSON.parse(order!.config_snapshot_json as string) as { contact: { email: string } }).contact.email;
    return { ...shop, calls, reply, customer, studio };
  }
  const refuse = (status: number, headers: Record<string, string> = {}) => new Response('{"name":"x","message":"y"}', { status, headers });
  /** Makes the first claim of a mail fail in the database. */
  function breakFirstClaim(db: D1Database) {
    const prepare = db.prepare.bind(db);
    let broken = false;
    vi.spyOn(db, 'prepare').mockImplementation((sql) => {
      if (!broken && sql.includes('UPDATE order_emails')) {
        broken = true;
        throw new Error('D1 is away');
      }
      return prepare(sql);
    });
  }

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('lets each side answer the other', async () => {
    const shop = await resendShop();
    await deliverOrderEmails(shop.env, shop.orderId, shop.now);
    expect(shop.calls.map(({ to, replyTo }) => ({ to, replyTo }))).toEqual(
      expect.arrayContaining([
        { to: shop.customer, replyTo: shop.studio },
        { to: shop.studio, replyTo: shop.customer },
      ]),
    );
    expect(new Set(shop.calls.map(({ key }) => key)).size).toBe(2);
    for (const { key } of shop.calls) expect(key).toMatch(/^[\x21-\x7e]{1,256}$/);
  });

  it('gives up at once on a 403, without touching the other mail', async () => {
    const shop = await resendShop();
    shop.reply.answer = (to) => (to === shop.customer ? refuse(403) : new Response('{}'));
    await deliverOrderEmails(shop.env, shop.orderId, shop.now);
    expect(await shop.emails(shop.orderId)).toMatchObject([
      { recipient: 'customer', status: 'failed', attempts: 1, last_error: expect.stringContaining('403') },
      { recipient: 'artist', status: 'sent', attempts: 1 },
    ]);
    for (let hour = 1; hour < 24; hour += 1) await deliverDueEmails(shop.env, shop.now + hour * HOUR);
    expect(shop.calls).toHaveLength(2);

    expect(await deliverEmail(shop.env, shop.orderId, 'customer', shop.now + HOUR, { expectedAttempts: 1 })).toBe('failed');
    expect(shop.calls).toHaveLength(3);
  });

  it('does not keep trying without its settings', async () => {
    const shop = await resendShop();
    Object.assign(shop.env, { RESEND_API_KEY: '' });
    for (let hour = 0; hour < 3; hour += 1) await deliverDueEmails(shop.env, shop.now + hour * HOUR);
    const failed = { status: 'failed', attempts: 1, last_error: expect.stringContaining('RESEND_API_KEY') };
    expect(await shop.emails(shop.orderId)).toMatchObject([failed, failed]);
    expect(shop.calls).toEqual([]);
  });

  it('repeats the same request on every automatic retry', async () => {
    const shop = await resendShop(() => refuse(500));
    await deliverEmail(shop.env, shop.orderId, 'customer', shop.now);
    await deliverEmail(shop.env, shop.orderId, 'customer', shop.now + HOUR);
    expect(shop.calls).toHaveLength(2);
    expect(shop.calls[1]).toEqual(shop.calls[0]);
  });

  it('makes a manual resend a new mail with a fresh link', async () => {
    const shop = await resendShop();
    await deliverEmail(shop.env, shop.orderId, 'customer', shop.now);
    const later = shop.now + 3 * DAY;
    await deliverEmail(shop.env, shop.orderId, 'customer', later, { expectedAttempts: 1 });
    await deliverEmail(shop.env, shop.orderId, 'customer', later, { expectedAttempts: 2 });
    expect(new Set(shop.calls.map(({ key }) => key)).size).toBe(3);
    expect(shop.calls[1]!.body).toContain(`exp=${later + 14 * DAY}`);
  });

  it('really sends again after a failed resend of a delivered mail', async () => {
    const shop = await resendShop();
    await deliverEmail(shop.env, shop.orderId, 'customer', shop.now);
    shop.reply.answer = () => refuse(500);
    await deliverEmail(shop.env, shop.orderId, 'customer', shop.now + 60, { expectedAttempts: 1 });
    // The key of the first mail would only bring back its old answer.
    await deliverEmail(shop.env, shop.orderId, 'customer', shop.now + HOUR);
    await deliverEmail(shop.env, shop.orderId, 'customer', shop.now + 2 * HOUR);
    const keys = shop.calls.map(({ key }) => key);
    expect(new Set(keys.slice(0, 3)).size).toBe(3);
    expect(keys[3]).toBe(keys[2]);
  });

  it('stops the run on a 429 and waits as long as it is told', async () => {
    const shop = await resendShop(() => refuse(429, { 'retry-after': String(3 * HOUR) }));
    await deliverDueEmails(shop.env, shop.now);
    expect(shop.calls).toHaveLength(1);
    const rows = await shop.emails(shop.orderId);
    expect(rows.map((row) => row.status).sort()).toEqual(['failed', 'pending']);
    expect(rows.find((row) => row.status === 'failed')!.next_retry_at).toBe(shop.now + 3 * HOUR);
    expect(rows.find((row) => row.status === 'pending')).toMatchObject({ attempts: 0, lease_until: 0 });

    shop.reply.answer = () => new Response('{}');
    await deliverDueEmails(shop.env, shop.now + HOUR);
    expect(shop.calls).toHaveLength(2);
    await deliverDueEmails(shop.env, shop.now + 3 * HOUR);
    expect(await shop.emails(shop.orderId)).toMatchObject([{ status: 'sent' }, { status: 'sent' }]);
  });

  it('gives every mail of a slow run a full lease', async () => {
    const shop = await resendShop();
    vi.useFakeTimers({ toFake: ['Date'] });
    const leases: number[] = [];
    shop.reply.answer = async (to) => {
      const recipient = to === shop.customer ? 'customer' : 'artist';
      leases.push((await shop.emails(shop.orderId)).find((row) => row.recipient === recipient)!.lease_until as number);
      vi.setSystemTime(Date.now() + 400_000);
      return new Response('{}');
    };
    await deliverDueEmails(shop.env, shop.now);
    expect(leases).toEqual([shop.now + 300, shop.now + 700]);
  });

  it('sends the other mail when the database fails on one', async () => {
    for (const run of [deliverDueEmails, (env: Env, now: number, id: string) => deliverOrderEmails(env, id, now)]) {
      const shop = await resendShop();
      breakFirstClaim(shop.db);
      await run(shop.env, shop.now, shop.orderId);
      expect(shop.calls).toHaveLength(1);
      expect((await shop.emails(shop.orderId)).map((row) => row.status).sort()).toEqual(['pending', 'sent']);
      vi.restoreAllMocks();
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
