import { orderRequestSchema, type OrderStatus, type PaymentStatus } from '@shira/shared';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { paymentAdapter } from '../config/env';
import { HttpError } from '../errors';
import { enforceRateLimit } from '../lib/enforce-rate-limit';
import { nowSeconds } from '../lib/time';
import { createOrder } from '../services/create-order';

const ORDERS_PER_WINDOW = 20;
const ORDER_WINDOW_SECONDS = 15 * 60;
// One full wait on the confirmation page takes about 20 requests, and a household shares one address.
const STATUS_PER_WINDOW = 300;
const STATUS_WINDOW_SECONDS = 5 * 60;
const MAX_REQUEST_BYTES = 64 * 1024;

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

interface StatusRow {
  order_number: string;
  payment_status: PaymentStatus;
  total_ils: number;
  receipt_ref: string | null;
  receipt_url: string | null;
  payment_issue: string | null;
}

export const orders = new Hono<{ Bindings: Env }>()
  .post(
    '/',
    bodyLimit({
      maxSize: MAX_REQUEST_BYTES,
      onError: () => {
        throw new HttpError(413, 'VALIDATION_FAILED', 'Order is too large');
      },
    }),
    async (c) => {
      await enforceRateLimit(c, 'order', ORDERS_PER_WINDOW, ORDER_WINDOW_SECONDS);
      const parsed = orderRequestSchema.safeParse(await c.req.json().catch(() => null));
      if (!parsed.success) {
        const fieldErrors = Object.fromEntries(
          parsed.error.issues.map((issue) => [issue.path.join('.') || 'body', issue.message]),
        );
        throw new HttpError(400, 'VALIDATION_FAILED', 'Invalid order', fieldErrors);
      }

      const adapter = paymentAdapter(c.env);
      if (!adapter) {
        console.error('No payment adapter is configured');
        throw new HttpError(503, 'PAYMENT_FAILED', 'Payments are not available');
      }
      const { created, order } = await createOrder(
        { db: c.env.DB, storage: c.env.STORAGE, adapter, now: nowSeconds() },
        parsed.data,
      );
      return c.json(order, created ? 201 : 200);
    },
  )
  .get('/:id/status', async (c) => {
    c.header('Cache-Control', 'no-store');
    await enforceRateLimit(c, 'order-status', STATUS_PER_WINDOW, STATUS_WINDOW_SECONDS);

    // Only the unguessable id works here; an order number can be read over someone's shoulder.
    const id = c.req.param('id');
    const row = UUID.test(id)
      ? await c.env.DB.prepare(
          'SELECT order_number, payment_status, total_ils, receipt_ref, receipt_url, payment_issue FROM orders WHERE id = ?',
        )
          .bind(id)
          .first<StatusRow>()
      : null;
    if (!row) throw new HttpError(404, 'NOT_FOUND', 'Not found');

    return c.json({
      orderNumber: row.order_number,
      paymentStatus: row.payment_status,
      totalIls: row.total_ils,
      receiptRef: row.receipt_ref,
      receiptUrl: row.receipt_url,
      needsAttention: row.payment_issue !== null && row.payment_status !== 'paid',
    } satisfies OrderStatus);
  });
