import { loginSchema, type AdminSession } from '@shira/shared';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { HttpError } from '../../errors';
import { adminSettings, issueSession, SESSION_COOKIE, SESSION_SECONDS, verifySession } from '../../lib/admin-session';
import { enforceRateLimit } from '../../lib/enforce-rate-limit';
import { timingSafeEqual } from '../../lib/hmac';
import { verifyPassword } from '../../lib/password';
import { nowSeconds } from '../../lib/time';
import { readJson } from '../../lib/validate';

const ATTEMPTS_PER_WINDOW = 10;
const WINDOW_SECONDS = 15 * 60;
const MAX_REQUEST_BYTES = 4 * 1024;

const emailBytes = (email: string) => new TextEncoder().encode(email.trim().toLowerCase());

/** Without `Secure` only on plain http in local development, so a phone on the home network can log in. */
const cookieOptions = (c: Context<{ Bindings: Env }>) => ({
  path: '/api/admin',
  httpOnly: true,
  sameSite: 'Strict' as const,
  secure: c.env.ENVIRONMENT !== 'local' || new URL(c.req.url).protocol === 'https:',
});

/** The only admin routes that work without a session. */
export const auth = new Hono<{ Bindings: Env }>()
  .post(
    '/login',
    bodyLimit({
      maxSize: MAX_REQUEST_BYTES,
      onError: () => {
        throw new HttpError(413, 'VALIDATION_FAILED', 'Request is too large');
      },
    }),
    async (c) => {
      // Everything cheap comes first: hashing the password is the expensive part.
      await enforceRateLimit(c, 'admin-login', ATTEMPTS_PER_WINDOW, WINDOW_SECONDS);
      const { email, password } = await readJson(c, loginSchema);
      const settings = adminSettings(c.env);
      if (!settings) {
        console.error('Admin login is off: ADMIN_EMAIL, ADMIN_PASSWORD_HASH or SESSION_SECRET is missing, weak or the public example');
        throw new HttpError(503, 'INTERNAL', 'Login is not available');
      }

      // Both always run, so the time taken does not tell which one was wrong.
      const passwordMatches = await verifyPassword(password, settings.passwordHash);
      const emailMatches = await timingSafeEqual(emailBytes(email), emailBytes(settings.email));
      if (!passwordMatches || !emailMatches) throw new HttpError(401, 'UNAUTHORIZED', 'Wrong email or password');

      const { value, expiresAt } = await issueSession(c.env, nowSeconds());
      setCookie(c, SESSION_COOKIE, value, { ...cookieOptions(c), maxAge: SESSION_SECONDS });
      return c.json({ authenticated: true, expiresAt } satisfies AdminSession);
    },
  )
  .post('/logout', (c) => {
    deleteCookie(c, SESSION_COOKIE, cookieOptions(c));
    return c.json({ authenticated: false } satisfies AdminSession);
  })
  .get('/session', async (c) => {
    const expiresAt = await verifySession(c.env, getCookie(c, SESSION_COOKIE), nowSeconds());
    return c.json((expiresAt === null ? { authenticated: false } : { authenticated: true, expiresAt }) satisfies AdminSession);
  });
