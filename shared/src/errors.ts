import { z } from 'zod';

export const ERROR_CODES = [
  'VALIDATION_FAILED',
  'NOT_FOUND',
  'CONFIG_UNAVAILABLE',
  'INTERNAL',
  'FILE_TOO_LARGE',
  'UNSUPPORTED_FORMAT',
  'RATE_LIMITED',
  'UNAUTHORIZED',
  'UPLOAD_EXPIRED',
  'ALREADY_ORDERED',
  'PRICE_CHANGED',
  'PAYMENT_FAILED',
  'CONFLICT',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export const apiErrorSchema = z.object({
  error: z.object({
    code: z.enum(ERROR_CODES),
    message: z.string(),
    fieldErrors: z.record(z.string(), z.string()).optional(),
  }),
});

export type ApiError = z.infer<typeof apiErrorSchema>;
