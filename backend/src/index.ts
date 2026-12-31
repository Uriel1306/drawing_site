import { Hono } from 'hono';
import { registerErrorHandlers } from './errors';
import { config } from './routes/config';
import { health } from './routes/health';
import { media } from './routes/media';
import { uploads } from './routes/uploads';

const app = new Hono<{ Bindings: Env }>().basePath('/api');

app.route('/health', health);
app.route('/media', media);
app.route('/config', config);
app.route('/uploads', uploads);
registerErrorHandlers(app);

export default app;
