import { Hono } from 'hono';
import { requireAdmin } from '../../middleware/require-admin';
import { auth } from './auth';
import { config } from './config';
import { gallery } from './gallery';
import { cleanup } from './maintenance';
import { orders, summary } from './orders';

export const admin = new Hono<{ Bindings: Env }>();

admin.use('*', async (c, next) => {
  c.header('Cache-Control', 'no-store');
  c.header('X-Robots-Tag', 'noindex');
  await next();
});
admin.route('/', auth);
// Everything below needs a session. New admin routes go after this line.
admin.use('*', requireAdmin);
admin.route('/summary', summary);
admin.route('/orders', orders);
admin.route('/config', config);
admin.route('/gallery', gallery);
admin.route('/cleanup-orphans', cleanup);
