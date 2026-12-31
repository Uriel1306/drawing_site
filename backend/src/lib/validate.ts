import type { Context } from 'hono';
import type { z } from 'zod';
import { HttpError } from '../errors';

/** The parsed value, or a 400 that names each field at fault. */
export function parseOrThrow<T extends z.ZodType>(schema: T, value: unknown, message = 'Invalid request'): z.output<T> {
  const parsed = schema.safeParse(value);
  if (parsed.success) return parsed.data;
  const fieldErrors = Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join('.') || 'body', issue.message]));
  throw new HttpError(400, 'VALIDATION_FAILED', message, fieldErrors);
}

export const readJson = async <T extends z.ZodType>(c: Context, schema: T): Promise<z.output<T>> =>
  parseOrThrow(schema, await c.req.json().catch(() => null));
