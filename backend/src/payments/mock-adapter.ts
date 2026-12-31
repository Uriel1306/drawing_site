import { z } from 'zod';
import { HttpError } from '../errors';
import { hmacHex, verifyHmacHex } from '../lib/hmac';
import type { NewPayment, PaymentAdapter, PaymentResult } from './adapter';

export const MOCK_SIGNATURE_HEADER = 'X-Mock-Signature';

const resultSchema = z.object({
  orderId: z.uuid(),
  paymentRef: z.string().min(1).max(200),
  amountIls: z.number(),
  outcome: z.enum(['paid', 'declined', 'cancelled']),
  receipt: z.object({ ref: z.string(), url: z.url({ protocol: /^https$/ }).nullable() }).optional(),
});

/** What the pretend provider remembers about one payment page. */
export interface MockSession extends NewPayment {
  result: PaymentResult | null;
}

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
// Next to the development mails; not tracked as uploads, so cleanup never sees them.
const sessionKey = (ref: string) => `private-orders/_dev-payments/${ref}.json`;

/** A payment provider for local use only. Its page is served by routes/mock-payment.ts. */
export class MockPaymentAdapter implements PaymentAdapter {
  readonly name = 'mock';

  constructor(
    private readonly storage: R2Bucket,
    private readonly secret: string,
  ) {}

  async createPayment(payment: NewPayment) {
    const sessionRef = crypto.randomUUID();
    await this.saveSession(sessionRef, { ...payment, result: null });
    return { sessionRef, paymentUrl: `/api/mock-payment/${sessionRef}` };
  }

  async verifyCallback(body: Uint8Array<ArrayBuffer>, headers: Headers): Promise<PaymentResult | null> {
    if (!(await verifyHmacHex(body, headers.get(MOCK_SIGNATURE_HEADER), this.secret))) return null;
    try {
      return resultSchema.parse(JSON.parse(new TextDecoder().decode(body)));
    } catch {
      throw new HttpError(400, 'VALIDATION_FAILED', 'Unreadable payment callback');
    }
  }

  async getPaymentStatus(sessionRef: string): Promise<PaymentResult | null> {
    return (await this.readSession(sessionRef))?.result ?? null;
  }

  async readSession(ref: string): Promise<MockSession | null> {
    if (!UUID.test(ref)) return null;
    const object = await this.storage.get(sessionKey(ref));
    return object ? (JSON.parse(await object.text()) as MockSession) : null;
  }

  async saveSession(ref: string, session: MockSession): Promise<void> {
    await this.storage.put(sessionKey(ref), JSON.stringify(session), { httpMetadata: { contentType: 'application/json' } });
  }

  async signedCallback(result: PaymentResult): Promise<{ body: string; headers: Record<string, string> }> {
    const body = JSON.stringify(result);
    return { body, headers: { [MOCK_SIGNATURE_HEADER]: await hmacHex(new TextEncoder().encode(body), this.secret) } };
  }
}
