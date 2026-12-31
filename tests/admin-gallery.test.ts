import { afterEach, describe, expect, it, vi } from 'vitest';
import { nowSeconds } from '../backend/src/lib/time';
import { cleanupOrphans } from '../backend/src/services/cleanup';
import { GALLERY_FILE_FIELDS, GALLERY_VARIANTS, galleryItemSchema, galleryResponseSchema, type GalleryItem } from '../shared/src';
import { filled, ftyp, JPEG, PNG, text, WEBP } from './helpers/bytes';
import { createShop, errorOf } from './helpers/shop';

type Shop = ReturnType<typeof createShop>;
const DETAILS = {
  originalAlt: 'צילום של כלב',
  drawingAlt: 'ציור עיפרון של הכלב',
  original: { smallWidth: 600, width: 1200, height: 1600 },
  drawing: { smallWidth: 600, width: 900, height: 1200 },
};

function pair({ files = {}, details = DETAILS as unknown }: { files?: Record<string, Uint8Array<ArrayBuffer> | null>; details?: unknown } = {}) {
  const form = new FormData();
  form.set('details', typeof details === 'string' ? details : JSON.stringify(details));
  for (const field of GALLERY_FILE_FIELDS) {
    const bytes = field in files ? files[field]! : filled(WEBP, 64);
    // Deliberately hostile name and wrong MIME.
    if (bytes) form.set(field, new File([bytes], '../../private-orders/evil.html', { type: 'text/html' }));
  }
  return form;
}
const add = async (shop: Shop, name = 'x'): Promise<GalleryItem> => {
  const response = await shop.admin('/gallery', 'POST', pair({ details: { ...DETAILS, originalAlt: name } }));
  expect(response.status).toBe(201);
  return galleryItemSchema.parse(((await response.json()) as { item: unknown }).item);
};
const listed = async (shop: Shop) => {
  const response = await shop.request('/api/gallery');
  expect(response.headers.get('Cache-Control')).toBe('no-store');
  return galleryResponseSchema.parse(await response.json()).items;
};
const names = async (shop: Shop) => (await listed(shop)).map((item) => item.originalAlt).join('');
const keys = (shop: Shop) => [...shop.r2.objects.keys()];

afterEach(() => vi.restoreAllMocks());

describe('adding a pair', () => {
  it('stores four files under server-made keys and publishes them at once', async () => {
    const shop = createShop();
    const item = await add(shop);
    expect(keys(shop)).toHaveLength(4);
    for (const key of keys(shop)) expect(key).toMatch(/^public-gallery\/[0-9a-f-]{36}\.webp$/);
    expect(await listed(shop)).toEqual([item]);
    expect(item).toMatchObject({
      original: { small: { width: 600, height: 800 }, large: { width: 1200, height: 1600 } },
      drawing: { small: { width: 600, height: 800 }, large: { width: 900, height: 1200 } },
    });
    for (const image of [item.original.small, item.original.large, item.drawing.small, item.drawing.large]) {
      const response = await shop.request(image.src);
      expect([response.status, response.headers.get('Content-Type')]).toEqual([200, 'image/webp']);
    }
  });

  it('accepts JPEG, which Safari sends because it cannot make WebP', async () => {
    const shop = createShop();
    const files = Object.fromEntries(GALLERY_FILE_FIELDS.map((field) => [field, filled(JPEG, 64)]));
    expect((await shop.admin('/gallery', 'POST', pair({ files }))).status).toBe(201);
    for (const key of keys(shop)) expect(key).toMatch(/\.jpg$/);
  });

  it.each([
    ['HTML named as an image', { files: { drawingLarge: filled(text('<!doctype html>'), 64) } }, 415],
    ['PNG', { files: { drawingLarge: filled(PNG, 64) } }, 415],
    ['HEIC', { files: { drawingLarge: filled(ftyp('heic'), 64) } }, 415],
    ['a small image over the limit', { files: { originalSmall: filled(WEBP, GALLERY_VARIANTS.small.maxBytes + 1) } }, 413],
    ['a large image over the limit', { files: { originalLarge: filled(WEBP, GALLERY_VARIANTS.large.maxBytes + 1) } }, 413],
    ['a request over the limit', { files: { originalLarge: filled(WEBP, 5 * 1024 * 1024) } }, 413],
    ['a missing file', { files: { originalSmall: null } }, 400],
    ['an empty file', { files: { originalSmall: filled(WEBP, 0) } }, 400],
    ['no description', { details: { ...DETAILS, drawingAlt: ' ' } }, 400],
    ['a long description', { details: { ...DETAILS, drawingAlt: 'x'.repeat(201) } }, 400],
    ['bad dimensions', { details: { ...DETAILS, original: { smallWidth: 600, width: 0, height: 1 } } }, 400],
    ['a title', { details: { ...DETAILS, title: 'x' } }, 400],
    ['broken JSON', { details: '{' }, 400],
  ])('refuses %s and stores nothing', async (_name, change, status) => {
    const shop = createShop();
    expect((await shop.admin('/gallery', 'POST', pair(change))).status).toBe(status);
    expect(keys(shop)).toEqual([]);
    expect(await listed(shop)).toEqual([]);
  });

  it('leaves no files behind when storage or the database fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const shop = createShop();
    shop.r2.failNext('put');
    expect((await shop.admin('/gallery', 'POST', pair())).status).toBe(500);
    expect(keys(shop)).toEqual([]);

    await shop.all('DROP TABLE gallery_items');
    expect((await shop.admin('/gallery', 'POST', pair())).status).toBe(500);
    expect(keys(shop)).toEqual([]);
  });

  it('stops at 60 pairs', async () => {
    const shop = createShop();
    for (let index = 0; index < 60; index += 1) await add(shop);
    expect((await shop.admin('/gallery', 'POST', pair())).status).toBe(409);
    expect(keys(shop)).toHaveLength(240);
  });
});

describe('ordering', () => {
  const move = (shop: Shop, id: string, direction: string, neighborId: string) =>
    shop.admin(`/gallery/${id}/move`, 'POST', { direction, neighborId });

  it('swaps neighbours, also when all share one sort order', async () => {
    const shop = createShop();
    for (const name of ['a', 'b', 'c']) await add(shop, name);
    await shop.all('UPDATE gallery_items SET sort_order = 7, created_at = 7 RETURNING 1');
    const [first, second, third] = await listed(shop);

    const down = await move(shop, first!.id, 'down', second!.id);
    expect(down.status).toBe(200);
    expect(galleryResponseSchema.parse(await down.json()).items.map((item) => item.id)).toEqual([second!.id, first!.id, third!.id]);
    expect((await move(shop, third!.id, 'up', first!.id)).status).toBe(200);
    expect((await listed(shop)).map((item) => item.id)).toEqual([second!.id, third!.id, first!.id]);
  });

  it('does a repeated or outdated move only once', async () => {
    const shop = createShop();
    const [a, b, c] = [await add(shop, 'a'), await add(shop, 'b'), await add(shop, 'c')];
    expect((await move(shop, b.id, 'up', a.id)).status).toBe(200);
    const repeated = await move(shop, b.id, 'up', a.id);
    expect([repeated.status, (await errorOf(repeated)).code]).toEqual([409, 'CONFLICT']);
    expect((await move(shop, c.id, 'up', b.id)).status).toBe(409);
    expect((await move(shop, c.id, 'up', 'gone')).status).toBe(409);
    expect((await move(shop, c.id, 'sideways', a.id)).status).toBe(400);
    expect(await names(shop)).toBe('bac');
  });
});

describe('deleting', () => {
  it('removes the row before the files, and stays deleted when storage fails', async () => {
    const shop = createShop();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const [a, b] = [await add(shop, 'a'), await add(shop, 'b')];
    let rowsAtDelete = -1;
    const original = shop.r2.bucket.delete.bind(shop.r2.bucket);
    vi.spyOn(shop.r2.bucket, 'delete').mockImplementationOnce(async (list) => {
      rowsAtDelete = (await listed(shop)).length;
      return original(list);
    });

    const response = await shop.admin(`/gallery/${a.id}`, 'DELETE');
    expect(galleryResponseSchema.parse(await response.json()).items.map((item) => item.id)).toEqual([b.id]);
    expect(rowsAtDelete).toBe(1);
    expect(keys(shop)).toHaveLength(4);
    expect((await shop.admin(`/gallery/${a.id}`, 'DELETE')).status).toBe(404);

    shop.r2.failNext('delete');
    expect((await shop.admin(`/gallery/${b.id}`, 'DELETE')).status).toBe(200);
    expect(await listed(shop)).toEqual([]);
  });
});

describe('manual cleanup', () => {
  it('runs the hourly cleanup and never touches the gallery', async () => {
    const shop = createShop();
    await add(shop);
    await shop.upload('old', { age: 3 * 24 * 60 * 60 });
    const response = await shop.admin('/cleanup-orphans', 'POST');
    expect(await response.json()).toMatchObject({ pathA: { deletedFiles: 2, failed: false }, pathB: { deletedFiles: 0 } });
    await cleanupOrphans({ db: shop.db, storage: shop.r2.bucket, now: nowSeconds() + 10 * 365 * 24 * 60 * 60 });
    expect(keys(shop)).toHaveLength(4);
    expect(await listed(shop)).toHaveLength(1);
    // The database itself refuses to track a gallery file as a customer upload.
    await expect(
      shop.all("INSERT INTO pending_uploads VALUES ('public-gallery/x.webp', 'image/webp', 1, 'order_raw', NULL, 1) RETURNING 1"),
    ).rejects.toThrow();
  });
});
