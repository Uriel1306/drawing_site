import { afterEach, describe, expect, it, vi } from 'vitest';
import { app } from '../backend/src/app';
import { issueSession, verifySession } from '../backend/src/lib/admin-session';
import { timingSafeEqual } from '../backend/src/lib/hmac';
import { verifyPassword } from '../backend/src/lib/password';
import { nowSeconds } from '../backend/src/lib/time';
import example from '../backend/.dev.vars.example?raw';
import { ADMIN, createShop, errorOf } from './helpers/shop';

const DAY = 24 * 60 * 60;
const OPEN = ['POST /api/admin/login', 'POST /api/admin/logout', 'GET /api/admin/session'];

const login = (shop: ReturnType<typeof createShop>, body: object, url = '/api/admin/login') =>
  shop.request(url, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } });
const credentials = { email: ADMIN.email, password: ADMIN.password };

const exampleValue = (name: string) => new RegExp(`^${name}=(.*)$`, 'm').exec(example)![1]!.trim();

afterEach(() => vi.restoreAllMocks());

describe('401 without a session', () => {
  const routes = [...new Set(app.routes.filter(({ method }) => method !== 'ALL').map(({ method, path }) => `${method} ${path}`))].filter(
    (route) => route.includes(' /api/admin') && !OPEN.includes(route),
  );

  it('covers every admin route that exists', () => {
    expect(routes.length).toBeGreaterThanOrEqual(12);
  });

  it.each([...routes, 'GET /api/admin', 'GET /api/admin/nothing-here', 'DELETE /api/admin/login'])('%s', async (route) => {
    const shop = createShop();
    const [method, path] = route.split(' ') as [string, string];
    for (const cookie of ['', 'shira_admin=9999999999.' + 'a'.repeat(64)]) {
      const response = await shop.request(path.replace(/:\w+/g, 'x'), { method, headers: { Cookie: cookie } });
      expect(response.status).toBe(401);
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      expect((await errorOf(response)).code).toBe('UNAUTHORIZED');
    }
    expect(shop.db.queries).toEqual([]);
  });

  it('gives unknown paths 404 once logged in', async () => {
    expect((await createShop().admin('/nothing-here')).status).toBe(404);
  });

  it('a session does not open private media', async () => {
    const shop = createShop();
    const { value } = await issueSession(shop.env, nowSeconds());
    const response = await shop.request('/api/media/private/private-orders%2Fa.jpg', { headers: { Cookie: `shira_admin=${value}` } });
    expect(response.status).toBe(401);
  });
});

describe('login', () => {
  it('sets a strict cookie that opens the admin, and logout removes it', async () => {
    const shop = createShop();
    const response = await login(shop, { ...credentials, email: ` ${ADMIN.email.toUpperCase()} ` });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ authenticated: true });
    const cookie = response.headers.get('Set-Cookie')!;
    for (const part of ['HttpOnly', 'SameSite=Strict', 'Path=/api/admin', 'Max-Age=86400']) expect(cookie).toContain(part);

    const headers = { Cookie: cookie.split(';')[0]! };
    expect(await (await shop.request('/api/admin/session', { headers })).json()).toMatchObject({ authenticated: true });

    const out = await shop.request('/api/admin/logout', { method: 'POST', headers });
    expect(out.headers.get('Set-Cookie')).toMatch(/^shira_admin=;.*Max-Age=0/);
  });

  it('reports no session with 200', async () => {
    const response = await createShop().request('/api/admin/session');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ authenticated: false });
  });

  it('answers a wrong email and a wrong password identically, after the same work', async () => {
    const derive = vi.spyOn(crypto.subtle, 'deriveBits');
    const answers = [];
    for (const change of [{ email: 'other@example.test' }, { password: 'wrong' }]) {
      const response = await login(createShop(), { ...credentials, ...change });
      answers.push([response.status, await response.text(), response.headers.get('Set-Cookie')]);
    }
    expect(answers[0]).toEqual(answers[1]);
    expect(answers[0]![0]).toBe(401);
    expect(derive).toHaveBeenCalledTimes(2);
  });

  it('refuses long passwords and too many attempts before hashing', async () => {
    const derive = vi.spyOn(crypto.subtle, 'deriveBits');
    const shop = createShop();
    expect((await login(shop, { ...credentials, password: 'x'.repeat(257) })).status).toBe(400);
    expect((await login(shop, { ...credentials, password: 'x'.repeat(5000) })).status).toBe(413);
    expect(derive).not.toHaveBeenCalled();

    const statuses = [];
    for (let attempt = 0; attempt < 11; attempt += 1) statuses.push((await login(shop, { ...credentials, password: 'wrong' })).status);
    expect(statuses.at(-1)).toBe(429);
    expect(derive.mock.calls.length).toBeLessThanOrEqual(10);
    // The right password does not help either until the window ends.
    expect((await login(shop, credentials)).status).toBe(429);
  });

  it.each([
    ['local', 'http://localhost', false],
    ['local', 'https://localhost', true],
    ['production', 'http://shop.example.test', true],
    ['production', 'https://shop.example.test', true],
    ['', 'http://shop.example.test', true],
  ])('Secure with ENVIRONMENT=%j over %s: %s', async (ENVIRONMENT, origin, secure) => {
    const response = await login(createShop({ ENVIRONMENT } as Partial<Env>), credentials, `${origin}/api/admin/login`);
    expect(response.status).toBe(200);
    expect(/;\s*Secure/.test(response.headers.get('Set-Cookie')!)).toBe(secure);
  });
});

describe('sessions', () => {
  const now = 1_800_000_000;

  it('last 24 hours and cannot be extended or forged', async () => {
    const { env } = createShop();
    const { value, expiresAt } = await issueSession(env, now);
    expect(expiresAt).toBe(now + DAY);
    expect(await verifySession(env, value, now + DAY - 1)).toBe(expiresAt);
    expect(await verifySession(env, value, now + DAY)).toBeNull();
    // Signed, but too far ahead.
    expect(await verifySession(env, value, now - 1)).toBeNull();
    const [, signature] = value.split('.');
    for (const forged of [`${expiresAt + 1}.${signature}`, `${expiresAt}.${'0'.repeat(64)}`, `${expiresAt}`, '', undefined]) {
      expect(await verifySession(env, forged, now)).toBeNull();
    }
  });

  it.each(['SESSION_SECRET', 'ADMIN_PASSWORD_HASH', 'ADMIN_EMAIL'])('end when %s changes', async (name) => {
    const { env } = createShop();
    const { value } = await issueSession(env, now);
    const changed = name === 'ADMIN_PASSWORD_HASH' ? ADMIN.hash.replace(':10000:', ':10001:') : `changed-${'x'.repeat(40)}`;
    expect(await verifySession({ ...env, [name]: changed } as Env, value, now)).toBeNull();
  });
});

describe('settings published in the repository', () => {
  const published = {
    ADMIN_EMAIL: exampleValue('ADMIN_EMAIL'),
    ADMIN_PASSWORD_HASH: exampleValue('ADMIN_PASSWORD_HASH'),
    SESSION_SECRET: exampleValue('SESSION_SECRET'),
  };
  const attempt = { email: published.ADMIN_EMAIL, password: 'local-dev-only-password' };

  it('work locally', async () => {
    expect((await login(createShop(published as Partial<Env>), attempt)).status).toBe(200);
  });

  it.each([
    ['the example secret', { SESSION_SECRET: published.SESSION_SECRET }],
    ['the example hash', { ADMIN_PASSWORD_HASH: published.ADMIN_PASSWORD_HASH }],
    ['a short secret', { SESSION_SECRET: 'short' }],
    ['no secret', { SESSION_SECRET: '' }],
    ['no hash', { ADMIN_PASSWORD_HASH: '' }],
    ['no email', { ADMIN_EMAIL: '' }],
  ])('are refused in production: %s', async (_name, change) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const shop = createShop({ ENVIRONMENT: 'production', ...change } as Partial<Env>);
    const response = await login(shop, { email: ADMIN.email, password: ADMIN.password });
    expect(response.status).toBe(503);
    expect(response.headers.get('Set-Cookie')).toBeNull();
    expect(await verifySession(shop.env, `9999999999.${'a'.repeat(64)}`, nowSeconds())).toBeNull();
  });
});

describe('password hashes', () => {
  it('accept only the right password and a sane format', async () => {
    expect(await verifyPassword(ADMIN.password, ADMIN.hash)).toBe(true);
    expect(await verifyPassword(`${ADMIN.password} `, ADMIN.hash)).toBe(false);
    for (const bad of ['', 'x', ADMIN.hash.replace(':10000:', ':9999:'), ADMIN.hash.replace(':10000:', ':100001:')]) {
      expect(await verifyPassword(ADMIN.password, bad)).toBe(false);
    }
  });

  it('compares bytes', async () => {
    const bytes = (...values: number[]) => new Uint8Array(values);
    expect(await timingSafeEqual(bytes(1, 2), bytes(1, 2))).toBe(true);
    expect(await timingSafeEqual(bytes(1, 2), bytes(1, 3))).toBe(false);
    expect(await timingSafeEqual(bytes(1, 2), bytes(1))).toBe(false);
  });
});
