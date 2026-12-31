/** What a provider reported, in our own terms. No other code sees a provider's format. */
export interface PaymentResult {
  orderId: string;
  /** The provider's unique id of this payment. */
  paymentRef: string;
  amountIls: number;
  outcome: 'paid' | 'declined' | 'cancelled';
  receipt?: { ref: string; url: string | null } | undefined;
}

export interface NewPayment {
  orderId: string;
  amountIls: number;
  /** Paths on our site the customer returns to. */
  returnPath: string;
  cancelPath: string;
}

/**
 * The boundary to a payment provider. A real provider's page must expire long before the
 * 30 days after which an unpaid order is cancelled and its photos are deleted.
 */
export interface PaymentAdapter {
  readonly name: string;
  createPayment(payment: NewPayment): Promise<{ sessionRef: string; paymentUrl: string }>;
  /** Null for a bad signature. Must verify the exact bytes before parsing them, and throw for a signed but unreadable body. */
  verifyCallback(body: Uint8Array<ArrayBuffer>, headers: Headers): Promise<PaymentResult | null>;
  /** Asks the provider directly. Null while nothing has happened. */
  getPaymentStatus(sessionRef: string): Promise<PaymentResult | null>;
}
