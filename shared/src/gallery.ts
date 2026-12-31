import { z } from 'zod';

export const MAX_GALLERY_PAIRS = 60;
export const MAX_GALLERY_ALT_LENGTH = 200;
export const MAX_GALLERY_IMAGE_EDGE = 4000;

/** Two sizes of each picture: phones load the small one. Both limits are inclusive. */
export const GALLERY_VARIANTS = {
  small: { width: 600, maxBytes: 300 * 1024 },
  large: { width: 1200, maxBytes: 1024 * 1024 },
} as const;
export type GalleryVariant = keyof typeof GALLERY_VARIANTS;

const edge = z.number().int().min(1).max(MAX_GALLERY_IMAGE_EDGE);
const source = z.object({ src: z.string().regex(/^\/api\/media\/public\/[\w%.-]+$/), width: edge, height: edge });
const image = z.object({ small: source, large: source });
export type GalleryImage = z.infer<typeof image>;

export const galleryItemSchema = z.object({
  id: z.string().min(1),
  originalAlt: z.string(),
  drawingAlt: z.string(),
  original: image,
  drawing: image,
});
export type GalleryItem = z.infer<typeof galleryItemSchema>;

/** In display order. The first pair is the one at the top of the home page. */
export const galleryResponseSchema = z.object({ items: z.array(galleryItemSchema) });

const alt = z.string().trim().min(1).max(MAX_GALLERY_ALT_LENGTH);
const dimensions = z.strictObject({ smallWidth: edge, width: edge, height: edge });
export const newGalleryPairSchema = z.strictObject({
  originalAlt: alt,
  drawingAlt: alt,
  original: dimensions,
  drawing: dimensions,
});
export type NewGalleryPair = z.infer<typeof newGalleryPairSchema>;

/** The multipart field of each file, next to `details` with the JSON of a `NewGalleryPair`. */
export const GALLERY_FILE_FIELDS = ['originalSmall', 'originalLarge', 'drawingSmall', 'drawingLarge'] as const;
export type GalleryFileField = (typeof GALLERY_FILE_FIELDS)[number];

/** `neighborId` is the pair the admin sees next to this one, so a move from an outdated list is refused. */
export const moveGalleryItemSchema = z.strictObject({
  direction: z.enum(['up', 'down']),
  neighborId: z.string().min(1).max(100),
});
export type MoveGalleryItem = z.infer<typeof moveGalleryItemSchema>;
