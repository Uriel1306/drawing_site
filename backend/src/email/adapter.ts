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
}

/** The boundary to a mail provider. Rejects when the mail was not accepted; the caller retries. */
export interface EmailAdapter {
  send(message: EmailMessage): Promise<void>;
}
