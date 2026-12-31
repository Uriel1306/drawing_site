import { MAX_UPLOAD_BYTES, UPLOAD_RULES, uploadPurposeSchema } from '@shira/shared';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { HttpError } from '../errors';
import { resolveClientIp } from '../lib/client-ip';
import { sniffContentType } from '../lib/magic-bytes';
import { checkRateLimit } from '../lib/rate-limit';
import { nowSeconds } from '../lib/time';
import { storeUpload } from '../services/uploads';

// A HEIC photo takes three uploads, and a household shares one address.
const UPLOADS_PER_WINDOW = 60;
const WINDOW_SECONDS = 15 * 60;
// Room for the multipart boundaries and the purpose field.
const MAX_REQUEST_BYTES = MAX_UPLOAD_BYTES + 64 * 1024;

const tooLarge = () => new HttpError(413, 'FILE_TOO_LARGE', 'File is too large');
const invalid = (field: string, message: string) =>
  new HttpError(400, 'VALIDATION_FAILED', 'Invalid upload', { [field]: message });

export const uploads = new Hono<{ Bindings: Env }>().post(
  '/',
  async (c, next) => {
    const key = `upload:${resolveClientIp(c.req.raw.headers, c.env.ENVIRONMENT)}`;
    const limit = await checkRateLimit(c.env.DB, key, UPLOADS_PER_WINDOW, WINDOW_SECONDS);
    if (!limit.allowed) {
      c.header('Retry-After', String(limit.retryAfterSeconds));
      throw new HttpError(429, 'RATE_LIMITED', 'Too many uploads, try again later');
    }
    await next();
  },
  bodyLimit({
    maxSize: MAX_REQUEST_BYTES,
    onError: () => {
      throw tooLarge();
    },
  }),
  async (c) => {
    const form = await c.req.formData().catch(() => {
      throw invalid('body', 'Expected multipart/form-data');
    });

    const purpose = uploadPurposeSchema.safeParse(form.get('purpose'));
    if (!purpose.success) throw invalid('purpose', 'Unknown purpose');
    const file: unknown = form.get('file');
    if (!(file instanceof Blob) || file.size === 0) throw invalid('file', 'A non-empty file is required');

    const rules = UPLOAD_RULES[purpose.data];
    if (file.size > rules.maxBytes) throw tooLarge();

    const contentType = sniffContentType(new Uint8Array(await file.slice(0, 32).arrayBuffer()));
    if (!contentType || !rules.types.includes(contentType)) {
      throw new HttpError(415, 'UNSUPPORTED_FORMAT', 'Unsupported file format');
    }

    const stored = await storeUpload(
      { db: c.env.DB, storage: c.env.STORAGE, signingSecret: c.env.MEDIA_SIGNING_SECRET },
      { body: file, contentType, sizeBytes: file.size, purpose: purpose.data, now: nowSeconds() },
    );
    return c.json(stored, 201);
  },
);
