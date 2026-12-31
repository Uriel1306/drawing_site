import {
  emailRecipientSchema,
  orderFiltersSchema,
  resendEmailSchema,
  resolveIssueSchema,
  setStatusSchema,
} from '@shira/shared';
import { Hono, type Context } from 'hono';
import { HttpError } from '../../errors';
import { nowSeconds } from '../../lib/time';
import { parseOrThrow, readJson } from '../../lib/validate';
import { exportOrders, listOrders, readOrder, readSummary, resolveIssue, setFulfillment } from '../../services/admin-orders';
import { deliverEmail } from '../../services/order-emails';

const readFilters = (c: Context) =>
  parseOrThrow(orderFiltersSchema, {
    q: c.req.query('q'),
    include: c.req.query('include'),
    fulfillment: c.req.query('fulfillment') || undefined,
    view: c.req.query('view') || undefined,
  });

export const summary = new Hono<{ Bindings: Env }>().get('/', async (c) => c.json(await readSummary(c.env.DB)));

export const orders = new Hono<{ Bindings: Env }>()
  .get('/', async (c) => c.json(await listOrders(c.env.DB, readFilters(c), c.req.query('cursor'))))
  .get('/export.csv', async (c) => {
    const { csv, truncated } = await exportOrders(c.env.DB, readFilters(c));
    if (truncated) c.header('X-Export-Truncated', '1');
    c.header('Content-Type', 'text/csv; charset=utf-8');
    c.header('Content-Disposition', 'attachment; filename="orders.csv"');
    return c.body(csv);
  })
  .get('/:id', async (c) => c.json(await readOrder(c.env, c.req.param('id'), nowSeconds())))
  .patch('/:id/status', async (c) => {
    const change = await readJson(c, setStatusSchema);
    await setFulfillment(c.env.DB, c.req.param('id'), change);
    return c.json({ fulfillmentStatus: change.to });
  })
  .post('/:id/issues/resolve', async (c) => {
    const { ref, note } = await readJson(c, resolveIssueSchema);
    return c.json({ issues: await resolveIssue(c.env.DB, c.req.param('id'), ref, note, nowSeconds()) });
  })
  .post('/:id/emails/:recipient/resend', async (c) => {
    const recipient = emailRecipientSchema.safeParse(c.req.param('recipient'));
    if (!recipient.success) throw new HttpError(404, 'NOT_FOUND', 'Unknown recipient');
    const { expectedAttempts } = await readJson(c, resendEmailSchema);
    const id = c.req.param('id');
    const delivery = deliverEmail(c.env, id, recipient.data, nowSeconds(), { expectedAttempts });
    // Finishes, and is recorded, even if the admin leaves the page.
    c.executionCtx.waitUntil(delivery);
    if ((await delivery) === 'skipped') throw new HttpError(409, 'CONFLICT', 'The order is not paid, or this mail was just sent or is being sent');
    const { emails } = await readOrder(c.env, id, nowSeconds());
    return c.json({ email: emails.find((email) => email.recipient === recipient.data) });
  });
