import type { PaymentResult } from '../payments/adapter';

/** `flagged`: money that does not fit the order. `unknown`: no such order. */
export type PaymentOutcome = 'paid' | 'duplicate' | 'flagged' | 'ignored' | 'unknown';

/**
 * The only code that marks an order paid; used by the callback and by the scheduled status check.
 * One batch, so "paid" and "these mails are owed" are saved together. Repeating a result changes nothing.
 */
export async function applyPayment(db: D1Database, result: PaymentResult, now: number): Promise<PaymentOutcome> {
  const { orderId, paymentRef, amountIls, outcome, receipt } = result;
  // An unpaid order simply stays payable, and a paid one stays paid, whatever order the callbacks arrive in.
  if (outcome !== 'paid') return 'ignored';

  const [paid, , flagged] = await db.batch([
    db
      .prepare(
        `UPDATE orders SET payment_status = 'paid', payment_ref = ?, paid_at = ?, receipt_ref = ?, receipt_url = ?
         WHERE id = ? AND payment_status = 'pending_payment' AND total_ils = ?
           AND NOT EXISTS (SELECT 1 FROM orders WHERE payment_ref = ?)`,
      )
      .bind(paymentRef, now, receipt?.ref ?? null, receipt?.url ?? null, orderId, amountIls, paymentRef),
    db
      .prepare(
        `INSERT OR IGNORE INTO order_emails (order_id, recipient, next_retry_at)
         SELECT orders.id, recipients.value, ? FROM orders, json_each('["customer","artist"]') AS recipients
         WHERE orders.id = ? AND orders.payment_status = 'paid' AND orders.payment_ref = ?`,
      )
      .bind(now, orderId, paymentRef),
    db
      .prepare(
        `UPDATE orders SET payment_issue = json_insert(coalesce(payment_issue, '[]'), '$[#]', json_set(json(?), '$.reason', CASE
             WHEN EXISTS (SELECT 1 FROM orders AS other WHERE other.payment_ref = ?) THEN 'reused_reference'
             WHEN payment_status = 'paid' THEN 'second_payment'
             WHEN payment_status = 'cancelled' THEN 'late_payment'
             ELSE 'wrong_amount' END))
         WHERE id = ? AND payment_ref IS NOT ?
           AND NOT EXISTS (SELECT 1 FROM json_each(coalesce(payment_issue, '[]')) WHERE json_extract(value, '$.ref') = ?)`,
      )
      .bind(JSON.stringify({ ref: paymentRef, amountIls, at: now }), paymentRef, orderId, paymentRef, paymentRef),
  ]);

  if (paid?.meta.changes) return 'paid';
  if (flagged?.meta.changes) {
    console.error(`Payment ${paymentRef} does not fit order ${orderId}; flagged for the studio`);
    return 'flagged';
  }
  return (await db.prepare('SELECT 1 FROM orders WHERE id = ?').bind(orderId).first()) ? 'duplicate' : 'unknown';
}
