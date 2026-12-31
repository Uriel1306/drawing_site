-- Phase 5. Nothing has used gallery_items or admin_sessions before this migration.
ALTER TABLE site_config ADD COLUMN pickup_location TEXT NOT NULL DEFAULT 'חולון'
  CHECK (length(pickup_location) BETWEEN 1 AND 200);

-- Someone is sending this mail until then. Separate from next_retry_at, which only says when to try again.
ALTER TABLE order_emails ADD COLUMN lease_until INTEGER NOT NULL DEFAULT 0;

-- Sessions are signed cookies.
DROP TABLE admin_sessions;

DROP TABLE gallery_items;
CREATE TABLE gallery_items (
  id TEXT PRIMARY KEY,
  original_alt TEXT NOT NULL CHECK (length(original_alt) BETWEEN 1 AND 200),
  drawing_alt TEXT NOT NULL CHECK (length(drawing_alt) BETWEEN 1 AND 200),
  original_small_key TEXT NOT NULL UNIQUE CHECK (original_small_key GLOB 'public-gallery/*'),
  original_large_key TEXT NOT NULL UNIQUE CHECK (original_large_key GLOB 'public-gallery/*'),
  drawing_small_key TEXT NOT NULL UNIQUE CHECK (drawing_small_key GLOB 'public-gallery/*'),
  drawing_large_key TEXT NOT NULL UNIQUE CHECK (drawing_large_key GLOB 'public-gallery/*'),
  original_small_width INTEGER NOT NULL CHECK (original_small_width BETWEEN 1 AND 4000),
  original_width INTEGER NOT NULL CHECK (original_width BETWEEN 1 AND 4000),
  original_height INTEGER NOT NULL CHECK (original_height BETWEEN 1 AND 4000),
  drawing_small_width INTEGER NOT NULL CHECK (drawing_small_width BETWEEN 1 AND 4000),
  drawing_width INTEGER NOT NULL CHECK (drawing_width BETWEEN 1 AND 4000),
  drawing_height INTEGER NOT NULL CHECK (drawing_height BETWEEN 1 AND 4000),
  sort_order INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_gallery_sort ON gallery_items (sort_order, created_at, id);
