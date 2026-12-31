import { z } from 'zod';

// Must match the CHECK constraints in migrations/0001_init.sql.
export const PAYMENT_STATUSES = ['pending_payment', 'paid', 'failed', 'cancelled'] as const;
export const FULFILLMENT_STATUSES = [
  'new',
  'in_progress',
  'awaiting_approval',
  'ready_for_pickup',
  'completed',
  'cancelled',
] as const;

export const paymentStatusSchema = z.enum(PAYMENT_STATUSES);
export const fulfillmentStatusSchema = z.enum(FULFILLMENT_STATUSES);

export type PaymentStatus = z.infer<typeof paymentStatusSchema>;
export type FulfillmentStatus = z.infer<typeof fulfillmentStatusSchema>;
