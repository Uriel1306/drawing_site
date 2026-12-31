import type { MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';
import { HttpError } from '../errors';
import { SESSION_COOKIE, verifySession } from '../lib/admin-session';
import { nowSeconds } from '../lib/time';

/** Guards everything registered after it, including paths that do not exist. */
export const requireAdmin: MiddlewareHandler<{ Bindings: Env }> = async (c, next) => {
  if ((await verifySession(c.env, getCookie(c, SESSION_COOKIE), nowSeconds())) === null) {
    throw new HttpError(401, 'UNAUTHORIZED', 'Log in first');
  }
  await next();
};
