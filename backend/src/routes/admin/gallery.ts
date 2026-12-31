import { GALLERY_FILE_FIELDS, GALLERY_VARIANTS, moveGalleryItemSchema, newGalleryPairSchema, type GalleryFileField } from '@shira/shared';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { HttpError } from '../../errors';
import { sniffContentType } from '../../lib/magic-bytes';
import { nowSeconds } from '../../lib/time';
import { parseOrThrow, readJson } from '../../lib/validate';
import { addGalleryPair, deleteGalleryItem, listGallery, moveGalleryItem, type GalleryFile } from '../../services/gallery';

const MAX_REQUEST_BYTES = 4 * 1024 * 1024;
const tooLarge = () => new HttpError(413, 'FILE_TOO_LARGE', 'File is too large');
const invalid = (field: string, message: string) => new HttpError(400, 'VALIDATION_FAILED', 'Invalid pair', { [field]: message });

function parseDetails(value: unknown): unknown {
  try {
    return typeof value === 'string' ? JSON.parse(value) : null;
  } catch {
    return null;
  }
}

/** Goes by the file's own bytes; its name and claimed type are ignored. */
async function readFile(form: FormData, field: GalleryFileField): Promise<GalleryFile> {
  const file: unknown = form.get(field);
  if (!(file instanceof Blob) || file.size === 0) throw invalid(field, 'A non-empty file is required');
  if (file.size > GALLERY_VARIANTS[field.endsWith('Small') ? 'small' : 'large'].maxBytes) throw tooLarge();
  const contentType = sniffContentType(new Uint8Array(await file.slice(0, 32).arrayBuffer()));
  if (contentType !== 'image/webp' && contentType !== 'image/jpeg') {
    throw new HttpError(415, 'UNSUPPORTED_FORMAT', 'Unsupported file format');
  }
  return { body: file, contentType };
}

export const gallery = new Hono<{ Bindings: Env }>()
  .post(
    '/',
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
      const pair = parseOrThrow(newGalleryPairSchema, parseDetails(form.get('details')), 'Invalid pair');
      const files = {} as Record<GalleryFileField, GalleryFile>;
      for (const field of GALLERY_FILE_FIELDS) files[field] = await readFile(form, field);
      const item = await addGalleryPair({ db: c.env.DB, storage: c.env.STORAGE, now: nowSeconds() }, pair, files);
      return c.json({ item }, 201);
    },
  )
  .post('/:id/move', async (c) => {
    await moveGalleryItem(c.env.DB, c.req.param('id'), await readJson(c, moveGalleryItemSchema));
    return c.json({ items: await listGallery(c.env.DB) });
  })
  .delete('/:id', async (c) => {
    await deleteGalleryItem(c.env.DB, c.env.STORAGE, c.req.param('id'));
    return c.json({ items: await listGallery(c.env.DB) });
  });
