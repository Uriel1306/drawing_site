import { z } from 'zod';
import { contactSchema, pricingSchema } from './config';
import { MAX_ITEM_NOTES_LENGTH, MAX_ITEMS_PER_ORDER } from './order-items';
import { normalizeIsraeliMobile } from './phone';
import { paymentStatusSchema } from './status';

const objectKey = z.string().max(200).startsWith('private-orders/');
const singleLine = z.string().trim().max(50).regex(/^[^\u0000-\u001f\u007f]*$/);

export const customerSchema = z.strictObject({
  firstName: singleLine.min(1),
  lastName: singleLine.default(''),
  phone: z.string().transform((value, context) => {
    const phone = normalizeIsraeliMobile(value);
    if (phone) return phone;
    context.addIssue({ code: 'custom', message: 'Not an Israeli mobile number' });
    return z.NEVER;
  }),
  email: z.string().trim().pipe(z.email().max(254)),
});

export const orderItemSchema = z.strictObject({
  objectKeys: z.strictObject({ raw: objectKey, display: objectKey, thumb: objectKey }),
  sizeId: z.string().min(1).max(100),
  frame: z.string().min(1).max(100),
  selectedFiguresCount: z.number().int().min(1),
  notes: z.string().trim().max(MAX_ITEM_NOTES_LENGTH),
});

/** Strict everywhere: an unknown field, such as a price or a card number, is refused. */
export const orderRequestSchema = z.strictObject({
  customer: customerSchema,
  acceptedTerms: z.literal(true),
  /** The total the customer saw. Only compared with the server's own; never stored. */
  expectedTotalIls: z.number().int().nonnegative(),
  items: z
    .array(orderItemSchema)
    .min(1)
    .max(MAX_ITEMS_PER_ORDER)
    .superRefine((items, context) => {
      const seen = new Set<string>();
      for (const [index, { objectKeys }] of items.entries()) {
        // Within one item, `display` may be the same file as `raw`.
        const keys = new Set(Object.values(objectKeys));
        const repeated = objectKeys.thumb === objectKeys.raw || objectKeys.thumb === objectKeys.display;
        if (repeated || [...keys].some((key) => seen.has(key))) {
          context.addIssue({ code: 'custom', path: [index, 'objectKeys'], message: 'A photo is used twice' });
        }
        for (const key of keys) seen.add(key);
      }
    }),
});

/** What the browser sends. */
export type OrderRequestInput = z.input<typeof orderRequestSchema>;
/** After validation: trimmed, and with the phone in its stored form. */
export type OrderRequest = z.output<typeof orderRequestSchema>;

export const orderResponseSchema = z.object({
  orderId: z.uuid(),
  orderNumber: z.string(),
  totalIls: z.number().int().nonnegative(),
  /** The provider's page, or a path of our own for the local mock. */
  paymentUrl: z.string().regex(/^(?:https:\/\/|\/api\/)/),
});
export type OrderResponse = z.infer<typeof orderResponseSchema>;

export const orderStatusSchema = z.object({
  orderNumber: z.string(),
  paymentStatus: paymentStatusSchema,
  totalIls: z.number().int().nonnegative(),
  receiptRef: z.string().nullable(),
  receiptUrl: z.string().nullable(),
  /** Money arrived that does not fit the order; the studio has to look at it. */
  needsAttention: z.boolean(),
});
export type OrderStatus = z.infer<typeof orderStatusSchema>;

/** The configuration an order was made with. Written once, never updated. */
export const configSnapshotSchema = z.object({
  pricing: pricingSchema,
  contact: contactSchema,
  pickupLocation: z.string(),
  configUpdatedAt: z.number().int(),
});
export type ConfigSnapshot = z.infer<typeof configSnapshotSchema>;
