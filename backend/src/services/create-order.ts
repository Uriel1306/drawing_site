import {
  calculateItemTotal,
  PICKUP_LOCATION,
  UPLOAD_GRACE_SECONDS,
  UPLOAD_RULES,
  type ConfigSnapshot,
  type OrderRequest,
  type OrderResponse,
  type SiteConfig,
  type Size,
  type UploadContentType,
  type UploadPurpose,
} from '@shira/shared';
import { readSiteConfig } from '../db/site-config';
import { HttpError } from '../errors';
import { toHex } from '../lib/hmac';
import { createOrderNumber } from '../lib/order-number';
import type { PaymentAdapter } from '../payments/adapter';

const MAX_ATTEMPTS = 3;
/** Workers keep at most six connections open at once. */
const PARALLEL_HEADS = 6;

type Item = OrderRequest['items'][number];

interface PricedItem {
  item: Item;
  size: Size;
  total: number;
}

/** An upload and the order that holds it, if any. */
interface UploadRow {
  object_key: string;
  content_type: UploadContentType;
  purpose: UploadPurpose;
  created_at: number;
  order_id: string | null;
  payment_status: string | null;
  paid_at: number | null;
  payment_issue: string | null;
  request_hash: string | null;
  order_number: string | null;
}

interface OpenOrder {
  id: string;
  orderNumber: string;
}

const itemKeys = ({ objectKeys }: Item) => [...new Set([objectKeys.raw, objectKeys.display, objectKeys.thumb])];

function priceItems({ pricing }: SiteConfig, items: Item[]): PricedItem[] {
  const fieldErrors: Record<string, string> = {};
  const priced = items.flatMap((item, index) => {
    const size = pricing.sizes.find((candidate) => candidate.id === item.sizeId);
    if (!size) fieldErrors[`items.${index}.sizeId`] = 'Not offered';
    if (!pricing.frames.includes(item.frame)) fieldErrors[`items.${index}.frame`] = 'Not offered';
    if (item.selectedFiguresCount > pricing.maxFiguresPerImage) {
      fieldErrors[`items.${index}.selectedFiguresCount`] = 'Too many figures';
      return [];
    }
    if (!size) return [];
    return [{ item, size, total: calculateItemTotal(pricing, { sizeId: size.id, figuresCount: item.selectedFiguresCount }) }];
  });
  if (Object.keys(fieldErrors).length > 0) throw new HttpError(400, 'VALIDATION_FAILED', 'Invalid order', fieldErrors);
  return priced;
}

/** Equal for equal validated requests, however the browser ordered or spaced them. */
async function hashRequest({ customer, expectedTotalIls, items }: OrderRequest): Promise<string> {
  const canonical = JSON.stringify([
    [customer.firstName, customer.lastName, customer.phone, customer.email],
    expectedTotalIls,
    items.map(({ objectKeys: { raw, display, thumb }, sizeId, frame, selectedFiguresCount, notes }) => [
      raw,
      display,
      thumb,
      sizeId,
      frame,
      selectedFiguresCount,
      notes,
    ]),
  ]);
  return toHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical)));
}

async function readUploads(db: D1Database, keys: string[]): Promise<Map<string, UploadRow>> {
  const { results } = await db
    .prepare(
      `SELECT u.object_key, u.content_type, u.purpose, u.created_at, o.id AS order_id, o.payment_status, o.paid_at,
              o.payment_issue, o.request_hash, o.order_number
       FROM pending_uploads u LEFT JOIN orders o ON o.id = u.claimed_by_order_id
       WHERE u.object_key IN (SELECT value FROM json_each(?))`,
    )
    .bind(JSON.stringify(keys))
    .all<UploadRow>();
  return new Map(results.map((row) => [row.object_key, row]));
}

/** The open order this exact request already created: after a double tap, a lost reply or a return from payment. */
function findOpenOrder(uploads: Map<string, UploadRow>, keys: string[], hash: string): OpenOrder | null {
  const holder = uploads.get(keys[0]!);
  if (!holder?.order_id || !holder.order_number || holder.request_hash !== hash) return null;
  if (holder.payment_status !== 'pending_payment' || holder.payment_issue !== null) return null;
  const same = keys.every((key) => uploads.get(key)?.order_id === holder.order_id);
  return same ? { id: holder.order_id, orderNumber: holder.order_number } : null;
}

/** An abandoned order gives its photos up; one that was paid or flagged never does. */
const isTaken = ({ order_id, payment_status, paid_at, payment_issue }: UploadRow) =>
  order_id !== null &&
  (paid_at !== null || payment_issue !== null || !['pending_payment', 'cancelled'].includes(payment_status ?? ''));

/** Explains, per item, why its photos cannot be ordered. The batch below enforces the same rules. */
async function checkPhotos(storage: R2Bucket, uploads: Map<string, UploadRow>, items: Item[], now: number) {
  const taken: Record<string, string> = {};
  const unusable: Record<string, string> = {};
  for (const [index, item] of items.entries()) {
    const { raw, display, thumb } = item.objectKeys;
    const isUsable = (key: string, purpose: UploadPurpose) => {
      const row = uploads.get(key);
      return row !== undefined && row.purpose === purpose && row.created_at >= now - UPLOAD_GRACE_SECONDS;
    };
    // HEIC needs a separate display image, because most browsers cannot show it.
    const rawType = uploads.get(raw)?.content_type;
    const displayable =
      display === raw
        ? rawType !== undefined && UPLOAD_RULES.order_display.types.includes(rawType)
        : isUsable(display, 'order_display');
    if (itemKeys(item).some((key) => uploads.has(key) && isTaken(uploads.get(key)!))) {
      taken[`items.${index}`] = 'Already ordered';
    } else if (!isUsable(raw, 'order_raw') || !isUsable(thumb, 'order_thumb') || !displayable) {
      unusable[`items.${index}`] = 'Upload the photo again';
    }
  }
  if (Object.keys(taken).length > 0) throw new HttpError(409, 'ALREADY_ORDERED', 'Already ordered', taken);

  const heads = items.flatMap((item, index) => itemKeys(item).map((key) => ({ key, index })));
  for (let start = 0; start < heads.length; start += PARALLEL_HEADS) {
    await Promise.all(
      heads.slice(start, start + PARALLEL_HEADS).map(async ({ key, index }) => {
        if (!(await storage.head(key))) unusable[`items.${index}`] = 'Upload the photo again';
      }),
    );
  }
  if (Object.keys(unusable).length > 0) throw new HttpError(409, 'UPLOAD_EXPIRED', 'A photo is no longer available', unusable);
}

/**
 * Yields the key only if it can be ordered at this moment inside the transaction, otherwise NULL. The columns
 * are NOT NULL, so one unusable photo rolls back the whole batch, including the cancelling before it.
 */
const USABLE_KEY = `(SELECT u.object_key FROM pending_uploads u
  WHERE u.object_key = ? AND u.purpose = ? AND u.created_at >= ?
    AND (u.claimed_by_order_id IS NULL OR EXISTS (
      SELECT 1 FROM orders o WHERE o.id = u.claimed_by_order_id
        AND o.payment_status = 'cancelled' AND o.paid_at IS NULL AND o.payment_issue IS NULL)))`;

interface NewOrder {
  request: OrderRequest;
  priced: PricedItem[];
  totalIls: number;
  hash: string;
  snapshot: ConfigSnapshot;
  provider: string;
  keys: string[];
  now: number;
}

/** Cancels the open orders that hold these photos, writes the new one and moves the photos to it, or does nothing. */
async function insertOrder(db: D1Database, order: NewOrder): Promise<OpenOrder> {
  const { request, priced, totalIls, hash, snapshot, provider, keys, now } = order;
  const { customer } = request;
  const id = crypto.randomUUID();
  const orderNumber = createOrderNumber(now);
  const oldest = now - UPLOAD_GRACE_SECONDS;
  const keysJson = JSON.stringify(keys);

  await db.batch([
    db
      .prepare(
        `UPDATE orders SET payment_status = 'cancelled'
         WHERE payment_status = 'pending_payment' AND payment_issue IS NULL AND id IN (
           SELECT claimed_by_order_id FROM pending_uploads WHERE object_key IN (SELECT value FROM json_each(?)))`,
      )
      .bind(keysJson),
    db
      .prepare(
        `INSERT INTO orders (id, order_number, customer_first_name, customer_last_name, customer_email, customer_phone,
           subtotal_ils, total_ils, config_snapshot_json, payment_provider, request_hash, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        orderNumber,
        customer.firstName,
        customer.lastName || null,
        customer.email,
        customer.phone,
        totalIls,
        totalIls,
        JSON.stringify(snapshot),
        provider,
        hash,
        now,
      ),
    ...priced.map(({ item, size, total }) => {
      const { raw, display, thumb } = item.objectKeys;
      const separate = display !== raw;
      return db
        .prepare(
          `INSERT INTO order_items (id, order_id, size_id, size_label, size_dimensions, frame_label, base_price_ils,
             extra_figure_fee_ils, figures_count, item_total_ils, item_notes, raw_object_key, display_object_key, thumb_object_key)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${USABLE_KEY}, ${separate ? USABLE_KEY : '?'}, ${USABLE_KEY})`,
        )
        .bind(
          crypto.randomUUID(),
          id,
          size.id,
          size.label,
          size.dimensions,
          item.frame,
          size.priceIls,
          snapshot.pricing.extraFigureFeeIls,
          item.selectedFiguresCount,
          total,
          item.notes || null,
          raw,
          'order_raw',
          oldest,
          ...(separate ? [display, 'order_display', oldest] : [raw]),
          thumb,
          'order_thumb',
          oldest,
        );
    }),
    db
      .prepare('UPDATE pending_uploads SET claimed_by_order_id = ? WHERE object_key IN (SELECT value FROM json_each(?))')
      .bind(id, keysJson),
  ]);
  return { id, orderNumber };
}

export async function createOrder(
  { db, storage, adapter, now }: { db: D1Database; storage: R2Bucket; adapter: PaymentAdapter; now: number },
  request: OrderRequest,
): Promise<{ created: boolean; order: OrderResponse }> {
  // Read once: the price check, the stored prices and the snapshot all come from the same config.
  const config = await readSiteConfig(db);
  const priced = priceItems(config, request.items);
  const totalIls = priced.reduce((sum, { total }) => sum + total, 0);
  if (totalIls !== request.expectedTotalIls) throw new HttpError(409, 'PRICE_CHANGED', 'The price has changed');

  const keys = request.items.flatMap(itemKeys);
  const hash = await hashRequest(request);
  const snapshot: ConfigSnapshot = {
    pricing: config.pricing,
    contact: config.contact,
    pickupLocation: PICKUP_LOCATION,
    configUpdatedAt: config.updatedAt,
  };

  let order: OpenOrder | null = null;
  let created = false;
  for (let attempt = 1; !order; attempt += 1) {
    const uploads = await readUploads(db, keys);
    order = findOpenOrder(uploads, keys, hash);
    if (order) break;
    await checkPhotos(storage, uploads, request.items, now);
    try {
      order = await insertOrder(db, { request, priced, totalIls, hash, snapshot, provider: adapter.name, keys, now });
      created = true;
    } catch (error) {
      // Another request or a payment got there first, or the order number exists. Looking again tells which.
      if (attempt === MAX_ATTEMPTS) throw error;
    }
  }

  try {
    const { sessionRef, paymentUrl } = await adapter.createPayment({
      orderId: order.id,
      amountIls: totalIls,
      // After `#`, so the id never reaches a server log.
      returnPath: `/order-confirmation#${order.id}`,
      cancelPath: '/checkout',
    });
    await db.prepare('UPDATE orders SET payment_session_ref = ? WHERE id = ?').bind(sessionRef, order.id).run();
    return { created, order: { orderId: order.id, orderNumber: order.orderNumber, totalIls, paymentUrl } };
  } catch (error) {
    // The order stays open; sending the same request again continues from here.
    console.error('Creating the payment page failed:', error);
    throw new HttpError(502, 'PAYMENT_FAILED', 'The payment page could not be opened');
  }
}
