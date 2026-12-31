import { MAX_ITEM_NOTES_LENGTH, previewPathSchema } from '@shira/shared';
import { z } from 'zod';

/** Raise this whenever the stored shape changes; carts of other versions are not read. */
export const CART_SCHEMA_VERSION = 1;

const objectKey = z.string().startsWith('private-orders/');

export const cartItemSchema = z.object({
  /** `raw` identifies the item. `display` equals `raw` unless the photo was HEIC. */
  objectKeys: z.object({ raw: objectKey, display: objectKey, thumb: objectKey }),
  previewPath: previewPathSchema.nullable(),
  uploadedAt: z.number().int().positive(),
  sizeId: z.string().min(1),
  frame: z.string().min(1),
  selectedFiguresCount: z.number().int().min(1),
  notes: z.string().trim().max(MAX_ITEM_NOTES_LENGTH),
});

/** One portrait. Prices are never stored: they are computed from the current config. */
export type CartItem = z.infer<typeof cartItemSchema>;

export const cartSchema = z.object({
  schemaVersion: z.literal(CART_SCHEMA_VERSION),
  items: z.array(cartItemSchema),
});
