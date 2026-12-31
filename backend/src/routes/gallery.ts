import { Hono } from 'hono';
import { listGallery } from '../services/gallery';

/** Not cached, so a change in the admin shows on the next visit. The pictures themselves are. */
export const gallery = new Hono<{ Bindings: Env }>().get('/', async (c) => {
  c.header('Cache-Control', 'no-store');
  return c.json({ items: await listGallery(c.env.DB) });
});
