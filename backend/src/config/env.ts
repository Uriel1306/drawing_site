import { z } from 'zod';
import { EmailSendError, type EmailAdapter } from '../email/adapter';
import { ConsoleEmailAdapter } from '../email/console-adapter';
import { ResendEmailAdapter } from '../email/resend-adapter';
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

/** Not in the generated `Env` of a clone whose `.dev.vars` lacks them. */
type ResendEnv = Env & { RESEND_API_KEY?: string; EMAIL_FROM?: string };

/** Throws errors that are not retried: wrong settings do not fix themselves. They name the setting, never its value. */
function resendEmailAdapter(env: ResendEnv): ResendEmailAdapter {
  const refuse = (message: string) => new EmailSendError(message, { retryable: false });
  const apiKey = env.RESEND_API_KEY?.trim() ?? '';
  const from = env.EMAIL_FROM?.trim() ?? '';
  if (!/^[\x21-\x7e]+$/.test(apiKey)) throw refuse('RESEND_API_KEY is missing or malformed');
  // `Name <address>` or just the address.
  const address = z.email().safeParse(/<([^<>]*)>$/.exec(from)?.[1] ?? from).data;
  if (!address) throw refuse('EMAIL_FROM is missing or malformed');
  if (env.ENVIRONMENT === 'production' && address.toLowerCase().endsWith('@resend.dev')) {
    throw refuse('EMAIL_FROM must not be a resend.dev address in production');
  }
  return new ResendEmailAdapter({ apiKey, from });
}

/** Throws when none is usable: the mail then counts as failed. */
export function emailAdapter(env: Env): EmailAdapter {
  if (env.EMAIL_ADAPTER === 'resend') return resendEmailAdapter(env);
  if (env.EMAIL_ADAPTER !== 'console' || !isLocal(env)) throw new Error('No email adapter is configured');
  return new ConsoleEmailAdapter({
    storage: env.STORAGE,
    signingSecret: env.MEDIA_SIGNING_SECRET,
    baseUrl: publicBaseUrl(env),
    failFor: env.MOCK_EMAIL_FAIL,
  });
}
