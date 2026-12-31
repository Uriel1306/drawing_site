import {
  configSnapshotSchema,
  formatIsraeliMobile,
  FULFILLMENT_LABELS,
  PAYMENT_LABELS,
  paymentIssueSchema,
  type AdminOrder,
  type AdminOrderItem,
  type FulfillmentStatus,
  type OrderEmail,
  type OrderFilters,
  type OrderList,
  type OrderRow,
  type PaymentIssue,
  type PaymentStatus,
  type SetStatus,
  type Summary,
} from '@shira/shared';
import { z } from 'zod';
import type { EmailRecipient } from '../email/adapter';
import { HttpError } from '../errors';
import { toCsv } from '../lib/csv';
import { formatIsraelTime } from '../lib/israel-time';
import { signMediaPath } from '../lib/media-signing';

const PAGE_SIZE = 25;
const MAX_EXPORT_ROWS = 2000;
const LINK_SECONDS = 15 * 60;
/** Workers keep at most six connections open at once. */
const PARALLEL_HEADS = 6;

const notFound = () => new HttpError(404, 'NOT_FOUND', 'Order not found');
const conflict = (message: string) => new HttpError(409, 'CONFLICT', message);

const OPEN_ISSUES = `(SELECT COUNT(*) FROM json_each(coalesce(o.payment_issue, '[]')) AS issue
  WHERE json_extract(issue.value, '$.resolvedAt') IS NULL)`;

const escapeLike = (text: string) => text.replace(/[\\%_]/g, (char) => `\\${char}`);

/** The digits as they appear in a stored `+9725…` number, or null if this is not (part of) a phone number. */
function phoneDigits(search: string): string | null {
  if (!/^[\d\s+\-–().]+$/.test(search)) return null;
  const digits = search.replace(/\D/g, '').replace(/^00/, '').replace(/^0/, '972');
  return digits.length >= 3 ? digits : null;
}

function filterSql({ q, include, fulfillment, view }: OrderFilters): { where: string; params: (string | number)[] } {
  const payment = ['paid', ...(include.includes('pending') ? ['pending_payment'] : [])];
  if (include.includes('cancelled')) payment.push('cancelled', 'failed');
  const where = [`(o.payment_status IN (SELECT value FROM json_each(?)) OR ${OPEN_ISSUES} > 0)`];
  const params: (string | number)[] = [JSON.stringify(payment)];

  if (view === 'issues') where.push(`${OPEN_ISSUES} > 0`);
  if (view === 'active') where.push(`(o.fulfillment_status NOT IN ('completed', 'cancelled') OR ${OPEN_ISSUES} > 0)`);
  if (fulfillment) {
    where.push('o.fulfillment_status = ?');
    params.push(fulfillment);
  }
  // Direction marks come along when a number is copied from a Hebrew page.
  const search = q.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim();
  if (search) {
    const text = `%${escapeLike(search)}%`;
    const digits = phoneDigits(search);
    where.push(`(o.order_number LIKE ? ESCAPE '\\' OR o.customer_email LIKE ? ESCAPE '\\'
      OR (o.customer_first_name || ' ' || coalesce(o.customer_last_name, '')) LIKE ? ESCAPE '\\'${digits ? ' OR o.customer_phone LIKE ?' : ''})`);
    params.push(text, text, text, ...(digits ? [`%${digits}%`] : []));
  }
  return { where: where.join(' AND '), params };
}

function parseCursor(cursor: string): [number, string] {
  const match = /^(\d{1,12})_([\w-]{1,64})$/.exec(cursor);
  if (!match) throw new HttpError(400, 'VALIDATION_FAILED', 'Invalid cursor', { cursor: 'Invalid' });
  return [Number(match[1]), match[2]!];
}

interface ListRow {
  id: string;
  order_number: string;
  customer_first_name: string;
  customer_last_name: string | null;
  created_at: number;
  total_ils: number;
  payment_status: PaymentStatus;
  fulfillment_status: FulfillmentStatus;
  items_count: number;
  open_issues: number;
  failed_emails: number;
}

const fullName = (row: { customer_first_name: string; customer_last_name: string | null }) =>
  [row.customer_first_name, row.customer_last_name].filter(Boolean).join(' ');

export async function listOrders(db: D1Database, filters: OrderFilters, cursor: string | undefined): Promise<OrderList> {
  const { where, params } = filterSql(filters);
  const after = cursor ? parseCursor(cursor) : null;
  const { results } = await db
    .prepare(
      `SELECT o.id, o.order_number, o.customer_first_name, o.customer_last_name, o.created_at, o.total_ils,
              o.payment_status, o.fulfillment_status, ${OPEN_ISSUES} AS open_issues,
              (SELECT COUNT(*) FROM order_items i WHERE i.order_id = o.id) AS items_count,
              (SELECT COUNT(*) FROM order_emails e WHERE e.order_id = o.id AND e.status = 'failed') AS failed_emails
       FROM orders o WHERE ${where} ${after ? 'AND (o.created_at < ? OR (o.created_at = ? AND o.id < ?))' : ''}
       ORDER BY o.created_at DESC, o.id DESC LIMIT ?`,
    )
    .bind(...params, ...(after ? [after[0], after[0], after[1]] : []), PAGE_SIZE + 1)
    .all<ListRow>();

  const page = results.slice(0, PAGE_SIZE);
  const last = page.at(-1);
  return {
    orders: page.map(
      (row): OrderRow => ({
        id: row.id,
        orderNumber: row.order_number,
        customerName: fullName(row),
        createdAt: row.created_at,
        totalIls: row.total_ils,
        itemsCount: row.items_count,
        paymentStatus: row.payment_status,
        fulfillmentStatus: row.fulfillment_status,
        openIssues: row.open_issues,
        failedEmails: row.failed_emails,
      }),
    ),
    nextCursor: results.length > PAGE_SIZE && last ? `${last.created_at}_${last.id}` : null,
  };
}

export async function readSummary(db: D1Database): Promise<Summary> {
  const paid = (status: string) => `coalesce(SUM(o.payment_status = 'paid' AND o.fulfillment_status = '${status}'), 0)`;
  const row = await db
    .prepare(
      `SELECT ${paid('new')} AS new, ${paid('awaiting_approval')} AS awaitingApproval, ${paid('in_progress')} AS inProgress,
              ${paid('ready_for_pickup')} AS readyForPickup, coalesce(SUM(${OPEN_ISSUES} > 0), 0) AS openIssues,
              (SELECT COUNT(*) FROM order_emails WHERE status = 'failed') AS failedEmails,
              coalesce(SUM(CASE WHEN o.payment_status = 'paid' AND o.fulfillment_status <> 'cancelled' THEN o.total_ils END), 0)
                AS paidRevenueIls
       FROM orders o`,
    )
    .first<Summary>();
  return row!;
}

interface OrderDetailRow {
  id: string;
  order_number: string;
  payment_status: PaymentStatus;
  fulfillment_status: FulfillmentStatus;
  created_at: number;
  paid_at: number | null;
  total_ils: number;
  receipt_ref: string | null;
  receipt_url: string | null;
  customer_first_name: string;
  customer_last_name: string | null;
  customer_phone: string;
  customer_email: string;
  config_snapshot_json: string;
  payment_issue: string | null;
}

interface ItemRow {
  id: string;
  size_label: string;
  size_dimensions: string;
  frame_label: string;
  figures_count: number;
  item_total_ils: number;
  item_notes: string | null;
  raw_object_key: string;
  display_object_key: string;
  thumb_object_key: string;
}

interface EmailRow {
  recipient: EmailRecipient;
  status: OrderEmail['status'];
  attempts: number;
  last_error: string | null;
  sent_at: number | null;
  lease_until: number;
}

const parseIssues = (json: string | null): PaymentIssue[] => z.array(paymentIssueSchema).parse(JSON.parse(json ?? '[]'));

/** The keys that are certainly gone. When storage does not answer, the file is assumed to be there. */
async function findMissing(storage: R2Bucket, keys: string[]): Promise<Set<string>> {
  const missing = new Set<string>();
  for (let start = 0; start < keys.length; start += PARALLEL_HEADS) {
    await Promise.all(
      keys.slice(start, start + PARALLEL_HEADS).map(async (key) => {
        try {
          if (!(await storage.head(key))) missing.add(key);
        } catch (error) {
          console.error('Checking a photo failed:', key, error);
        }
      }),
    );
  }
  return missing;
}

/** One order as it was made, with links that work for a few minutes. */
export async function readOrder(env: Env, id: string, now: number): Promise<AdminOrder> {
  const order = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(id).first<OrderDetailRow>();
  if (!order) throw notFound();
  const { results: items } = await env.DB.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY rowid')
    .bind(id)
    .all<ItemRow>();
  const { results: emails } = await env.DB.prepare('SELECT * FROM order_emails WHERE order_id = ? ORDER BY recipient DESC')
    .bind(id)
    .all<EmailRow>();
  const snapshot = configSnapshotSchema.parse(JSON.parse(order.config_snapshot_json));

  const keys = items.flatMap((item) => [item.thumb_object_key, item.display_object_key, item.raw_object_key]);
  const missing = await findMissing(env.STORAGE, [...new Set(keys)]);
  const sign = async (key: string) =>
    missing.has(key) ? null : signMediaPath(key, now + LINK_SECONDS, env.MEDIA_SIGNING_SECRET);

  return {
    id: order.id,
    orderNumber: order.order_number,
    paymentStatus: order.payment_status,
    fulfillmentStatus: order.fulfillment_status,
    createdAt: order.created_at,
    paidAt: order.paid_at,
    totalIls: order.total_ils,
    receipt: order.receipt_ref ? { ref: order.receipt_ref, url: order.receipt_url } : null,
    customer: {
      firstName: order.customer_first_name,
      lastName: order.customer_last_name,
      phone: order.customer_phone,
      email: order.customer_email,
    },
    snapshot,
    issues: parseIssues(order.payment_issue),
    emails: emails.map((email) => ({
      recipient: email.recipient,
      to: email.recipient === 'customer' ? order.customer_email : snapshot.contact.email,
      status: email.status,
      attempts: email.attempts,
      lastError: email.last_error,
      sentAt: email.sent_at,
      sending: email.lease_until > now,
    })),
    items: await Promise.all(
      items.map(async (item, index): Promise<AdminOrderItem> => {
        const original = await sign(item.raw_object_key);
        return {
          id: item.id,
          sizeLabel: item.size_label,
          sizeDimensions: item.size_dimensions,
          frameLabel: item.frame_label,
          selectedFiguresCount: item.figures_count,
          totalIls: item.item_total_ils,
          notes: item.item_notes,
          thumbUrl: await sign(item.thumb_object_key),
          displayUrl: await sign(item.display_object_key),
          downloadUrl: original && `${original}&download=${order.order_number}-${index + 1}`,
        };
      }),
    ),
  };
}

const orderExists = (db: D1Database, id: string) => db.prepare('SELECT 1 FROM orders WHERE id = ?').bind(id).first();

/** Only for paid orders, and only from the status the admin was looking at. */
export async function setFulfillment(db: D1Database, id: string, { from, to }: SetStatus): Promise<void> {
  const { meta } = await db
    .prepare("UPDATE orders SET fulfillment_status = ? WHERE id = ? AND payment_status = 'paid' AND fulfillment_status = ?")
    .bind(to, id, from)
    .run();
  if (meta.changes > 0) return;
  if (!(await orderExists(db, id))) throw notFound();
  throw conflict('The order is not paid, or its status has changed');
}

/** Marks one issue as handled. The entry itself stays, and so does the protection of the order's photos. */
export async function resolveIssue(db: D1Database, id: string, ref: string, note: string, now: number): Promise<PaymentIssue[]> {
  const { meta } = await db
    .prepare(
      `UPDATE orders SET payment_issue = (
         SELECT json_set(orders.payment_issue, '$[' || issue.key || '].resolvedAt', CAST(? AS INTEGER), '$[' || issue.key || '].note', ?)
         FROM json_each(orders.payment_issue) AS issue WHERE json_extract(issue.value, '$.ref') = ?)
       WHERE id = ? AND EXISTS (SELECT 1 FROM json_each(orders.payment_issue) AS issue
         WHERE json_extract(issue.value, '$.ref') = ? AND json_extract(issue.value, '$.resolvedAt') IS NULL)`,
    )
    .bind(now, note || null, ref, id, ref)
    .run();
  const order = await db.prepare('SELECT payment_issue FROM orders WHERE id = ?').bind(id).first<{ payment_issue: string | null }>();
  if (!order) throw notFound();
  if (meta.changes === 0) throw conflict('This issue is already resolved');
  return parseIssues(order.payment_issue);
}

interface ExportRow extends Pick<ListRow, 'id' | 'order_number' | 'customer_first_name' | 'customer_last_name' | 'created_at'> {
  total_ils: number;
  payment_status: PaymentStatus;
  fulfillment_status: FulfillmentStatus;
  paid_at: number | null;
  customer_phone: string;
  customer_email: string;
  receipt_ref: string | null;
}

const EXPORT_HEADER = [
  'מספר הזמנה',
  'נוצרה',
  'שולמה',
  'תשלום',
  'סטטוס',
  'שם',
  'טלפון',
  'מייל',
  'סכום בש״ח',
  'דיוקנאות',
  'אסמכתת קבלה',
];

export async function exportOrders(db: D1Database, filters: OrderFilters): Promise<{ csv: string; truncated: boolean }> {
  const { where, params } = filterSql(filters);
  const { results } = await db
    .prepare(`SELECT o.* FROM orders o WHERE ${where} ORDER BY o.created_at DESC, o.id DESC LIMIT ?`)
    .bind(...params, MAX_EXPORT_ROWS + 1)
    .all<ExportRow>();
  const orders = results.slice(0, MAX_EXPORT_ROWS);

  const { results: items } = await db
    .prepare('SELECT * FROM order_items WHERE order_id IN (SELECT value FROM json_each(?)) ORDER BY rowid')
    .bind(JSON.stringify(orders.map((order) => order.id)))
    .all<ItemRow & { order_id: string }>();
  const described = new Map<string, string[]>();
  for (const item of items) {
    const lines = described.get(item.order_id) ?? [];
    lines.push(`${item.size_label} ${item.size_dimensions}, ${item.frame_label}, דמויות: ${item.figures_count}`);
    described.set(item.order_id, lines);
  }

  const rows = orders.map((order) => [
    order.order_number,
    formatIsraelTime(order.created_at),
    order.paid_at === null ? null : formatIsraelTime(order.paid_at),
    PAYMENT_LABELS[order.payment_status],
    // The work status of an unpaid order means nothing.
    order.payment_status === 'paid' ? FULFILLMENT_LABELS[order.fulfillment_status] : null,
    fullName(order),
    formatIsraeliMobile(order.customer_phone),
    order.customer_email,
    order.total_ils,
    (described.get(order.id) ?? []).join('; '),
    order.receipt_ref,
  ]);
  return { csv: toCsv([EXPORT_HEADER, ...rows]), truncated: results.length > MAX_EXPORT_ROWS };
}
