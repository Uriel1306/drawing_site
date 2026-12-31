import { z } from 'zod';
import { configSnapshotSchema } from './orders';
import { normalizeIsraeliMobile } from './phone';
import { fulfillmentStatusSchema, paymentStatusSchema, type FulfillmentStatus, type PaymentStatus } from './status';

export const MAX_PASSWORD_LENGTH = 256;
export const MAX_ISSUE_NOTE_LENGTH = 500;
export const MAX_SEARCH_LENGTH = 100;

export const PAYMENT_LABELS: Record<PaymentStatus, string> = {
  pending_payment: 'ממתינה לתשלום',
  paid: 'שולמה',
  failed: 'התשלום נכשל',
  cancelled: 'בוטלה לפני תשלום',
};
export const FULFILLMENT_LABELS: Record<FulfillmentStatus, string> = {
  new: 'חדשה',
  awaiting_approval: 'ממתינה לאישור',
  in_progress: 'בעבודה',
  ready_for_pickup: 'מוכנה לאיסוף',
  completed: 'הושלמה',
  cancelled: 'בוטלה',
};

/** What the admin may choose. `new` is only where a paid order starts. */
export const SETTABLE_STATUSES = ['awaiting_approval', 'in_progress', 'ready_for_pickup', 'completed', 'cancelled'] as const;

const seconds = z.number().int();
const ils = z.number().int().nonnegative();

export const loginSchema = z.strictObject({
  email: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(MAX_PASSWORD_LENGTH),
});
export type Login = z.input<typeof loginSchema>;

export const adminSessionSchema = z.object({ authenticated: z.boolean(), expiresAt: seconds.optional() });
export type AdminSession = z.infer<typeof adminSessionSchema>;

export const summarySchema = z.object({
  new: z.number(),
  awaitingApproval: z.number(),
  inProgress: z.number(),
  readyForPickup: z.number(),
  openIssues: z.number(),
  failedEmails: z.number(),
  /** Without orders that were cancelled after payment. */
  paidRevenueIls: z.number(),
});
export type Summary = z.infer<typeof summarySchema>;

/** Unpaid orders are hidden unless asked for. An order with an open payment issue is always listed. */
export const orderFiltersSchema = z.object({
  q: z.string().trim().max(MAX_SEARCH_LENGTH).default(''),
  include: z
    .string()
    .default('')
    .transform((list) => list.split(',').filter(Boolean))
    .pipe(z.array(z.enum(['pending', 'cancelled'])).max(2)),
  fulfillment: fulfillmentStatusSchema.optional(),
  /** `active`: paid work that is not finished. `issues`: open payment issues only. Without it, `include` decides. */
  view: z.enum(['active', 'issues']).optional(),
});
export type OrderFilters = z.output<typeof orderFiltersSchema>;

export const orderRowSchema = z.object({
  id: z.string(),
  orderNumber: z.string(),
  customerName: z.string(),
  createdAt: seconds,
  totalIls: ils,
  itemsCount: z.number().int(),
  paymentStatus: paymentStatusSchema,
  fulfillmentStatus: fulfillmentStatusSchema,
  openIssues: z.number().int(),
  failedEmails: z.number().int(),
});
export type OrderRow = z.infer<typeof orderRowSchema>;
export const orderListSchema = z.object({ orders: z.array(orderRowSchema), nextCursor: z.string().nullable() });
export type OrderList = z.infer<typeof orderListSchema>;

export const paymentIssueSchema = z.object({
  ref: z.string(),
  amountIls: z.number(),
  at: z.number(),
  reason: z.string(),
  resolvedAt: z.number().nullish(),
  note: z.string().nullish(),
});
export type PaymentIssue = z.infer<typeof paymentIssueSchema>;
export const issuesResponseSchema = z.object({ issues: z.array(paymentIssueSchema) });

export const emailRecipientSchema = z.enum(['customer', 'artist']);
export const orderEmailSchema = z.object({
  recipient: emailRecipientSchema,
  to: z.string(),
  status: z.enum(['pending', 'sent', 'failed']),
  attempts: z.number().int(),
  lastError: z.string().nullable(),
  sentAt: seconds.nullable(),
  sending: z.boolean(),
});
export type OrderEmail = z.infer<typeof orderEmailSchema>;
export const emailResponseSchema = z.object({ email: orderEmailSchema });

const mediaUrl = z.string().startsWith('/api/media/private/').nullable();
export const adminOrderItemSchema = z.object({
  id: z.string(),
  sizeLabel: z.string(),
  sizeDimensions: z.string(),
  frameLabel: z.string(),
  selectedFiguresCount: z.number().int(),
  totalIls: ils,
  notes: z.string().nullable(),
  /** Signed for a few minutes; null when the file no longer exists. */
  thumbUrl: mediaUrl,
  displayUrl: mediaUrl,
  downloadUrl: mediaUrl,
});
export type AdminOrderItem = z.infer<typeof adminOrderItemSchema>;

export const adminOrderSchema = z.object({
  id: z.string(),
  orderNumber: z.string(),
  paymentStatus: paymentStatusSchema,
  fulfillmentStatus: fulfillmentStatusSchema,
  createdAt: seconds,
  paidAt: seconds.nullable(),
  totalIls: ils,
  receipt: z.object({ ref: z.string(), url: z.string().nullable() }).nullable(),
  customer: z.object({ firstName: z.string(), lastName: z.string().nullable(), phone: z.string(), email: z.string() }),
  /** What was agreed when the order was made; never the current settings. */
  snapshot: configSnapshotSchema,
  issues: z.array(paymentIssueSchema),
  emails: z.array(orderEmailSchema),
  items: z.array(adminOrderItemSchema),
});
export type AdminOrder = z.infer<typeof adminOrderSchema>;

export const setStatusSchema = z.strictObject({ from: fulfillmentStatusSchema, to: z.enum(SETTABLE_STATUSES) });
export type SetStatus = z.infer<typeof setStatusSchema>;
export const statusResponseSchema = z.object({ fulfillmentStatus: fulfillmentStatusSchema });

export const resolveIssueSchema = z.strictObject({
  ref: z.string().min(1).max(200),
  note: z.string().trim().max(MAX_ISSUE_NOTE_LENGTH).default(''),
});

/** The number of attempts the admin saw, so a double click sends one mail. */
export const resendEmailSchema = z.strictObject({ expectedAttempts: z.number().int().nonnegative() });

const amount = z.number().int().min(0).max(100_000);
const line = (max: number) => z.string().trim().min(1).max(max).regex(/^[^\u0000-\u001f\u007f]*$/);

export const configUpdateSchema = z.strictObject({
  /** By size id. Must name every existing size and no other. */
  prices: z.record(z.string(), amount.min(1)),
  extraFigureFeeIls: amount,
  maxFiguresPerImage: z.number().int().min(1).max(20),
  phone: z.string().transform((value, context) => {
    const phone = normalizeIsraeliMobile(value);
    if (phone) return phone;
    context.addIssue({ code: 'custom', message: 'Not an Israeli mobile number' });
    return z.NEVER;
  }),
  email: z.string().trim().pipe(z.email().max(254)),
  turnaroundText: line(100),
  pickupLocation: line(200),
  /** `updatedAt` of the settings being edited. */
  expectedUpdatedAt: seconds,
});
export type ConfigUpdateInput = z.input<typeof configUpdateSchema>;
export type ConfigUpdate = z.output<typeof configUpdateSchema>;

const path = z.object({ deletedFiles: z.number(), failed: z.boolean() });
export const cleanupResponseSchema = z.object({ pathA: path, pathB: path.extend({ cancelledOrders: z.number() }) });
export type CleanupResponse = z.infer<typeof cleanupResponseSchema>;
