import { configUpdateSchema } from '@shira/shared';
import { Hono } from 'hono';
import { readSiteConfig } from '../../db/site-config';
import { nowSeconds } from '../../lib/time';
import { readJson } from '../../lib/validate';
import { updateConfig } from '../../services/update-config';

export const config = new Hono<{ Bindings: Env }>()
  .get('/', async (c) => c.json(await readSiteConfig(c.env.DB)))
  .put('/', async (c) => c.json(await updateConfig(c.env.DB, await readJson(c, configUpdateSchema), nowSeconds())));
