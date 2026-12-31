export type EmailRecipient = 'customer' | 'artist';

export interface InlineImage {
  /** Referred to in the HTML as `cid:<cid>`. */
  cid: string;
  contentType: string;
  bytes: Uint8Array;
}

export interface EmailMessage {
  /** Whose mail this is, for logs and for simulated failures. */
  recipient: EmailRecipient;
  to: string;
  replyTo: string;
  subject: string;
  html: string;
  text: string;
  images: InlineImage[];
  /** ASCII. The same for every automatic retry of one mail, which must then have the same content too. */
  idempotencyKey: string;
}

interface EmailFailure {
  /** False when trying the same mail again cannot help. */
  retryable: boolean;
  /** The provider wants fewer requests, so other mails should wait as well. */
  rateLimited?: boolean;
  retryAfterSeconds?: number;
}

/** A failed send. The message is stored and shown in `/admin`, so it never contains secrets. */
export class EmailSendError extends Error {
  readonly retryable: boolean;
  readonly rateLimited: boolean;
  readonly retryAfterSeconds: number;

  constructor(message: string, { retryable, rateLimited = false, retryAfterSeconds = 0 }: EmailFailure) {
    super(message);
    this.name = 'EmailSendError';
    this.retryable = retryable;
    this.rateLimited = rateLimited;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/** The boundary to a mail provider. Rejects when the mail was not accepted; the caller decides about retrying. */
export interface EmailAdapter {
  send(message: EmailMessage): Promise<void>;
}
