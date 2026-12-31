import { Hono } from 'hono';
import { registerErrorHandlers } from './errors';
import { config } from './routes/config';
import { health } from './routes/health';

const app = new Hono<{ Bindings: Env }>().basePath('/api');

app.route('/health', health);
app.route('/config', config);
registerErrorHandlers(app);

export default app;
