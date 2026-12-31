import { Hono } from 'hono';
import { registerErrorHandlers } from './errors';
import { admin } from './routes/admin';
import { config } from './routes/config';
import { gallery } from './routes/gallery';
import { health } from './routes/health';
import { media } from './routes/media';
import { createMockPayment } from './routes/mock-payment';
import { orders } from './routes/orders';
import { payments } from './routes/payments';
import { uploads } from './routes/uploads';

export const app = new Hono<{ Bindings: Env }>().basePath('/api');

app.route('/health', health);
app.route('/media', media);
app.route('/config', config);
app.route('/gallery', gallery);
app.route('/uploads', uploads);
app.route('/orders', orders);
app.route('/payments', payments);
app.route('/admin', admin);
app.route('/mock-payment', createMockPayment((request, env, context) => app.fetch(request, env, context)));
registerErrorHandlers(app);
