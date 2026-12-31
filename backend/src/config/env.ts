import type { EmailAdapter } from '../email/adapter';
import { ConsoleEmailAdapter } from '../email/console-adapter';
import type { PaymentAdapter } from '../payments/adapter';
import { MockPaymentAdapter } from '../payments/mock-adapter';

const LOCAL_BASE_URL = 'http://localhost:5173';
const isLocal = (env: Env) => env.ENVIRONMENT === 'local';

/** Null unless both settings allow it, so one wrong production value can never open the mock. */
export const mockPaymentAdapter = (env: Env): MockPaymentAdapter | null =>
  env.PAYMENT_ADAPTER === 'mock' && isLocal(env) ? new MockPaymentAdapter(env.STORAGE, env.WEBHOOK_SECRET) : null;

/** Null when no usable provider is configured; ordering is refused then. */
export const paymentAdapter = (env: Env): PaymentAdapter | null => mockPaymentAdapter(env);

/** Where links in emails point. Never taken from a request, whose Host header anyone can set. */
export function publicBaseUrl(env: Env): string {
  if (!env.PUBLIC_BASE_URL && isLocal(env)) return LOCAL_BASE_URL;
  const url = URL.canParse(env.PUBLIC_BASE_URL) ? new URL(env.PUBLIC_BASE_URL) : null;
  if (!url || (url.protocol !== 'https:' && !isLocal(env))) throw new Error('PUBLIC_BASE_URL must be an https address');
  return url.origin;
}

/** Throws when none is configured: the mail then counts as failed and is retried. */
export function emailAdapter(env: Env): EmailAdapter {
  if (env.EMAIL_ADAPTER !== 'console' || !isLocal(env)) throw new Error('No email adapter is configured');
  return new ConsoleEmailAdapter({
    storage: env.STORAGE,
    signingSecret: env.MEDIA_SIGNING_SECRET,
    baseUrl: publicBaseUrl(env),
    failFor: env.MOCK_EMAIL_FAIL,
  });
}
