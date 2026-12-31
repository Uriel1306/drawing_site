import { describe, expect, it } from 'vitest';
import { nowSeconds } from '../backend/src/lib/time';
import { applyPayment } from '../backend/src/services/apply-payment';
import { deliverDueEmails } from '../backend/src/services/order-emails';
import { configUpdateSchema, siteConfigSchema, type ConfigUpdateInput, type SiteConfig } from '../shared/src';
import { orderRequest } from './helpers/orders';
import { createShop, errorOf } from './helpers/shop';

type Shop = ReturnType<typeof createShop>;
const read = async (shop: Shop): Promise<SiteConfig> => siteConfigSchema.parse(await (await shop.admin('/config')).json());
const update = (config: SiteConfig, changes: Partial<ConfigUpdateInput> = {}): ConfigUpdateInput => ({
  prices: Object.fromEntries(config.pricing.sizes.map((size) => [size.id, size.priceIls])),
  extraFigureFeeIls: config.pricing.extraFigureFeeIls,
  maxFiguresPerImage: config.pricing.maxFiguresPerImage,
  phone: config.contact.phone,
  email: config.contact.email,
  turnaroundText: config.contact.turnaroundText,
  pickupLocation: config.pickupLocation,
  expectedUpdatedAt: config.updatedAt,
  ...changes,
});
const save = (shop: Shop, body: object) => shop.admin('/config', 'PUT', body);

describe('admin config', () => {
  it('saves everything and shows it to customers at once', async () => {
    const shop = createShop();
    const before = await read(shop);
    const response = await save(
      shop,
      update(before, { prices: { small: 120, large: 170 }, extraFigureFeeIls: 60, maxFiguresPerImage: 6, phone: '+972 54 1234567', pickupLocation: ' חולון, סוקולוב 1 ' }),
    );
    expect(response.status).toBe(200);
    const after = siteConfigSchema.parse(await (await shop.request('/api/config')).json());
    expect(await response.json()).toEqual(after);
    expect(after).toMatchObject({
      pricing: { extraFigureFeeIls: 60, maxFiguresPerImage: 6, frames: before.pricing.frames },
      // One phone number, so the link can never point elsewhere.
      contact: { phone: '054-123-4567', whatsappUrl: 'https://wa.me/972541234567' },
      pickupLocation: 'חולון, סוקולוב 1',
    });
    expect(after.pricing.sizes).toEqual(before.pricing.sizes.map((size) => ({ ...size, priceIls: size.id === 'small' ? 120 : 170 })));
  });

  it('never changes an existing order, while new orders and mails use the new details', async () => {
    const shop = createShop();
    await shop.upload('a');
    await shop.upload('b');
    const old = await shop.placeOrder(orderRequest(['a']));
    const snapshot = (await shop.order(old.orderId)).config_snapshot_json;
    await save(shop, update(await read(shop), { prices: { small: 200, large: 300 }, pickupLocation: 'רמת גן' }));
    expect((await shop.order(old.orderId)).config_snapshot_json).toBe(snapshot);

    const fresh = await shop.placeOrder(orderRequest(['b'], { expectedTotalIls: 200 }));
    expect(JSON.parse((await shop.order(fresh.orderId)).config_snapshot_json as string)).toMatchObject({ pickupLocation: 'רמת גן' });
    for (const [orderId, amountIls] of [[old.orderId, 100], [fresh.orderId, 200]] as const) {
      await applyPayment(shop.db, { orderId, paymentRef: orderId, amountIls, outcome: 'paid' }, nowSeconds());
    }
    await deliverDueEmails(shop.env, nowSeconds());
    const mails = shop.previews();
    expect(mails.filter((html) => html.includes(old.orderNumber)).every((html) => html.includes('חולון') && !html.includes('רמת גן'))).toBe(true);
    expect(mails.filter((html) => html.includes(fresh.orderNumber)).every((html) => html.includes('רמת גן'))).toBe(true);
  });

  it('refuses a stale save, even when two saves share a second', async () => {
    const shop = createShop();
    const loaded = await read(shop);
    expect((await save(shop, update(loaded, { extraFigureFeeIls: 55 }))).status).toBe(200);
    const stale = await save(shop, update(loaded, { extraFigureFeeIls: 1 }));
    expect([stale.status, (await errorOf(stale)).code]).toEqual([409, 'CONFLICT']);
    const second = await read(shop);
    expect(second.updatedAt).toBeGreaterThan(loaded.updatedAt);
    expect(second.pricing.extraFigureFeeIls).toBe(55);
  });

  it.each([
    ['an unknown size', { prices: { small: 1, large: 1, huge: 1 } }, 'prices'],
    ['a missing size', { prices: { small: 1 } }, 'prices'],
    ['a free size', { prices: { small: 0, large: 1 } }, 'prices.small'],
    ['a fraction', { extraFigureFeeIls: 1.5 }, 'extraFigureFeeIls'],
    ['too many figures', { maxFiguresPerImage: 21 }, 'maxFiguresPerImage'],
    ['a landline', { phone: '03-1234567' }, 'phone'],
    ['a bad email', { email: 'x' }, 'email'],
    ['no turnaround', { turnaroundText: '  ' }, 'turnaroundText'],
    ['no pickup place', { pickupLocation: '' }, 'pickupLocation'],
    ['line breaks', { pickupLocation: 'a\nb' }, 'pickupLocation'],
    ['an unknown field', { whatsappUrl: 'https://evil.example' }, 'body'],
  ])('refuses %s', async (_name, change, field) => {
    const shop = createShop();
    const before = await read(shop);
    const response = await save(shop, { ...update(before), ...change });
    expect(response.status).toBe(400);
    expect(Object.keys((await errorOf(response)).fieldErrors!)).toContain(field);
    expect(await read(shop)).toEqual(before);
  });

  it('accepts what the server returned', async () => {
    expect(configUpdateSchema.safeParse(update(await read(createShop()))).success).toBe(true);
  });
});
