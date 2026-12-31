import type { CleanupResponse } from '@shira/shared';
import { Hono } from 'hono';
import { nowSeconds } from '../../lib/time';
import { cleanupOrphans } from '../../services/cleanup';

/** The cleanup the hourly job runs, on demand. */
export const cleanup = new Hono<{ Bindings: Env }>().post('/', async (c) =>
  c.json((await cleanupOrphans({ db: c.env.DB, storage: c.env.STORAGE, now: nowSeconds() })) satisfies CleanupResponse),
);
