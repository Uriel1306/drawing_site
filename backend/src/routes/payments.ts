import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { paymentAdapter } from '../config/env';
import { HttpError } from '../errors';
import { nowSeconds } from '../lib/time';
import { applyPayment } from '../services/apply-payment';
import { deliverOrderEmails } from '../services/order-emails';

const MAX_CALLBACK_BYTES = 16 * 1024;
const refused = () => new HttpError(401, 'UNAUTHORIZED', 'Invalid signature');

/**
 * Every verified callback is answered with 200, whatever it leads to; only a fault of ours returns an
 * error, so that the provider tries again.
 */
export const payments = new Hono<{ Bindings: Env }>().post(
  '/webhook',
  bodyLimit({
    maxSize: MAX_CALLBACK_BYTES,
    onError: () => {
      throw refused();
    },
  }),
  async (c) => {
    const adapter = paymentAdapter(c.env);
    // The signature covers the exact bytes, so nothing may parse the body before this.
    const result = await adapter?.verifyCallback(new Uint8Array(await c.req.arrayBuffer()), c.req.raw.headers);
    if (!result) throw refused();

    const outcome = await applyPayment(c.env.DB, result, nowSeconds());
    if (outcome === 'unknown') console.error(`Payment ${result.paymentRef} names an unknown order`);
    // After the reply: a slow or failing mail must not make the provider repeat the callback.
    if (outcome === 'paid') c.executionCtx.waitUntil(deliverOrderEmails(c.env, result.orderId, nowSeconds()));
    return c.json({ received: true });
  },
);
