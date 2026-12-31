import { configSnapshotSchema } from '@shira/shared';
import { emailAdapter, publicBaseUrl } from '../config/env';
import type { EmailMessage, EmailRecipient, InlineImage } from '../email/adapter';
import { renderOrderMail, type OrderMailItem } from '../email/order-templates';
import { signMediaPath } from '../lib/media-signing';

/** While a mail is being sent, nobody else may try it for this long. */
const LEASE_SECONDS = 5 * 60;
const RETRY_SECONDS = 30 * 60;
const GIVE_UP_SECONDS = 24 * 60 * 60;
const LINK_SECONDS = 14 * 24 * 60 * 60;
const MAX_PER_RUN = 50;

interface OrderRow {
  order_number: string;
  customer_first_name: string;
  customer_last_name: string | null;
  customer_email: string;
  customer_phone: string;
  total_ils: number;
  config_snapshot_json: string;
  receipt_ref: string | null;
  receipt_url: string | null;
  paid_at: number;
}

interface ItemRow {
  size_label: string;
  size_dimensions: string;
  frame_label: string;
  figures_count: number;
  item_total_ils: number;
  item_notes: string | null;
  display_object_key: string;
  thumb_object_key: string;
}

async function buildMessage(env: Env, orderId: string, recipient: EmailRecipient, now: number): Promise<EmailMessage> {
  const order = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first<OrderRow>();
  if (!order) throw new Error('Order not found');
  const { results } = await env.DB.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY rowid')
    .bind(orderId)
    .all<ItemRow>();

  const baseUrl = publicBaseUrl(env);
  // The snapshot, not the current settings: the mail describes what was bought.
  const config = configSnapshotSchema.parse(JSON.parse(order.config_snapshot_json));
  const images: InlineImage[] = [];
  const items: OrderMailItem[] = [];
  for (const [index, item] of results.entries()) {
    const thumb = await env.STORAGE.get(item.thumb_object_key);
    const cid = thumb ? `photo-${index + 1}` : null;
    if (thumb && cid) {
      const contentType = thumb.httpMetadata?.contentType ?? 'image/jpeg';
      images.push({ cid, contentType, bytes: new Uint8Array(await thumb.arrayBuffer()) });
    }
    items.push({
      sizeLabel: item.size_label,
      dimensions: item.size_dimensions,
      frame: item.frame_label,
      figuresCount: item.figures_count,
      totalIls: item.item_total_ils,
      notes: item.item_notes,
      cid,
      highResUrl: baseUrl + (await signMediaPath(item.display_object_key, now + LINK_SECONDS, env.MEDIA_SIGNING_SECRET)),
    });
  }

  const mail = renderOrderMail(recipient, {
    orderNumber: order.order_number,
    paidAt: order.paid_at,
    totalIls: order.total_ils,
    receipt: order.receipt_ref ? { ref: order.receipt_ref, url: order.receipt_url } : null,
    customer: {
      firstName: order.customer_first_name,
      lastName: order.customer_last_name,
      phone: order.customer_phone,
      email: order.customer_email,
    },
    config,
    items,
  });
  const studio = config.contact.email;
  const addresses =
    recipient === 'customer'
      ? { to: order.customer_email, replyTo: studio }
      : { to: studio, replyTo: order.customer_email };
  return { recipient, ...addresses, ...mail, images };
}

/**
 * Sends one mail if nobody else is sending it, and reports whether it tried. Never rejects because of the mail
 * itself: a failure is recorded and retried later, and does not affect the other recipient.
 *
 * Without `manual`, only a mail that is due. With it, any mail, even one already sent, as long as nothing has
 * happened since the admin saw `expectedAttempts`.
 */
export async function deliverEmail(
  env: Env,
  orderId: string,
  recipient: EmailRecipient,
  now: number,
  manual?: { expectedAttempts: number },
): Promise<boolean> {
  const claimed = await env.DB.prepare(
    `UPDATE order_emails SET attempts = attempts + 1, next_retry_at = ?, lease_until = ?
     WHERE order_id = ? AND recipient = ? AND lease_until <= ?
       AND ${manual ? 'attempts = ?' : "status <> 'sent' AND next_retry_at <= ?"}
       AND EXISTS (SELECT 1 FROM orders WHERE id = order_id AND payment_status = 'paid')`,
  )
    .bind(now + LEASE_SECONDS, now + LEASE_SECONDS, orderId, recipient, now, manual ? manual.expectedAttempts : now)
    .run();
  if (claimed.meta.changes === 0) return false;

  try {
    await emailAdapter(env).send(await buildMessage(env, orderId, recipient, now));
  } catch (error) {
    console.error(`Mail to ${recipient} of order ${orderId} failed:`, error);
    await env.DB.prepare(
      "UPDATE order_emails SET status = 'failed', next_retry_at = ?, lease_until = 0, last_error = ? WHERE order_id = ? AND recipient = ?",
    )
      .bind(now + RETRY_SECONDS, String(error).slice(0, 500), orderId, recipient)
      .run();
    return true;
  }
  await env.DB.prepare(
    "UPDATE order_emails SET status = 'sent', sent_at = ?, lease_until = 0, last_error = NULL WHERE order_id = ? AND recipient = ?",
  )
    .bind(now, orderId, recipient)
    .run();
  return true;
}

export async function deliverOrderEmails(env: Env, orderId: string, now: number): Promise<void> {
  await Promise.all([deliverEmail(env, orderId, 'customer', now), deliverEmail(env, orderId, 'artist', now)]);
}

/** Everything still owed for orders paid in the last 24 hours. After that, `/admin` shows the failure. */
export async function deliverDueEmails(env: Env, now: number): Promise<void> {
  const { results } = await env.DB.prepare(
    `SELECT e.order_id, e.recipient FROM order_emails e JOIN orders o ON o.id = e.order_id
     WHERE e.status <> 'sent' AND e.next_retry_at <= ? AND o.payment_status = 'paid' AND o.paid_at >= ?
     ORDER BY e.next_retry_at LIMIT ?`,
  )
    .bind(now, now - GIVE_UP_SECONDS, MAX_PER_RUN)
    .all<{ order_id: string; recipient: EmailRecipient }>();
  for (const { order_id, recipient } of results) await deliverEmail(env, order_id, recipient, now);
}
