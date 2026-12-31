import { z } from 'zod';

export const UPLOAD_PURPOSES = ['order_raw', 'order_display', 'order_thumb'] as const;
export const UPLOAD_CONTENT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'] as const;

export type UploadPurpose = (typeof UPLOAD_PURPOSES)[number];
export type UploadContentType = (typeof UPLOAD_CONTENT_TYPES)[number];

/** Lowercase file extensions per type, for files whose MIME type is missing (common for HEIC on Windows). */
export const UPLOAD_EXTENSIONS: Record<UploadContentType, readonly string[]> = {
  'image/jpeg': ['jpg', 'jpeg'],
  'image/png': ['png'],
  'image/webp': ['webp'],
  'image/heic': ['heic'],
  'image/heif': ['heif'],
};

/** Both limits are inclusive and match the CHECK constraints on pending_uploads. */
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
export const THUMB_MAX_BYTES = 100 * 1024 - 1;

/** An upload not claimed by an order within this window can no longer be ordered (SPEC §4). */
export const UPLOAD_GRACE_SECONDS = 48 * 60 * 60;

const BROWSER_DISPLAYABLE = ['image/jpeg', 'image/png', 'image/webp'] as const;

export const UPLOAD_RULES: Record<UploadPurpose, { types: readonly UploadContentType[]; maxBytes: number }> = {
  order_raw: { types: UPLOAD_CONTENT_TYPES, maxBytes: MAX_UPLOAD_BYTES },
  order_display: { types: BROWSER_DISPLAYABLE, maxBytes: MAX_UPLOAD_BYTES },
  order_thumb: { types: BROWSER_DISPLAYABLE, maxBytes: THUMB_MAX_BYTES },
};

export const uploadPurposeSchema = z.enum(UPLOAD_PURPOSES);

/** A private media path is only usable with its signature. */
export const previewPathSchema = z.string().regex(/^\/api\/media\/private\/[\w%.-]+\?exp=\d+&sig=[0-9a-f]{64}$/);

export const uploadResponseSchema = z.object({
  objectKey: z.string().startsWith('private-orders/'),
  purpose: uploadPurposeSchema,
  sizeBytes: z.number().int().positive(),
  contentType: z.enum(UPLOAD_CONTENT_TYPES),
  /** Server time in unix seconds; the grace window counts from here. */
  uploadedAt: z.number().int().positive(),
  /** Signed link to a thumbnail, valid for the grace window. Null for other purposes. */
  previewPath: previewPathSchema.nullable(),
});

export type UploadResponse = z.infer<typeof uploadResponseSchema>;
