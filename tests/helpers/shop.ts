import { app } from '../../backend/src/app';
import { nowSeconds } from '../../backend/src/lib/time';
import { orderResponseSchema, type OrderRequestInput } from '../../shared/src';
import { issueSession } from '../../backend/src/lib/admin-session';
import { createTestDb } from './d1';
import { photoKeys } from './orders';
import { createTestR2 } from './r2';

/** 10,000 iterations, the least that is accepted, so tests stay fast. */
export const ADMIN = {
  email: 'studio@example.test',
  password: 'test-only-password',
  hash: 'pbkdf2-sha256:10000:Zmb1YTC5kyafaOdm2gISTg==:OLXEi2+iK+Lh0yWKu/i87VV7pxnfNojLwpHR2Y6WQKw=',
};

type Row = Record<string, unknown>;

/** The whole Worker over in-memory D1 and R2, with the local mock adapters. */
export function createShop(changes: Partial<Env> = {}) {
  const db = createTestDb();
  const r2 = createTestR2();
  const env = {
    DB: db,
    STORAGE: r2.bucket,
    ENVIRONMENT: 'local',
    PAYMENT_ADAPTER: 'mock',
    EMAIL_ADAPTER: 'console',
    MOCK_EMAIL_FAIL: '',
    MEDIA_SIGNING_SECRET: 'media-secret',
    WEBHOOK_SECRET: 'webhook-secret',
    PUBLIC_BASE_URL: 'https://shop.example.test',
    ADMIN_EMAIL: ADMIN.email,
    ADMIN_PASSWORD_HASH: ADMIN.hash,
    SESSION_SECRET: 'test-session-secret-that-is-long-enough',
    ...changes,
  } as Env;

  const background: Promise<unknown>[] = [];
  const context = {
    waitUntil: (promise: Promise<unknown>) => void background.push(promise),
    passThroughOnException: () => {},
  } as unknown as ExecutionContext;
  const request = async (path: string, init: RequestInit = {}): Promise<Response> => app.request(path, init, env, context);
  /** A request with a valid admin session. An object body is sent as JSON. */
  const admin = async (path: string, method = 'GET', body?: object) => {
    const { value } = await issueSession(env, nowSeconds());
    const isForm = body instanceof FormData;
    return request(`/api/admin${path}`, {
      method,
      headers: { Cookie: `shira_admin=${value}`, ...(body && !isForm && { 'Content-Type': 'application/json' }) },
      ...(body && { body: isForm ? body : JSON.stringify(body) }),
    });
  };
  const settle = async () => {
    while (background.length > 0) await background.shift();
  };

  const upload = async (name: string, { age = 0, heic = false } = {}) => {
    const keys = photoKeys(name);
    const files = [
      [keys.raw, 'order_raw', heic ? 'image/heic' : 'image/jpeg'],
      [keys.thumb, 'order_thumb', 'image/jpeg'],
    ] as const;
    for (const [key, purpose, type] of files) {
      await r2.bucket.put(key, new Blob([name]), { httpMetadata: { contentType: type } });
      await db
        .prepare('INSERT INTO pending_uploads (object_key, content_type, size_bytes, purpose, created_at) VALUES (?, ?, 1, ?, ?)')
        .bind(key, type, purpose, nowSeconds() - age)
        .run();
    }
  };

  const postOrder = (body: OrderRequestInput | object) =>
    request('/api/orders', { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } });
  const placeOrder = async (body: OrderRequestInput) => {
    const response = await postOrder(body);
    if (!response.ok) throw new Error(`Order failed: ${await response.text()}`);
    return orderResponseSchema.parse(await response.json());
  };

  const all = async (sql: string, ...params: unknown[]) => (await db.prepare(sql).bind(...params).all<Row>()).results;
  const order = async (id: string) => (await all('SELECT * FROM orders WHERE id = ?', id))[0]!;
  const emails = (id: string) => all('SELECT * FROM order_emails WHERE order_id = ? ORDER BY recipient DESC', id);
  /** `photo name -> order id` for every upload. */
  const claims = async () =>
    Object.fromEntries((await all('SELECT object_key, claimed_by_order_id FROM pending_uploads')).map((row) => [row.object_key, row.claimed_by_order_id]));
  const previews = () =>
    [...r2.objects].filter(([key]) => key.startsWith('private-orders/_dev-emails/')).map(([, object]) => new TextDecoder().decode(object.bytes));

  return { db, r2, env, context, request, admin, settle, upload, postOrder, placeOrder, all, order, emails, claims, previews };
}

export const errorOf = async (response: Response) =>
  ((await response.json()) as { error: { code: string; fieldErrors?: Record<string, string> } }).error;
