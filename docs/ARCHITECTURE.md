# Architecture — SHIRA BLACK & WHITE

System topology and pipelines. Product rules, schema fields, pricing and UI copy live in [SPEC.md](../SPEC.md); phases in [TASKS.md](../TASKS.md). API contracts live in code: `shared/src/` (TypeScript + Zod).

## 1. System overview

```
dev:   browser -> Vite dev server --/api/*--> wrangler dev 127.0.0.1:8787 -> local D1 / R2
prod:  browser -> Worker -> /api/* : Hono -> D1 / R2 / adapters
                         -> other   : static assets (SPA fallback)
```

```
package.json      npm workspaces: frontend, backend, shared
frontend/         React + Vite SPA; src/images/ (photo pipeline); dist/ (build output)
backend/          Hono Worker; wrangler.toml; .dev.vars; .wrangler/state (local D1 + R2)
shared/src/       price calculation, types, Zod schemas, error codes
migrations/       D1 schema + seed SQL
scripts/          Node-only CLI tools (*.mjs)
docs/plans/       approved phase plans
```

## 2. Entity map (logical)

```mermaid
erDiagram
    orders ||--|{ order_items : contains
    orders ||--o{ pending_uploads : claims
    order_items }|--|{ pending_uploads : "references object keys"
    site_config ||..o{ orders : "snapshot copied into"
    gallery_items
    admin_sessions
    rate_limits
```

- `site_config` has no foreign keys. Orders copy what they need, so later edits never reach them.
- `gallery_items`, `admin_sessions` and `rate_limits` stand alone.
- `site_config` is one row, exposed by the API and `shared/` schemas as two objects, `pricing` and `contact`.

## 3. Order and media pipeline

```mermaid
sequenceDiagram
    participant B as Browser
    participant W as Worker
    participant S as R2
    participant D as D1
    participant P as PaymentAdapter
    participant E as EmailAdapter
    participant A as Admin

    B->>B: validate, one photo at a time
    B->>B: HEIC to display JPEG, thumbnail
    B->>W: POST /api/uploads (raw, display, thumb)
    W->>S: put private-orders/...
    W->>D: insert pending_uploads
    B->>W: POST /api/orders (items, keys, customer)
    W->>S: head every unique key
    W->>D: read site_config, recompute prices
    W->>D: batch - order, items, price snapshot, claim uploads
    W->>P: create payment
    P-->>B: redirect to pay
    P->>W: POST /api/payments/webhook (signed)
    W->>D: conditional update pending to paid
    W->>E: customer and studio mail (inline thumb, signed high-res URL)
    W->>D: record email status
    A->>W: open paid order (session)
    W-->>A: order with fresh signed links
    A->>W: GET /api/media/private/... (signed)
    W->>S: get private-orders/...
    W-->>A: stream
```

### Upload kinds

| `purpose` | Content | Used by |
| --- | --- | --- |
| `order_raw` | the file the customer chose, unchanged | admin download |
| `order_display` | full-size JPEG decoded from HEIC/HEIF | admin viewer, email high-res link |
| `order_thumb` | compressed JPEG, under 102399 bytes | admin list, inline in email |

For non-HEIC files no second copy is uploaded: `display_object_key` equals `raw_object_key`. The display JPEG must fit the same size limit as any upload, so the browser lowers quality or dimensions if needed.

`POST /api/uploads` returns the object key, `uploadedAt` (server time, start of the 48h window) and, for thumbnails only, `previewPath`: a signed link that expires with the upload. The cart uses it to show the photo after a reload. The browser uploads thumbnail, display, raw in that order and adds the item only when all have succeeded.

### Client-side image pipeline

`preparePhoto(file, signal?)` in `frontend/src/images/` returns `{ raw, display, thumb }`; `display` is `null` when the raw file doubles as the display image. Limits and accepted formats come from `shared/src/uploads.ts`.

- HEIC/HEIF is recognised by MIME type **or** extension (Windows may send an empty MIME). The browser's own decoder is tried first; the bundled one is loaded with a dynamic `import()` only if that fails.
- EXIF orientation is applied by the browser when it decodes, so canvas output is upright.
- Thumbnail and display JPEGs go through a bounded quality and dimension ladder. The canvas is capped at 16,777,216 pixels (iOS limit).
- Photos are processed one at a time, and every object URL the pipeline creates is revoked in `finally`, including on error and cancellation. (`heic-to` itself keeps one URL per page for its worker.)

### Server-side guarantees

- **Uploads:** the server checks size and the file's leading bytes (not the client's MIME or name) and generates the object key. 60 requests per 15 minutes per IP (`CF-Connecting-IP`). If the D1 insert fails, the R2 object is deleted.
- **Claiming:** one D1 batch. A batch rolls back when a statement errors, but not when an `UPDATE` matches no rows. The Worker first reduces all keys in the order to a unique set (for non-HEIC, raw and display are one key). Each unique key is checked exactly once, where it is first inserted into `order_items`: through a subquery on `pending_uploads` (`unclaimed AND inside the grace window`) into a `NOT NULL` column, so an unusable key yields `NULL` and aborts the whole order. Later uses of the same key bind it directly. After the inserts, one claim update runs per unique key.
- **Snapshot:** `config_snapshot_json` is written once and never updated.
- **Webhook:** verify the signature on the raw body and that the amount matches `total_ils`, then `UPDATE orders SET payment_status = 'paid', payment_ref = ?, paid_at = ? WHERE id = ? AND payment_status = 'pending_payment'`. Only the request that changes a row sends mail, which also covers concurrent duplicates.
- **Email media:** `order_thumb` (compressed JPEG, well under 100KB) is embedded inline (CID) so it never breaks later. Only the high-res image (`display_object_key`) is linked, with an HMAC-SHA256 signed URL valid for 14 days, and it always remains accessible in `/admin` while the order's files exist. The raw file is never attached.

## 4. Errors, failures and recovery

### Error contract

```json
{ "error": { "code": "UPLOAD_EXPIRED", "message": "...", "fieldErrors": { "items.0": "..." } } }
```

- Every non-2xx `/api/*` response uses this shape; `fieldErrors` is optional. Codes are defined in `shared/src/`.
- Hono `app.onError` maps known errors and validation failures. Anything else is logged and returned as `INTERNAL` with a generic message: no stack, SQL or object key, in any environment.
- `app.notFound` returns the same shape for unknown `/api/*` paths.
- The frontend also handles non-JSON failures (network loss, platform error page).

### Failure paths

```
Upload fails (network, type, size)
  -> no order possible. Item shows the error, user retries or replaces the file
  -> partial success (raw ok, thumb failed): leftovers stay unclaimed -> cleanup

Cart upload older than the grace window (SPEC §4: 48h)
  -> POST /api/orders returns UPLOAD_EXPIRED naming the item
  -> nothing is written. User re-adds the photo

Double submit of the same cart
  -> first order claims the keys, second batch aborts -> error, no duplicate

Payment abandoned
  -> order stays pending_payment, its files stay claimed
  -> after 30 days: cancelled and files deleted (cleanup path B)

Double webhook
  -> first updates the row and sends mail. Later ones match 0 rows -> 200, no mail

Email delivery fails
  -> caught per recipient, email_*_status = failed + email_last_error
  -> webhook still returns 200. Admin sees the failure

Anonymous access to private-orders/*
  -> no session and no valid signature -> error envelope, R2 is never read
```

### File cleanup

`POST /api/admin/cleanup-orphans` (admin session), later also a Cron Trigger calling the same function. It runs two separate steps, each deleting at most 1000 keys per call.

```
Path A - abandoned uploads
  select pending_uploads rows: claimed_by_order_id IS NULL AND older than 48h + 5min margin
  -> delete those keys from R2
  -> delete those rows WHERE claimed_by_order_id IS NULL

Path B - abandoned orders
  UPDATE orders SET payment_status = 'cancelled'
    WHERE payment_status = 'pending_payment' AND created_at older than 30 days
  -> select pending_uploads rows claimed by cancelled, never paid (paid_at IS NULL) orders older than 30 days
  -> delete those keys (raw, display, thumb) from R2
  -> delete those rows
```

- **It never lists the bucket.** Only keys tracked in `pending_uploads` can be deleted, so dev emails, gallery files and files of live or paid orders are out of reach.
- Path A cannot race an order: claiming requires a row inside the window (`created_at >= now - 48h`), cleanup requires one older by a further 5 minutes, and both use server time.
- Path B cannot race the webhook: both are conditional updates from `pending_payment`, so only one wins.
- **Retries:** rows are deleted only after R2 succeeds. A failed delete leaves them, and the next run selects them again (for path B, by the order already being `cancelled`).
- Local Cron does not fire on its own: request `/cdn-cgi/local/scheduled` on the `wrangler dev` port.

## 5. Security and storage

| Prefix | Read access | Written by |
| --- | --- | --- |
| `public-gallery/*` | anyone, through the Worker | admin |
| `private-orders/*` | valid signature, issued in an admin session, an order email, or to the uploader for the thumbnail | customer upload |
| `private-orders/_dev-emails/*` | same as above | `ConsoleEmailAdapter`, local only |

The bucket has no public access.

### Signed private media

One code path for local and production. No S3 presigned URLs, no `aws4fetch`.

```
GET /api/media/private/:key?exp=<unix seconds>&sig=<hex>
```

- `sig = HMAC-SHA256(MEDIA_SIGNING_SECRET, key + "\n" + exp)` via `crypto.subtle`, never covering the host. `:key` is URL-encoded on issue and decoded once on receipt.
- Check in order, failing with the same error and without reading R2: `exp > now`; key starts with `private-orders/` with no `..`, `\` or empty segments; `crypto.subtle.verify` (constant-time). A missing secret fails closed.
- Stream `env.STORAGE.get(key)` with the stored `Content-Type`, `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff` and `Content-Security-Policy: sandbox`.

Admin links are issued per order view and last 15 minutes; email links last 14 days; the uploader's thumbnail link lasts 48 hours and is kept in that browser's `localStorage`. If an admin link expires while the page is open, the page refetches the order once and retries. "Open" uses the display image, because Windows browsers usually cannot show a raw HEIC.

### Public media

`GET /api/media/public/<key>` serves `public-gallery/*` only, with `Cache-Control: public, max-age=3600`, `nosniff` and `CSP: sandbox`. Anything else is 404 without reading R2.

### Storefront gallery

The gallery pairs are static assets in `frontend/public/gallery/`, imported once by `scripts/seed-gallery-from-csv.mjs`. Every page reads them through `frontend/src/content/gallery.ts`, the one place to change when `gallery_items` takes over in Phase 5.

### Admin

```
login -> rate_limits check -> constant-time credential check -> random token
      -> admin_sessions stores its hash only -> HttpOnly cookie
every /api/admin/* except login -> session middleware -> 401
```

### Local-only features

Enabled only when `ENVIRONMENT === "local"`; any other value, including unset, disables them:

- `MockPaymentAdapter` and its routes. Otherwise anyone could mark orders paid.
- `ConsoleEmailAdapter`. It logs to the terminal and, because a Worker has no filesystem, stores the HTML preview under `private-orders/_dev-emails/` and prints a signed link. The preview shows the inline thumbnail as a data URI. Customer text is HTML-escaped.
- Dropping the cookie `Secure` flag, and then only for non-`https:` requests.

Secrets come from `backend/.dev.vars` locally and Worker secrets in production. They never reach `frontend/` or `shared/`.

### Production edge

- The payment webhook must not be challenged. Free-plan Bot Fight Mode cannot be skipped per path, so keep it off; other WAF or Super Bot Fight Mode rules need a Skip rule for `/api/payments/webhook`.
- `TURNSTILE_SECRET_KEY` (optional): a reserved hook that, when set, protects `POST /api/uploads`.
- The Worker's `scheduled()` handler calls the same cleanup function as the admin route.

## 6. Local development on Windows 10

- **One state folder.** Run every local Wrangler command (`dev`, `d1 migrations apply --local`, `d1 execute --local`, `r2 object put --local`) with `backend/` as the working directory: a workspace script (`npm run <script> -w backend`) or `--cwd backend`. Never pass `--persist-to`. All D1 and R2 data then lives in `backend/.wrangler/state`.
- **One origin.** All Worker routes sit under `/api/`, so one Vite proxy rule covers them and `SameSite=Strict` cookies work without CORS.
- **LAN phone testing.** Run Vite with `--host`; `wrangler dev` stays on `127.0.0.1`. Redirect URLs from the Worker are relative so they work from the phone. Links in emails use a `PUBLIC_BASE_URL` variable, not the request's host.
- A LAN HTTP page is not a secure context: frontend code must not depend on `crypto.randomUUID`, `crypto.subtle`, service workers or the clipboard API.

### Worker configuration

`backend/wrangler.toml`; paths are relative to it.

```toml
main = "src/index.ts"

[assets]
directory = "../frontend/dist"
binding = "ASSETS"
not_found_handling = "single-page-application"
run_worker_first = ["/api/*"]

[[d1_databases]]
binding = "DB"
migrations_dir = "../migrations"
# database_name, database_id

[[r2_buckets]]
binding = "STORAGE"
# bucket_name
```

`run_worker_first` is required: without it, opening a signed link in the browser returns `index.html` in SPA mode. The array form needs Wrangler 4.20.0 or later.

## 7. Boundary rules

| Package | May import | Must not import |
| --- | --- | --- |
| `frontend/` | `shared/`, React, HEIC decoder | `backend/`, Worker/D1/R2 types or modules |
| `backend/` | `shared/`, Hono, Workers types | `frontend/`, React, DOM APIs, Node built-ins |
| `shared/` | pure TS libraries (Zod) | `frontend/`, `backend/`, platform or DOM APIs |

`scripts/*.mjs` are the only place Node APIs are allowed. Application code never imports them.

`scripts/check-boundaries.mjs` enforces the import rules as part of `npm run typecheck`, and `scripts/check-logical-css.mjs` rejects left/right CSS in `frontend/`. DOM and Workers globals are rejected by each package's `tsconfig.json`.
