CREATE TABLE site_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  sizes_json TEXT NOT NULL CHECK (json_valid(sizes_json)),
  frames_json TEXT NOT NULL CHECK (json_valid(frames_json)),
  extra_figure_fee_ils INTEGER NOT NULL CHECK (extra_figure_fee_ils >= 0),
  max_figures_per_image INTEGER NOT NULL CHECK (max_figures_per_image BETWEEN 1 AND 20),
  business_phone TEXT NOT NULL,
  business_email TEXT NOT NULL,
  whatsapp_url TEXT NOT NULL,
  turnaround_text TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE orders (
  id TEXT PRIMARY KEY,
  order_number TEXT NOT NULL UNIQUE CHECK (order_number GLOB 'SB-[0-9][0-9][0-9][0-9]-*'),
  payment_status TEXT NOT NULL DEFAULT 'pending_payment'
    CHECK (payment_status IN ('pending_payment', 'paid', 'failed', 'cancelled')),
  fulfillment_status TEXT NOT NULL DEFAULT 'new'
    CHECK (fulfillment_status IN ('new', 'in_progress', 'awaiting_approval', 'ready_for_pickup', 'completed', 'cancelled')),
  customer_first_name TEXT NOT NULL,
  customer_last_name TEXT,
  customer_email TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_notes TEXT,
  subtotal_ils INTEGER NOT NULL CHECK (subtotal_ils >= 0),
  total_ils INTEGER NOT NULL CHECK (total_ils >= 0),
  config_snapshot_json TEXT NOT NULL CHECK (json_valid(config_snapshot_json)),
  payment_provider TEXT NOT NULL,
  payment_ref TEXT UNIQUE,
  email_customer_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (email_customer_status IN ('pending', 'sent', 'failed')),
  email_studio_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (email_studio_status IN ('pending', 'sent', 'failed')),
  email_last_error TEXT,
  created_at INTEGER NOT NULL,
  paid_at INTEGER
);
CREATE INDEX idx_orders_created ON orders (created_at DESC);
CREATE INDEX idx_orders_payment ON orders (payment_status, created_at);

-- Object keys here have no FK to pending_uploads: cleanup deletes upload rows
-- of cancelled orders while the order history stays.
CREATE TABLE order_items (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  size_id TEXT NOT NULL,
  size_label TEXT NOT NULL,
  size_dimensions TEXT NOT NULL,
  frame_label TEXT NOT NULL,
  base_price_ils INTEGER NOT NULL CHECK (base_price_ils >= 0),
  extra_figure_fee_ils INTEGER NOT NULL CHECK (extra_figure_fee_ils >= 0),
  figures_count INTEGER NOT NULL CHECK (figures_count BETWEEN 1 AND 20),
  item_total_ils INTEGER NOT NULL CHECK (item_total_ils >= 0),
  raw_object_key TEXT NOT NULL CHECK (raw_object_key GLOB 'private-orders/*'),
  display_object_key TEXT NOT NULL CHECK (display_object_key GLOB 'private-orders/*'),
  thumb_object_key TEXT NOT NULL CHECK (thumb_object_key GLOB 'private-orders/*'),
  detected_subject TEXT NOT NULL CHECK (detected_subject IN ('human', 'pet', 'mixed', 'unknown')),
  detected_count INTEGER NOT NULL CHECK (detected_count >= 0),
  warnings_json TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(warnings_json)),
  user_acknowledged_warnings INTEGER NOT NULL DEFAULT 0 CHECK (user_acknowledged_warnings IN (0, 1))
);
CREATE INDEX idx_order_items_order ON order_items (order_id);

CREATE TABLE pending_uploads (
  object_key TEXT PRIMARY KEY CHECK (object_key GLOB 'private-orders/*'),
  content_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes BETWEEN 1 AND 20971520),
  purpose TEXT NOT NULL CHECK (purpose IN ('order_raw', 'order_display', 'order_thumb')),
  claimed_by_order_id TEXT REFERENCES orders (id),
  created_at INTEGER NOT NULL,
  CHECK (purpose <> 'order_thumb' OR size_bytes < 102400)
);
CREATE INDEX idx_uploads_unclaimed ON pending_uploads (created_at) WHERE claimed_by_order_id IS NULL;
CREATE INDEX idx_uploads_claimed ON pending_uploads (claimed_by_order_id);

CREATE TABLE gallery_items (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  alt_text TEXT NOT NULL,
  original_object_key TEXT CHECK (original_object_key GLOB 'public-gallery/*'),
  drawing_object_key TEXT NOT NULL UNIQUE CHECK (drawing_object_key GLOB 'public-gallery/*'),
  size_label TEXT,
  show_in_gallery INTEGER NOT NULL DEFAULT 1 CHECK (show_in_gallery IN (0, 1)),
  show_in_carousel INTEGER NOT NULL DEFAULT 0 CHECK (show_in_carousel IN (0, 1)),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_gallery_sort ON gallery_items (sort_order, created_at);

CREATE TABLE admin_sessions (
  token_hash TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_sessions_expiry ON admin_sessions (expires_at);

CREATE TABLE rate_limits (
  key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL CHECK (count >= 0)
);
CREATE INDEX idx_rate_limits_window ON rate_limits (window_start);
