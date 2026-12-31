import { Hono } from 'hono';
import { readSiteConfig } from '../db/site-config';

export const config = new Hono<{ Bindings: Env }>().get('/', async (c) => {
  c.header('Cache-Control', 'no-store');
  return c.json(await readSiteConfig(c.env.DB));
});
