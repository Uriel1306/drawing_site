# Architecture — SHIRA BLACK & WHITE

System topology and pipelines. Product rules, schema fields, pricing and UI copy live in [SPEC.md](../SPEC.md); phases in [TASKS.md](../TASKS.md). API contracts live in code: `shared/src/` (TypeScript + Zod).

## 1. System overview

**Status:** Phases 0-6 are built, on a local mock adapter for payment. Email has a Resend adapter that has not sent a real mail yet.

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
seed/gallery/     the first gallery pairs, for npm run gallery:import
docs/plans/       approved phase plans
```

## 2. Entity map (logical)

```mermaid
erDiagram
    orders ||--|{ order_items : contains
    orders ||--o{ pending_uploads : claims
    orders ||--o{ order_emails : owes
    order_items }|--|{ pending_uploads : "references object keys"
    site_config ||..o{ orders : "snapshot copied into"
    gallery_items
    rate_limits
```

- `site_config` has no foreign keys. Orders copy what they need, so later edits never reach them.
- `gallery_items` and `rate_limits` stand alone.
- `0001_init.sql` is frozen. Every schema change is a new migration.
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
    B->>W: POST /api/uploads (thumb, display, raw)
    W->>S: put private-orders/...
    W->>D: insert pending_uploads
    W-->>B: object key, uploadedAt, previewPath (thumb only)
    B->>B: add item to cart (localStorage)
    B->>W: POST /api/orders (items, customer, total shown)
    W->>S: head every unique key
    W->>D: read site_config, recompute prices
    W->>D: batch - order, items, price snapshot, claim uploads
    W->>P: create payment
    W-->>B: order id, payment page address
    B->>B: remember open order and its item keys
    B->>P: pay
    P->>W: POST /api/payments/webhook (signed)
    W->>D: conditional update pending to paid
    B->>W: ask for order status until paid
    B->>B: remove that order's items from the cart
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
| `order_thumb` | compressed JPEG, under 102399 bytes | cart, admin list, inline in email |

For non-HEIC files no second copy is uploaded: `display_object_key` equals `raw_object_key`. The display JPEG must fit the same size limit as any upload, so the browser lowers quality or dimensions if needed.

`POST /api/uploads` returns the object key, `uploadedAt` (server time, start of the 48h window) and, for thumbnails only, `previewPath`: a signed link that expires with the upload. The cart uses it to show the photo after a reload. The browser uploads thumbnail, display, raw in that order, smallest first, and adds the item only when all have succeeded. A retry sends only the missing parts.

### Client-side image pipeline

`preparePhoto(file, signal?)` in `frontend/src/images/` returns `{ raw, display, thumb }`; `display` is `null` when the raw file doubles as the display image. Limits and accepted formats come from `shared/src/uploads.ts`.

- HEIC/HEIF is recognised by MIME type **or** extension (Windows may send an empty MIME). The browser's own decoder is tried first; the bundled one is loaded with a dynamic `import()` only if that fails.
- EXIF orientation is applied by the browser when it decodes, so canvas output is upright.
- Thumbnail and display JPEGs go through a bounded quality and dimension ladder. The canvas is capped at 16,777,216 pixels (iOS limit).
- Photos are processed one at a time, and every object URL the pipeline creates is revoked in `finally`, including on error and cancellation. (`heic-to` itself keeps one URL per page for its worker.)

### Server-side guarantees

- **Uploads:** the server checks size and the file's leading bytes (not the client's MIME or name) and generates the object key. 60 requests per 15 minutes per IP (`CF-Connecting-IP`). If the D1 insert fails, the R2 object is deleted.
- **Claiming:** one D1 batch. A batch rolls back when a statement errors, but not when an `UPDATE` matches no rows. The Worker first reduces all keys in the order to a unique set (for non-HEIC, raw and display are one key). Each unique key is checked exactly once, where it is first inserted into `order_items`: through a subquery on `pending_uploads` into a `NOT NULL` column, so an unusable key yields `NULL` and aborts the whole order. The item's later use of the same key binds it directly. After the inserts, one claim update runs per unique key.
- **Usable key:** exists in R2, is unclaimed, is inside the 48h window, has the `purpose` of the field it is sent in (a raw key may double as `display` only if browsers can show its type), and appears in one item only.
- **Snapshot:** `config_snapshot_json` is written once and never updated.
- **Email media:** `order_thumb` (compressed JPEG, well under 100KB) is embedded inline (CID) so it never breaks later. Only the high-res image (`display_object_key`) is linked, with an HMAC-SHA256 signed URL valid for 14 days, and it always remains accessible in `/admin` while the order's files exist. The raw file is never attached.

### Order contract

`POST /api/orders` takes the customer's details, the total they were shown, and 1 to 20 items: `objectKeys`, `sizeId`, `frame`, `selectedFiguresCount`, `notes`. The schema is strict and lives in `shared/`, together with the item limit, which the cart enforces too. Requests are rate-limited per IP.

- **Price:** the server recomputes everything from the current `site_config`. If its total differs from the one shown, it answers `PRICE_CHANGED` and writes nothing; the customer confirms the new total. The client's number is only compared, never stored.
- **Notes:** `notes` in the cart and API, `item_notes` in D1, at most `MAX_ITEM_NOTES_LENGTH`. Checkout has no general note; `customer_notes` stays empty.
- **Order number:** `SB-<year>-` and 6 random characters without `0 O 1 I`.
- **Same request again** (double tap, lost reply, return from payment): the server recognises it by the photo keys it holds and a hash of the validated request, so no client id is needed. The open order is reused while it is `pending_payment` and unflagged, and only a new payment page is created.
- **Changed cart, details or prices:** open orders holding any of these photos are replaced. In the same batch, first `UPDATE ... SET payment_status = 'cancelled' WHERE id = ? AND payment_status = 'pending_payment'`, then the claim check also accepts keys held by an order that is now `cancelled`, was never paid and is not flagged. If a payment callback won the race, the update matches nothing and that order's keys stay unusable, so a cart that reuses any of its photos aborts as a whole with `ALREADY_ORDERED`. A paid order is never overwritten.

### Payment contract

- **Boundary:** `PaymentAdapter` creates a payment, verifies a callback on its raw body, and can ask the provider for a payment's status. Callback and status both return one normalised result: order, reference, amount, outcome. No other code sees provider formats.
- **Proof of payment** is a verified callback or a server-to-server status answer. The browser coming back from the payment page proves nothing.
- **Paid:** `UPDATE orders SET payment_status = 'paid', payment_ref = ?, paid_at = ? WHERE id = ? AND payment_status = 'pending_payment'`, and only if the amount matches `total_ils` and no other order has this reference. The same batch creates the two `order_emails` rows, so a paid order always knows which mail it owes.
- **Declined or cancelled:** nothing is written, so a late one can never undo a paid order; an open order can be paid again. `failed` is not used.
- **Money that does not fit** (order already cancelled, wrong amount, second payment with another reference): never dropped silently. The callback is acknowledged, the order is flagged in `payment_issue`, its payment status is unchanged, and `/admin` shows it until the studio marks that entry as handled. Handling adds `resolvedAt` and a note to the entry and removes nothing, so the order stays protected as described here. A flagged order that is not paid gets no mail, is never reused, replaced or cleaned up, and the customer is told not to pay again. A repeat of the same reference is an ordinary duplicate.
- **Order status:** a read-only endpoint that accepts only the unguessable order `id`, never the `SB-...` number, is rate-limited and `no-store`, and returns nothing personal: order number, payment status, total, receipt reference and whether the payment needs attention. An unknown id is a plain 404.
- **Closing the loop in the browser:** before leaving for the payment page, the browser stores the open order's id and its items' `objectKeys.raw`. On return, or on the next visit if the tab was closed, it asks for the status and, once paid, removes exactly those items. Anything added since stays in the cart. The confirmation page asks for 40 seconds and then offers to check again, clearing nothing. The return address carries the id after `#`, which never reaches a server log.
- **Production:** the provider's page must expire long before the 30 days after which an unpaid order is cancelled and its photos are deleted.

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
  -> partial success: nothing enters the cart, a retry sends only the missing parts
  -> replaced or abandoned: leftovers stay unclaimed -> cleanup

Cart upload older than the grace window (SPEC §4: 48h)
  -> POST /api/orders returns UPLOAD_EXPIRED naming the item
  -> nothing is written. User re-adds the photo

Double submit of the same cart
  -> first order claims the keys, second batch aborts -> no duplicate order

Customer leaves the payment page and comes back
  -> same cart: same order, new payment
  -> changed cart: old order cancelled and its photos moved, only while it is still pending_payment

Payment abandoned for good
  -> order stays pending_payment, its files stay claimed
  -> after 30 days: cancelled and files deleted (cleanup path B)

Tab closed after paying, or callback lost
  -> callback or the scheduled status check marks the order paid
  -> next visit asks for the status and clears that order's items

Double callback
  -> first updates the row and starts the mail. Same reference again -> 200, no mail

Payment for a cancelled order, or a wrong amount
  -> 200, payment_issue set, no work starts. Admin sees it

Email delivery fails, or the Worker stops between "paid" and "sent"
  -> order stays paid, callback still returns 200
  -> per recipient, in order_emails: failed (or still pending), attempts, next_retry_at, last_error
  -> the scheduled job retries for 24h after paid_at if that can help; admin sees the failure and can resend

Anonymous access to private-orders/*
  -> no session and no valid signature -> error envelope, R2 is never read
```

### File cleanup

`cleanupOrphans()` is called by the scheduled job. It runs two separate steps, each deleting at most 1000 keys per call.

```
Path A - abandoned uploads
  select pending_uploads rows: claimed_by_order_id IS NULL AND older than 48h + 5min margin
  -> delete those keys from R2
  -> delete those rows WHERE claimed_by_order_id IS NULL

Path B - abandoned orders
  UPDATE orders SET payment_status = 'cancelled'
    WHERE payment_status = 'pending_payment' AND payment_issue IS NULL AND created_at older than 30 days
  -> select pending_uploads rows claimed by cancelled, never paid (paid_at IS NULL), unflagged orders older than 30 days
  -> delete those keys (raw, display, thumb) from R2
  -> delete those rows
```

- **It never lists the bucket.** Only keys tracked in `pending_uploads` can be deleted, so `_dev-emails/`, `_dev-payments/`, gallery files and files of live or paid orders are out of reach.
- Path A cannot race an order: claiming requires a row inside the window (`created_at >= now - 48h`), cleanup requires one older by a further 5 minutes, and both use server time.
- Path B cannot race the webhook: both are conditional updates from `pending_payment`, so only one wins.
- **Retries:** rows are deleted only after R2 succeeds. A failed delete leaves them, and the next run selects them again (for path B, by the order already being `cancelled`).

### Scheduled job

One hourly Cron Trigger. Each duty fails on its own without stopping the others:

1. `cleanupOrphans()`.
2. Ask the payment provider about orders that have been `pending_payment` for 10 minutes to 48 hours, and apply the answer through the same paid rule.
3. Send mail that is due, up to 24 hours after payment. A conditional update claims each mail for 5 minutes first (`lease_until`), so the callback, the job and a manual resend never send the same one. A manual resend ignores `next_retry_at` and also requires the number of attempts the admin saw, so a double click sends one mail. Mails go out one at a time, and a `429` ends the run. Delivery is at least once; see Email provider below.
4. Delete expired `rate_limits` rows.

`POST /api/admin/cleanup-orphans` is only a manual trigger for the cleanup. **Launch gate:** the site does not go live until this job has run in production.

Local Cron does not fire on its own: `npm run cron:local` runs the job once, and `-- --hours=2` runs it as if two hours had passed.

### Email provider

`EMAIL_ADAPTER=resend` sends through `ResendEmailAdapter` (native `fetch`). It needs `RESEND_API_KEY` and `EMAIL_FROM`; a `resend.dev` sender is refused when `ENVIRONMENT=production`, and only then.

- **Retried** after 30 minutes or `retry-after`, whichever is longer: network errors, timeouts, `429`, `5xx`, and `409 concurrent_idempotent_requests`.
- **Permanent**, until a manual resend: every other `4xx`, and missing or malformed Resend settings. `next_retry_at` is then set to the year 2286.
- **Idempotency key:** automatic retries of one mail share a key, and a manual resend gets a new one. Resend refuses a known key with different content, so an automatic mail may depend only on the order: its photo links expire 14 days after `paid_at`, those of a manual resend 14 days after the click.
- **Known limit:** the key of a manual resend is not stored. If it times out after Resend accepted it, the scheduled retry can send one more copy.
- **Reply address:** the customer's mail answers to the studio address in the order's snapshot, the studio's mail to the customer.

## 5. Security and storage

| Prefix | Read access | Written by |
| --- | --- | --- |
| `public-gallery/*` | anyone, through the Worker | admin |
| `private-orders/*` | valid signature, issued in an admin session, an order email, or to the uploader for the thumbnail | customer upload |
| `private-orders/_dev-emails/*` | same as above | `ConsoleEmailAdapter`, local only |
| `private-orders/_dev-payments/*` | the mock adapter only; never linked | `MockPaymentAdapter`, local only |

The bucket has no public access.

### Signed private media

One code path for local and production. No S3 presigned URLs, no `aws4fetch`.

```
GET /api/media/private/:key?exp=<unix seconds>&sig=<hex>
```

- `sig = HMAC-SHA256(MEDIA_SIGNING_SECRET, key + "\n" + exp)` via `crypto.subtle`, never covering the host. `:key` is URL-encoded on issue and decoded once on receipt.
- Check in order, failing with the same error and without reading R2: `exp > now`; key starts with `private-orders/` with no `..`, `\` or empty segments; `crypto.subtle.verify` (constant-time). A missing secret fails closed.
- Stream `env.STORAGE.get(key)` with the stored `Content-Type`, `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff` and `Content-Security-Policy: sandbox`.

`&download=<name>` adds `Content-Disposition: attachment`. It is not signed, because it opens nothing new; the name must match `[\w-]{1,60}` and the extension comes from the key.

Admin links are issued per order view and last 15 minutes; email links last 14 days; the uploader's thumbnail link lasts 48 hours and is kept in that browser's `localStorage`. An open order is loaded again every 10 minutes, and once when a photo fails. "Open" uses the display image, because Windows browsers usually cannot show a raw HEIC.

### Public media

`GET /api/media/public/<key>` serves `public-gallery/*` only, with `Cache-Control: public, max-age=3600`, `nosniff` and `CSP: sandbox`. Anything else is 404 without reading R2.

### Storefront gallery

D1 and R2 are the only source. `GET /api/gallery` returns the pairs in order with `no-store`, so an edit shows on the next visit; the pictures are cached for an hour under keys that are never reused.

- **Add:** the browser makes two sizes of each picture. The server checks size and leading bytes and generates every key. Files first, row last; any failure deletes the files again.
- **Delete:** row first, files after. A failed file delete is logged and leaves unused files behind.
- **Reorder:** one batch renumbers the list and swaps two pairs, only if they still stand as the admin saw them.
- **First import:** `npm run gallery:import` reads `seed/gallery/`, and does nothing when the table has rows.

### Browser state

Everything is in `localStorage`, every access is guarded, and the site works without it.

| Key | Content | Cleared by |
| --- | --- | --- |
| `shira.cart` | versioned items: object keys, signed thumbnail link, `uploadedAt`, options, notes. Never files or prices | the customer, or a paid order for its own items only |
| `shira.theme` | light or dark, only after an explicit choice | - |
| `shira.a11y` | accessibility settings | the reset button |
| `shira.adminSidebar` | whether the order list in `/admin` is collapsed | - |
| `shira.openOrder` | order `id` and its items' `objectKeys.raw` | once the order is paid or replaced |

The cart recomputes prices from `/api/config`, syncs between tabs, and never overwrites data written by a newer version of the site. `/cart` and every dialog are browser history entries, so Back closes the top one.

### Admin

```
login -> size limit -> rate_limits (10 per 15 min) -> PBKDF2 -> constant-time compare
      -> cookie "<exp>.<HMAC>": HttpOnly, SameSite=Strict, Path=/api/admin, 24 h
every other /api/admin/* route, existing or not -> requireAdmin -> 401
```

- **Stateless.** The HMAC (`SESSION_SECRET`) covers the expiry, the admin email and the password hash, so changing any of them ends every session. There is no sessions table.
- `ADMIN_PASSWORD_HASH` is `pbkdf2-sha256:<iterations>:<salt>:<hash>`, made by `npm run admin:hash-password`. 10,000 to 100,000 iterations are accepted.
- Outside local, missing, short or published example settings close the admin.
- New admin routes go after `requireAdmin` in `routes/admin/index.ts`; a test walks every registered route.
- `/admin` is a separate bundle with its own layout. It asks only for the session until that is confirmed. On a 401 the login dialog opens over the page, which keeps its text. `frontend/public/_headers` adds `noindex` and forbids framing.
- The browser router is a data router (`createBrowserRouter`), because `useBlocker` needs one.

### Local-only features

Enabled only when `ENVIRONMENT === "local"`; any other value, including unset, disables them:

- `MockPaymentAdapter` and its routes, which also need `PAYMENT_ADAPTER=mock` and answer 404 otherwise. Its page is served by the Worker, so no mock code reaches the frontend bundle.
- `ConsoleEmailAdapter` also needs `EMAIL_ADAPTER=console`. `MOCK_EMAIL_FAIL=all|customer|artist` makes it fail, to test retries. It logs to the terminal and, because a Worker has no filesystem, stores the HTML preview under `private-orders/_dev-emails/` and prints a signed link. The preview shows the inline thumbnail as a data URI. Customer text is HTML-escaped.
- Dropping the cookie `Secure` flag, and then only for non-`https:` requests.

Secrets come from `backend/.dev.vars` locally and Worker secrets in production. They never reach `frontend/` or `shared/`.

### Production edge

- The payment webhook must not be challenged. Free-plan Bot Fight Mode cannot be skipped per path, so keep it off; other WAF or Super Bot Fight Mode rules need a Skip rule for `/api/payments/webhook`.
- Turnstile on `POST /api/uploads` is an option if uploads are abused. Not built.

## 6. Local development on Windows 10

- **One state folder.** Run every local Wrangler command (`dev`, `d1 migrations apply --local`, `d1 execute --local`, `r2 object put --local`) with `backend/` as the working directory: a workspace script (`npm run <script> -w backend`) or `--cwd backend`. Never pass `--persist-to`. All D1 and R2 data then lives in `backend/.wrangler/state`.
- **One origin.** All Worker routes sit under `/api/`, so one Vite proxy rule covers them and `SameSite=Strict` cookies work without CORS.
- **LAN phone testing.** Run Vite with `--host`; `wrangler dev` stays on `127.0.0.1`. Redirect URLs from the Worker are relative so they work from the phone. Links in emails use `PUBLIC_BASE_URL`, never the request's host; outside local it must be an https address, or the mail fails and is retried.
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
| `frontend/` | `shared/`, React, `react-router`, `zod`, HEIC decoder, bundled fonts | `backend/`, Worker/D1/R2 types or modules |
| `backend/` | `shared/`, Hono, Workers types | `frontend/`, React, DOM APIs, Node built-ins |
| `shared/` | pure TS libraries (Zod) | `frontend/`, `backend/`, platform or DOM APIs |

`scripts/` is the only place Node APIs are allowed (test helpers aside). Application code never imports them.

`scripts/check-boundaries.mjs` enforces the import rules as part of `npm run typecheck`, and `scripts/check-logical-css.mjs` rejects left/right CSS in `frontend/`. DOM and Workers globals are rejected by each package's `tsconfig.json`.
