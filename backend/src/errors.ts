import type { ApiError, ErrorCode } from '@shira/shared';
import type { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { ContentfulStatusCode } from 'hono/utils/http-status';

export class HttpError extends Error {
  constructor(
    readonly status: ContentfulStatusCode,
    readonly code: ErrorCode,
    message: string,
    readonly fieldErrors?: Record<string, string>,
  ) {
    super(message);
  }
}

function envelope(code: ErrorCode, message: string, fieldErrors?: Record<string, string>): ApiError {
  return { error: { code, message, ...(fieldErrors && { fieldErrors }) } };
}

export function registerErrorHandlers(app: Hono<{ Bindings: Env }>): void {
  app.notFound((c) => c.json(envelope('NOT_FOUND', 'Not found'), 404));

  app.onError((error, c) => {
    if (error instanceof HttpError) {
      return c.json(envelope(error.code, error.message, error.fieldErrors), error.status);
    }
    if (error instanceof HTTPException) {
      const code = error.status === 404 ? 'NOT_FOUND' : error.status < 500 ? 'VALIDATION_FAILED' : 'INTERNAL';
      return c.json(envelope(code, error.message || 'Request failed'), error.status);
    }
    console.error(error);
    return c.json(envelope('INTERNAL', 'Something went wrong'), 500);
  });
}
