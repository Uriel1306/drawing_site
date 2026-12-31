-- Phase 4. Nothing has written to `orders` before this migration.
ALTER TABLE order_items ADD COLUMN item_notes TEXT CHECK (length(item_notes) <= 500);

-- SHA-256 of the validated request: an identical second request reuses the open order.
ALTER TABLE orders ADD COLUMN request_hash TEXT;
-- The latest payment page, for asking the provider about it.
ALTER TABLE orders ADD COLUMN payment_session_ref TEXT;
-- JSON list of payments that do not fit the order. NULL when all is well.
ALTER TABLE orders ADD COLUMN payment_issue TEXT CHECK (json_valid(payment_issue));
ALTER TABLE orders ADD COLUMN receipt_ref TEXT;
ALTER TABLE orders ADD COLUMN receipt_url TEXT;

-- Replaced by order_emails, which tracks each recipient separately.
ALTER TABLE orders DROP COLUMN email_customer_status;
ALTER TABLE orders DROP COLUMN email_studio_status;
ALTER TABLE orders DROP COLUMN email_last_error;

-- Rows are created together with the `paid` status, so a paid order always knows which mail it still owes.
CREATE TABLE order_emails (
  order_id TEXT NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  recipient TEXT NOT NULL CHECK (recipient IN ('customer', 'artist')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_retry_at INTEGER NOT NULL,
  last_error TEXT,
  sent_at INTEGER,
  PRIMARY KEY (order_id, recipient)
);
CREATE INDEX idx_order_emails_due ON order_emails (next_retry_at) WHERE status <> 'sent';
