import { configSnapshotSchema } from '@shira/shared';
import { emailAdapter, publicBaseUrl } from '../config/env';
import { EmailSendError, type EmailMessage, type EmailRecipient, type InlineImage } from '../email/adapter';
import { renderOrderMail, type OrderMailItem } from '../email/order-templates';
import { signMediaPath } from '../lib/media-signing';

/** While a mail is being sent, nobody else may try it for this long. */
const LEASE_SECONDS = 5 * 60;
const RETRY_SECONDS = 30 * 60;
const GIVE_UP_SECONDS = 24 * 60 * 60;
const LINK_SECONDS = 14 * 24 * 60 * 60;
const MAX_PER_RUN = 50;
/** `next_retry_at` of a mail that only a manual resend may try again (the year 2286). */
const NEVER = 9_999_999_999;

/** `skipped`: not due, or someone else is sending it. */
export type Delivery = 'skipped' | 'sent' | 'failed' | 'rate_limited';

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

/**
 * Without `manualAt` the content depends only on the order, never on the time of the attempt: a provider
 * refuses a retry that has the same idempotency key and different content.
 */
async function buildMessage(
  env: Env,
  orderId: string,
  recipient: EmailRecipient,
  idempotencyKey: string,
  manualAt: number | null,
): Promise<EmailMessage> {
  const order = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first<OrderRow>();
  if (!order) throw new Error('Order not found');
  const { results } = await env.DB.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY rowid')
    .bind(orderId)
    .all<ItemRow>();

  const baseUrl = publicBaseUrl(env);
  const linkExpiry = (manualAt ?? order.paid_at) + LINK_SECONDS;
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
      highResUrl: baseUrl + (await signMediaPath(item.display_object_key, linkExpiry, env.MEDIA_SIGNING_SECRET)),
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
  return { recipient, ...addresses, ...mail, images, idempotencyKey };
}

/**
 * Sends one mail if nobody else is sending it. Never rejects because of the mail itself: a failure is recorded,
 * retried later if that can help, and does not affect the other recipient.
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
): Promise<Delivery> {
  const claim = await env.DB.prepare(
    `UPDATE order_emails SET attempts = attempts + 1, next_retry_at = ?, lease_until = ?
     WHERE order_id = ? AND recipient = ? AND lease_until <= ?
       AND ${manual ? 'attempts = ?' : "status <> 'sent' AND next_retry_at <= ?"}
       AND EXISTS (SELECT 1 FROM orders WHERE id = order_id AND payment_status = 'paid')
     RETURNING attempts, sent_at`,
  )
    .bind(now + LEASE_SECONDS, now + LEASE_SECONDS, orderId, recipient, now, manual ? manual.expectedAttempts : now)
    .first<{ attempts: number; sent_at: number | null }>();
  if (!claim) return 'skipped';

  // `sent_at` outlives a failed resend. Its retries need a key of their own: that of the delivered mail would
  // only return the old answer.
  const attempt = manual ? `manual-${claim.attempts}` : `auto-${claim.sent_at ?? 0}`;

  try {
    await emailAdapter(env).send(
      await buildMessage(env, orderId, recipient, `${orderId}/${recipient}/${attempt}`, manual ? now : null),
    );
  } catch (error) {
    const failure = error instanceof EmailSendError ? error : null;
    const retryAt = failure?.retryable === false ? NEVER : now + Math.max(RETRY_SECONDS, failure?.retryAfterSeconds ?? 0);
    console.error(`Mail to ${recipient} of order ${orderId} failed:`, error);
    await env.DB.prepare(
      "UPDATE order_emails SET status = 'failed', next_retry_at = ?, lease_until = 0, last_error = ? WHERE order_id = ? AND recipient = ?",
    )
      .bind(retryAt, String(error).slice(0, 500), orderId, recipient)
      .run();
    return failure?.rateLimited ? 'rate_limited' : 'failed';
  }
  await env.DB.prepare(
    "UPDATE order_emails SET status = 'sent', sent_at = ?, lease_until = 0, last_error = NULL WHERE order_id = ? AND recipient = ?",
  )
    .bind(now, orderId, recipient)
    .run();
  return 'sent';
}

export async function deliverOrderEmails(env: Env, orderId: string, now: number): Promise<void> {
  // Waits for both even if one rejects, or the Worker could stop while the other is being sent.
  const results = await Promise.allSettled([deliverEmail(env, orderId, 'customer', now), deliverEmail(env, orderId, 'artist', now)]);
  for (const result of results) if (result.status === 'rejected') console.error(`Mail of order ${orderId}:`, result.reason);
}

/**
 * Everything still owed for orders paid in the last 24 hours, one mail at a time. After that, `/admin` shows the
 * failure. When the provider asks to slow down, the rest waits, unclaimed, for the next run.
 */
export async function deliverDueEmails(env: Env, now: number): Promise<void> {
  const startedAt = Date.now();
  const { results } = await env.DB.prepare(
    `SELECT e.order_id, e.recipient FROM order_emails e JOIN orders o ON o.id = e.order_id
     WHERE e.status <> 'sent' AND e.next_retry_at <= ? AND o.payment_status = 'paid' AND o.paid_at >= ?
     ORDER BY e.next_retry_at LIMIT ?`,
  )
    .bind(now, now - GIVE_UP_SECONDS, MAX_PER_RUN)
    .all<{ order_id: string; recipient: EmailRecipient }>();
  for (const { order_id, recipient } of results) {
    // A long run must not hand out leases that have already expired.
    const elapsed = Math.floor((Date.now() - startedAt) / 1000);
    try {
      if ((await deliverEmail(env, order_id, recipient, now + elapsed)) === 'rate_limited') return;
    } catch (error) {
      console.error(`Mail to ${recipient} of order ${order_id}:`, error);
    }
  }
}
