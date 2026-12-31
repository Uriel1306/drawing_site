import { paymentAdapter } from '../config/env';
import { applyPayment } from './apply-payment';
import { cleanupOrphans } from './cleanup';
import { deliverDueEmails } from './order-emails';

const MIN_UNPAID_SECONDS = 10 * 60;
const MAX_UNPAID_SECONDS = 48 * 60 * 60;
const MAX_STATUS_CHECKS = 50;
const RATE_LIMIT_ROW_SECONDS = 24 * 60 * 60;

/** Asks the provider about recent unpaid orders, in case a callback never arrived. */
async function checkUnpaidOrders(env: Env, now: number): Promise<void> {
  const adapter = paymentAdapter(env);
  if (!adapter) return;
  const { results } = await env.DB.prepare(
    `SELECT id, payment_session_ref FROM orders
     WHERE payment_status = 'pending_payment' AND payment_issue IS NULL AND payment_session_ref IS NOT NULL
       AND payment_provider = ? AND created_at BETWEEN ? AND ?
     ORDER BY created_at DESC LIMIT ?`,
  )
    .bind(adapter.name, now - MAX_UNPAID_SECONDS, now - MIN_UNPAID_SECONDS, MAX_STATUS_CHECKS)
    .all<{ id: string; payment_session_ref: string }>();

  for (const { id, payment_session_ref } of results) {
    try {
      const result = await adapter.getPaymentStatus(payment_session_ref);
      if (result) await applyPayment(env.DB, result, now);
    } catch (error) {
      console.error(`Payment status check failed for order ${id}:`, error);
    }
  }
}

const deleteOldRateLimits = (env: Env, now: number) =>
  env.DB.prepare('DELETE FROM rate_limits WHERE window_start < ?')
    .bind(now - RATE_LIMIT_ROW_SECONDS)
    .run();

/** The hourly job. A duty that fails is logged and picked up by the next run; the others still happen. */
export async function runScheduledJob(env: Env, now: number): Promise<void> {
  const duties: [string, () => Promise<unknown>][] = [
    ['cleanup', () => cleanupOrphans({ db: env.DB, storage: env.STORAGE, now })],
    // Before the mails, so an order found paid here is mailed in the same run.
    ['unpaid orders', () => checkUnpaidOrders(env, now)],
    ['emails', () => deliverDueEmails(env, now)],
    ['rate limits', () => deleteOldRateLimits(env, now)],
  ];
  for (const [name, run] of duties) {
    try {
      await run();
    } catch (error) {
      console.error(`Scheduled job, ${name}:`, error);
    }
  }
}
