import {
  GALLERY_FILE_FIELDS,
  MAX_GALLERY_PAIRS,
  type GalleryFileField,
  type GalleryItem,
  type MoveGalleryItem,
  type NewGalleryPair,
} from '@shira/shared';
import { HttpError } from '../errors';

interface GalleryRow {
  id: string;
  original_alt: string;
  drawing_alt: string;
  original_small_key: string;
  original_large_key: string;
  drawing_small_key: string;
  drawing_large_key: string;
  original_small_width: number;
  original_width: number;
  original_height: number;
  drawing_small_width: number;
  drawing_width: number;
  drawing_height: number;
}

/** The order everywhere. Creation time and id settle equal positions, so every reader sees the same order. */
const ORDER = 'sort_order, created_at, id';

const source = (key: string, width: number, height: number) => ({
  src: `/api/media/public/${encodeURIComponent(key)}`,
  width,
  height,
});

function image(row: GalleryRow, kind: 'original' | 'drawing') {
  const [width, height, smallWidth] = [row[`${kind}_width`], row[`${kind}_height`], row[`${kind}_small_width`]];
  return {
    small: source(row[`${kind}_small_key`], smallWidth, Math.max(1, Math.round((smallWidth * height) / width))),
    large: source(row[`${kind}_large_key`], width, height),
  };
}

const toItem = (row: GalleryRow): GalleryItem => ({
  id: row.id,
  originalAlt: row.original_alt,
  drawingAlt: row.drawing_alt,
  original: image(row, 'original'),
  drawing: image(row, 'drawing'),
});

export async function listGallery(db: D1Database): Promise<GalleryItem[]> {
  const { results } = await db.prepare(`SELECT * FROM gallery_items ORDER BY ${ORDER} LIMIT ?`).bind(MAX_GALLERY_PAIRS).all<GalleryRow>();
  return results.map(toItem);
}

async function deleteFiles(storage: R2Bucket, keys: string[]): Promise<void> {
  try {
    await storage.delete(keys);
  } catch (error) {
    // Nothing links to them any more; they only take up space.
    console.error('Gallery files left in R2:', keys, error);
  }
}

export interface GalleryFile {
  body: Blob;
  contentType: 'image/webp' | 'image/jpeg';
}

/** Files first, row last, so a visitor never sees a pair without its pictures. Adds it at the end. */
export async function addGalleryPair(
  { db, storage, now }: { db: D1Database; storage: R2Bucket; now: number },
  pair: NewGalleryPair,
  files: Record<GalleryFileField, GalleryFile>,
): Promise<GalleryItem> {
  const keys = Object.fromEntries(
    GALLERY_FILE_FIELDS.map((field) => [
      field,
      `public-gallery/${crypto.randomUUID()}.${files[field].contentType === 'image/webp' ? 'webp' : 'jpg'}`,
    ]),
  ) as Record<GalleryFileField, string>;

  try {
    // Waits for all of them, so none can still arrive after the cleanup below.
    const stored = await Promise.allSettled(
      GALLERY_FILE_FIELDS.map((field) =>
        storage.put(keys[field], files[field].body, { httpMetadata: { contentType: files[field].contentType } }),
      ),
    );
    const failed = stored.find((result) => result.status === 'rejected');
    if (failed) throw failed.reason;

    const { original, drawing } = pair;
    const { results } = await db
      .prepare(
        `INSERT INTO gallery_items (id, original_alt, drawing_alt, original_small_key, original_large_key, drawing_small_key,
           drawing_large_key, original_small_width, original_width, original_height, drawing_small_width, drawing_width,
           drawing_height, sort_order, created_at)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, coalesce(MAX(sort_order), 0) + 1, ? FROM gallery_items
         HAVING COUNT(*) < ? RETURNING *`,
      )
      .bind(
        crypto.randomUUID(),
        pair.originalAlt,
        pair.drawingAlt,
        keys.originalSmall,
        keys.originalLarge,
        keys.drawingSmall,
        keys.drawingLarge,
        original.smallWidth,
        original.width,
        original.height,
        drawing.smallWidth,
        drawing.width,
        drawing.height,
        now,
        MAX_GALLERY_PAIRS,
      )
      .all<GalleryRow>();
    if (!results[0]) throw new HttpError(409, 'CONFLICT', `The gallery holds at most ${MAX_GALLERY_PAIRS} pairs`);
    return toItem(results[0]);
  } catch (error) {
    await deleteFiles(storage, Object.values(keys));
    throw error;
  }
}

/** Swaps two neighbours in one transaction. Does nothing unless they still stand as the admin saw them. */
export async function moveGalleryItem(db: D1Database, id: string, { direction, neighborId }: MoveGalleryItem): Promise<void> {
  const [upper, lower] = direction === 'up' ? [neighborId, id] : [id, neighborId];
  const [, swapped] = await db.batch([
    // Positions 1, 2, 3…, so neighbours differ by exactly one even if some were equal.
    db.prepare(
      `UPDATE gallery_items SET sort_order = ranked.position
       FROM (SELECT id, ROW_NUMBER() OVER (ORDER BY ${ORDER}) AS position FROM gallery_items) AS ranked
       WHERE ranked.id = gallery_items.id`,
    ),
    db
      .prepare(
        `UPDATE gallery_items SET sort_order = other.sort_order
         FROM gallery_items AS other, gallery_items AS upper_item, gallery_items AS lower_item
         WHERE upper_item.id = ? AND lower_item.id = ? AND lower_item.sort_order = upper_item.sort_order + 1
           AND ((gallery_items.id = upper_item.id AND other.id = lower_item.id)
             OR (gallery_items.id = lower_item.id AND other.id = upper_item.id))`,
      )
      .bind(upper, lower),
  ]);
  if (!swapped?.meta.changes) throw new HttpError(409, 'CONFLICT', 'The order has changed');
}

/** Row first: from then on nothing shows the pictures, whatever happens to the files. */
export async function deleteGalleryItem(db: D1Database, storage: R2Bucket, id: string): Promise<void> {
  const row = await db.prepare('DELETE FROM gallery_items WHERE id = ? RETURNING *').bind(id).first<GalleryRow>();
  if (!row) throw new HttpError(404, 'NOT_FOUND', 'Not found');
  await deleteFiles(storage, [row.original_small_key, row.original_large_key, row.drawing_small_key, row.drawing_large_key]);
}
