# Phase 5: `/admin`

> **For agentic workers:** use superpowers:executing-plans, task by task, tests first. **No commits.**
> Approved 2026-12-31, decisions 1–10 as written.

## Context

Phase 4 produces paid orders, but the studio can only see them in D1. There is no login, no way to review photos, no way to change a price without SQL, and the gallery is a set of static files. Phase 5 gives the owner one protected Hebrew workspace for orders, prices and business details, and the gallery. D1/R2 becomes the only gallery source.

**Architecture:** one auth middleware in front of every `/api/admin/*` route; a stateless HMAC cookie; small services behind thin Hono routes; Zod contracts in `shared/`. The admin UI is a lazily loaded React chunk with its own layout, so storefront visitors never download it.

**Spec:** `SPEC.md` §3, §4, §6, §7; `docs/ARCHITECTURE.md` §3–5. **Baseline:** 377 tests in 28 files pass.

**Out of scope:** customer re-upload portal, deleting orders, refunds, real payment or email providers, telemetry SDKs, a sessions table.

## Decisions

**Confirmed by you (2026-12-31)**

1. **Statuses keep the DB values.** "Ready" is stored as `ready_for_pickup`. `new` stays as the starting state, shown as "חדשה" and counted as pending. The admin can set only your five.
2. **Workers plan is undecided.** The iteration count lives inside the password hash (default 100,000). **Launch gate:** test login on the real plan.
3. **No gallery display flags.** Every pair is in the gallery and carousel; the first is the home page hero. The import puts pair 8 first, so the hero stays the same and the gallery now also starts with it.

**Mine, where the code did not match the request. Please check these.**

4. **Existing pairs are not all 3:4.** They range from 9:20 to 16:9. The 3:4 frame is a CSS crop in `PairCard`, and the Lightbox shows the full image. I keep that and store real dimensions. New uploads are not cropped or rejected by ratio.
5. **The display image is not always WebP.** It is the customer's own JPEG/PNG/WebP, or a JPEG made from HEIC. For non-HEIC photos, "view" and "download" are the same file with different headers.
6. **Static gallery files move to `seed/gallery/`** instead of disappearing. They leave the website, but a fresh clone and the first production deploy still need something to import.
7. **The config editor covers your list plus max figures.** Size names, dimensions and frame names are read-only; frame colours are matched by name in the frontend. The WhatsApp link is derived from the phone, so they cannot disagree. This narrows `SPEC.md` §6, tab 3.
8. **Resend also works for a mail already sent** (behind `ConfirmDialog`), for "I never got it".
9. **Status changes need `payment_status = 'paid'`,** which is stricter than "not `pending_payment`".
10. **Gallery descriptions cannot be edited after upload** (not requested). Fixing a typo means delete and re-upload.

---

## 1. Sweep

| Check | Result |
| --- | --- |
| `toWhatsAppNumber`, `formatIsraeliMobile`, `normalizeIsraeliMobile` | **Reuse** (`shared/src/phone.ts`) |
| `signMediaPath()` | **Reuse** (`backend/src/lib/media-signing.ts`) |
| `Content-Disposition: attachment` | **Hit: missing** in `routes/media.ts`. `streamObject()` already accepts extra headers |
| Email claim | **Hit:** `deliverEmail()` claims only when `next_retry_at <= now`. A failed mail waits 30 minutes, so a manual resend would silently do nothing. The same column also means "being sent now", so resetting it could send twice. Needs a separate lease column |
| `payment_issue` | JSON **list**; more entries can arrive later. **Hit:** one "resolved" flag per order would hide a later issue. Resolve per entry |
| `payment_issue IS NULL` in cleanup and order creation | These protect flagged orders. Resolving must never set it back to `NULL` |
| `cleanupOrphans()` | **No hit.** Never lists the bucket; deletes only `pending_uploads` keys, which a `CHECK` limits to `private-orders/*`. `public-gallery/` is out of reach. A test will pin it |
| `ConfirmDialog`, `Dialog`, `useOverlay`, `Skeleton`, `Banner`, `TextField` | **Reuse** |
| Lightbox | **Partial:** tied to `GalleryPair`. Extract its frame |
| Image pipeline | **Partial:** `preparePhoto()` handles HEIC, but `renderJpeg()` makes only JPEG. **Hit:** Safari cannot encode WebP from canvas and returns PNG, so a JPEG fallback is needed |
| `seed-gallery-from-csv.mjs` | **Not suitable as the import:** downloads from the old site and knows no descriptions. Stays as the source generator, output moved |
| Storage guards | **Reuse** `browserStorage()` (`cart/storage.ts`). All existing access is guarded |
| Clipboard | Unavailable on LAN HTTP; needs a fallback |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH`, `SESSION_SECRET` | **No hit:** in `.dev.vars.example` since Phase 0, and `setup-local.mjs` appends missing keys to existing clones. The hash matches its documented password (checked). **Hit:** no code reads them, and the values are public in git, so production must refuse them |
| `PICKUP_LOCATION` | **Hit:** constant used by `create-order.ts`, plus "חולון" written by hand in 6 ordering texts |
| Config snapshot | **Hit:** adding `pickupLocation` inside `contactSchema` would make every stored snapshot invalid and break mail and admin for old orders. It must sit at the top level |
| `site_config.updated_at` | **Hit:** whole seconds, so two saves in one second look identical. Must always increase |
| Frozen migrations | `gallery_items` has a required `title` and one `alt_text`; it is empty, unused and unreferenced, so it can be recreated. `admin_sessions` is unused |
| Router | **Hit:** `<BrowserRouter>` does not support `useBlocker`; `createBrowserRouter` does (exported by the installed version) |
| Test helpers | `helpers/d1.ts` lists migrations by hand; `helpers/shop.ts` has no admin settings |

---

## 2. Migration `0004_admin.sql`

`0001`–`0003` are not touched. The `ALTER`s and the reorder SQL (§5) were run against the real migrations in in-memory SQLite.

```sql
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
```

`sort_order` is not `UNIQUE`: SQLite checks uniqueness row by row, so a swap would fail halfway. Resolved payment issues need no column: `resolvedAt` and `note` are added inside the JSON entry.

---

## 3. Files (`+` new, `M` changed, `-` deleted)

```
migrations/      0004_admin.sql +
shared/src/      admin.ts +  gallery.ts +  config.ts M  errors.ts M (CONFLICT)  index.ts M  pickup.ts -
backend/src/
  app.ts M       db/site-config.ts M
  lib/           password.ts +  admin-session.ts +  csv.ts +  hmac.ts M (timingSafeEqual)
  middleware/    require-admin.ts +
  routes/        gallery.ts +  media.ts M
  routes/admin/  index.ts +  auth.ts +  orders.ts +  config.ts +  gallery.ts +  maintenance.ts +
  services/      admin-orders.ts +  orders-csv.ts +  gallery.ts +  update-config.ts +
                 order-emails.ts M  create-order.ts M
frontend/
  public/        _headers + (/admin*: noindex, no framing)  gallery/ -
  src/main.tsx M (createBrowserRouter)   App.tsx M (lazy /admin, own layout)
  src/admin/     AdminApp.tsx  AdminLayout.tsx  LoginForm.tsx  session.tsx  api.ts  useUnsavedGuard.tsx  +
    orders/      OrdersPage  Queue  OrderDetail  PhotoReview  EmailStatus  PaymentIssues  ContactActions
                 SummaryStrip  (.tsx)   messages.ts  labels.ts  copy-text.ts  sidebar.ts  +
    config/      ConfigPage.tsx +          gallery/  GalleryManager.tsx  UploadPairForm.tsx  +
  src/gallery/   LightboxFrame.tsx +  useGallery.ts +  Lightbox, PairCard, Carousel M
  src/images/    prepare-gallery-image.ts +  render.ts M
  src/content/   gallery.ts -  gallery.generated.json -  gallery.test.ts -  faq.ts M
  src/pages/     HomePage, GalleryPage, OrderConfirmationPage, TermsPage M
                 (also OrderForm, CheckoutForm: pickup text from config)
seed/gallery/    32 WebP files (moved) + manifest.json (fixed UUIDs, descriptions, dimensions)
scripts/         import-gallery.mjs +  hash-password.mjs +  seed-gallery-from-csv.mjs M (output path)
tests/           admin-auth, admin-orders, admin-config, admin-gallery, csv + ; helpers/d1.ts, shop.ts M
package.json M   "gallery:import", "admin:hash-password"
SPEC.md, TASKS.md, README.md, docs/ARCHITECTURE.md, docs/HANDOFF.md M
```

---

## 4. API contracts

Everything under `/api/admin/` answers with `Cache-Control: no-store` and `X-Robots-Tag: noindex`, and with `401 UNAUTHORIZED` without a session, unknown paths included. Three exceptions: login, logout and session. Errors use the existing envelope. `CONFLICT` (409) is new: "this changed since you loaded it".

| Input | Does | Output |
| --- | --- | --- |
| `POST login` `{email, password}` | 4 KB body limit, rate limit (10 per 15 min per IP), schema (password ≤ 256), PBKDF2, constant-time compare | `{authenticated, expiresAt}` + cookie; 401 without saying which field; 429 |
| `POST logout` | Clears the cookie | `{authenticated: false}` |
| `GET session` | Verifies the cookie | 200 `{authenticated, expiresAt?}` |
| `GET summary` | One `SUM(CASE …)` query | new, awaiting, in progress, ready, open issues, failed mails, paid revenue without cancelled orders |
| `GET orders?q&include&fulfillment&cursor` | Default: paid, or with an open issue. `include=pending,cancelled` adds those. 25 rows, keyset on `(created_at, id)` | `{orders, nextCursor}` |
| `GET orders/:id` | Order + snapshot + items + mails; `head()` per unique file, 6 at a time; signs 15-minute links | Detail below; 404 |
| `PATCH orders/:id/status` `{from, to}` | `UPDATE … WHERE id AND payment_status = 'paid' AND fulfillment_status = :from` | `{fulfillmentStatus}`; 409; `to: 'new'` is 400 |
| `POST orders/:id/issues/resolve` `{ref, note?}` | `json_set` on the entry with this `ref`, only if unresolved; note ≤ 500 | `{issues}`; 409 if already resolved |
| `POST orders/:id/emails/:recipient/resend` `{expectedAttempts}` | Manual claim (§5), then sends | `{email}`, also when sending failed; 409 if not claimed |
| `GET orders/export.csv?q&include&fulfillment` | Same filter, at most 2,000 rows | CSV; `X-Export-Truncated: 1` if cut |
| `GET config` | `readSiteConfig()` | `SiteConfig` with `pickupLocation`, `updatedAt` |
| `PUT config` `{prices: {sizeId: ils}, extraFigureFeeIls, maxFiguresPerImage, phone, email, turnaroundText, pickupLocation, expectedUpdatedAt}` | Strict schema; `prices` must name exactly the existing sizes; `UPDATE … WHERE updated_at = :expected`, setting `max(now, updated_at + 1)` | New config; 400 with `fieldErrors`; 409 |
| `POST gallery` multipart: 4 images, 2 descriptions, dimensions | 4 MB body limit; leading bytes must be WebP or JPEG; small ≤ 300 KB, large ≤ 1 MB; at most 60 pairs | 201 `{item}`; 400 / 413 / 415 |
| `POST gallery/:id/move` `{direction, neighborId}` | Renumber + swap in one batch | `{items}`; 409 if no longer neighbours |
| `DELETE gallery/:id` | D1 first, then R2 | `{items}`; 404 |
| `POST cleanup-orphans` | `cleanupOrphans()` | `CleanupResult` |
| **Public** `GET /api/gallery` | Ordered list, `no-store` | `{items}` |
| **Public** `GET /api/media/private/…&download=<name>` | Existing signature check, then `attachment` | Stream; a bad name is ignored |

**Order detail:** number, both statuses, dates, customer, total, `snapshot` (from `config_snapshot_json`), `issues[]`, `emails[]` (status, attempts, last error, sent at, sending now), and `items[]`: size, frame, figures, notes, price, `thumbUrl`, `displayUrl`, `downloadUrl`. A URL is `null` when the file no longer exists. If `head()` itself fails, the link is still returned.

---

## 5. Key mechanics

**Session.** Cookie `shira_admin` = `<exp>.<hmac>`: `HttpOnly; SameSite=Strict; Path=/api/admin; Max-Age=86400`. `Secure` is always set, except when `ENVIRONMENT=local` *and* the request is not https. The HMAC covers `"admin-session"`, `exp`, `ADMIN_EMAIL` and `ADMIN_PASSWORD_HASH`, so changing the password also logs everyone out, as does rotating `SESSION_SECRET`. The server also rejects an `exp` more than 24 h ahead. Verified with the existing `verifyHmacHex()`.

**Password.** `pbkdf2-sha256:<iterations>:<salt>:<hash>`, 10,000–100,000 iterations accepted. PBKDF2 runs even when the email is wrong, so timing does not reveal it. `timingSafeEqual(a, b)` in `lib/hmac.ts` compares HMACs of both values under a random one-time key through `subtle.verify`: constant-time in Workers *and* in the Node tests, unlike the Workers-only `crypto.subtle.timingSafeEqual`. `npm run admin:hash-password` prompts without echo (nothing in shell history) and requires 12 characters.

**Production guard.** Outside `local`, login and sessions are refused, with a log line, if a setting is missing, `SESSION_SECRET` is shorter than 32 characters or starts with `local-only`, or the hash uses the salt published in `.dev.vars.example`.

**Email claim.** Automatic: `status <> 'sent' AND next_retry_at <= now AND lease_until <= now`. Manual: `attempts = :expected AND lease_until <= now`, whatever the status or retry time. Both require a paid order, add 1 to `attempts` and set the lease; finishing clears it. The lease stops a clash with the cron; `attempts` stops a double click.

**Reorder.** One `DB.batch()`: (1) renumber densely by `sort_order, created_at, id`; (2) swap only if the two are direct neighbours in the expected order. "Down" is "move the next one up". Repeating a request changes nothing and returns 409.

**Gallery upload.** Server generates one UUID key per file → puts all four → inserts last. Any failure deletes what was put (best effort, keys logged). **Delete:** row first, then files.

**Import.** `npm run gallery:import` (`-- --remote` for production) stops with "already imported" if the table has rows, so it neither duplicates nor revives deleted pairs. Otherwise it puts the files through Wrangler, then inserts all rows from one SQL file with `ON CONFLICT DO NOTHING`. Fixed UUIDs make a run that stopped halfway safe to repeat.

**CSV.** UTF-8 BOM, CRLF, every field quoted. A cell whose first non-space character is `=`, `+`, `-`, `@`, tab or CR gets a leading `'`. Phones are written as `052-…`, so they are not mistaken for formulas. The page downloads through `fetch`, so an expired session shows the login dialog rather than saving an error file.

---

## 6. Admin UI

- **Entry:** `App.tsx` splits on `/admin`. The storefront header, cart, open-order check and config request do not run there. `GET session` is the only call until it says `authenticated`.
- **Session expiry:** a 401 opens a login dialog over the current page: "פג תוקף החיבור. התחברו שוב כדי להמשיך." Unsaved text stays, and data reloads after login.
- **Navigation:** הזמנות · מחירים ופרטים · גלריה · יציאה. `/admin` redirects to `/admin/orders`.
- **Orders (≥1024px):** summary strip; queue on the right (its own scroll area), detail in the centre. The collapse button has `aria-expanded` and `aria-controls` and is saved as `shira.adminSidebar`. The pending counter stays visible when collapsed.
- **Orders (390px):** one pane at a time; queue scroll position is restored on return.
- **URL:** `/admin/orders/:id`. The first selection adds a history entry and later ones replace it, so Back always returns to the list. After a direct visit, "חזרה לרשימה" goes to the list too. Search text stays out of the URL, because it contains names and phones; refresh clears it.
- **Photo review:** thumbnail beside size, frame, `figures_count` and notes. The Lightbox opens in place through `useOverlay`. A failed image reloads the order once for fresh links, then shows "הקובץ אינו זמין".
- **Contact:** `tel:`, `mailto:` and `wa.me` with three templates (התקבלה, בקשת תמונה חלופית, מוכנה לאיסוף), each with the `SB-…` number and "העתק הודעה". Without the clipboard API it uses `execCommand('copy')`, then selectable text. The pickup text comes from the snapshot.
- **Confirmations:** `completed`; `cancelled` ("הפעולה אינה מבצעת החזר כספי"); config save (lists old → new values); gallery delete; resending a sent mail; leaving unsaved changes.
- **Unsaved changes:** `useBlocker` compares pathnames, so opening an overlay is not blocked; `beforeunload` covers closing the tab.
- **Config:** a hint beside pickup location says every visitor can see it. On 409: "הפרטים עודכנו בחלון אחר", keep the typed values, offer a reload. "ניקוי קבצים ישנים" sits at the bottom of this page.
- **Gallery upload:** `preparePhoto()` for HEIC, then widths 600 and 1200 as WebP, or JPEG where WebP encoding is unsupported.
- **States:** skeletons the size of the content; empty results offer "נקה חיפוש וסינון". Logical CSS only, inputs ≥ 16px, targets ≥ 44px.
- **Storefront gallery:** `useGallery()` with a 3:4 skeleton. If loading fails, the home page keeps its text and order button, and `/gallery` offers a retry.

---

## 7. Security and edge cases

| Case | Behaviour |
| --- | --- |
| Any admin route without, with an expired, or with a forged cookie | 401. The test walks `app.routes`, so a future route cannot be forgotten |
| Anonymous access to `private-orders/*` | 401 as today; the session cookie does not open media, only a signature does |
| Very long password, or many attempts | Refused before PBKDF2 |
| CPU limit | About 40 ms for 100,000 iterations on this PC; the Free plan allows 10 ms, Paid 30 s by default. Workers reportedly refuse more than 100,000; my local check of that did not run, so Task 1 tests it under `wrangler dev` |
| Phone on home Wi-Fi over HTTP | Cookie without `Secure`, only with `ENVIRONMENT=local` |
| CSRF | `SameSite=Strict`, no CORS. No Origin check: Vite's proxy rewrites the host |
| Second payment issue after the first was resolved | Shows as open; each entry is resolved separately |
| Resolved issue | Photos stay protected from cleanup, and the customer's status page still says not to pay again |
| Late payment for a cancelled order | Can be resolved with a note but not moved to "paid"; handled by hand |
| Two tabs change one order or the config | Second gets 409 and reloads |
| Price edit while a customer checks out | Existing `PRICE_CHANGED`; stored orders are untouched |
| Studio email changed, then an old studio mail resent | Goes to the address in the snapshot; the UI shows it |
| Photo file gone from R2 | `null` link, "הקובץ אינו זמין"; the rest of the order works |
| Download file name | Built from order number and item index, matched against `^[\w-]{1,60}$`; extension from the stored type |
| `%` or `_` in search | Escaped in `LIKE`; `052…` is matched against `+97252…` |
| Gallery R2 delete fails | Pair is gone from the site; leftover keys are logged, not cleaned automatically |
| Image cached after deletion | Up to 1 hour at its direct address; no page links to it |

**Review focus: inputs people will really send**

1. Search with a dashed phone, or a lowercase `sb-`: finds the order.
2. An order made before `0004`: opens, with its snapshot pickup location.
3. Customer name `=HYPERLINK(...)`: plain text in Excel.
4. A gallery photo from an iPhone in Safari: uploads as JPEG.
5. Double click on resend, move or resolve: happens once.

---

## 8. Tasks

Each task: write the named tests, see them fail, implement, then `npm test` and `npm run typecheck`.

**1. Migration, contracts, auth**
- [ ] `0004`; `helpers/d1.ts` loads it; admin settings in `helpers/shop.ts`; `shared/src/admin.ts`; `CONFLICT`
- [ ] `verifyPassword(password, stored): Promise<boolean>`, `issueSession(env, now): Promise<string>`, `verifySession(env, cookie, now): Promise<number | null>` (returns `exp`), `requireAdmin` middleware, `hash-password.mjs`
- [ ] Tests (`admin-auth`): the 401 matrix over `app.routes`; login and logout; wrong email and wrong password give identical answers; 257 characters never reach `deriveBits`; the 11th attempt is 429; expired, forged and far-future cookies; a changed hash revokes; `Secure` matrix; published secrets refused in production
- [ ] Under `wrangler dev`: login works at 100,000 iterations; record what 100,001 does

**2. Orders API**
- [ ] `listOrders`, `readOrder`, `setFulfillment`, `resolveIssue`, `readSummary`, `exportOrders`; `download` in `media.ts`; the lease in `order-emails.ts`
- [ ] Tests (`admin-orders`, `csv`): default filter; search; paging with equal `created_at`; snapshot shown after a config change; pre-`0004` snapshot; missing file gives `null`; unpaid status change is 409; stale `from` is 409; two issues resolved separately and kept; resend during backoff works, double click sends once, resend during a lease is 409; BOM, quoting and all four formula prefixes; attachment header and rejected names

**3. Config API and pickup location**
- [ ] Top-level `pickupLocation` in `siteConfigSchema`; `create-order.ts` reads it; delete `PICKUP_LOCATION`; replace the 6 ordering texts with "איסוף עצמי: …"
- [ ] Tests (`admin-config`): existing orders' `config_snapshot_json` is byte-identical after a save; new orders and mails use the new location; stale `expectedUpdatedAt` is 409; two saves in the same second; unknown or missing size id is 400; WhatsApp link follows the phone

**4. Gallery API and import**
- [ ] `routes/gallery.ts`, `services/gallery.ts`, `import-gallery.mjs`; move the static files
- [ ] Tests (`admin-gallery`): fake image is 415; oversize is 413; failed put and failed insert leave no files; client file names never appear in keys; reorder with tied `sort_order`; repeated move is 409; row is deleted before the files, and stays deleted if R2 fails; `cleanupOrphans()` leaves `public-gallery/` alone
- [ ] Run the import twice locally: 8 pairs both times

**5. Storefront gallery and router**
- [ ] `useGallery()`, `createBrowserRouter`, `LightboxFrame`; delete static content; check Back, the cart drawer and overlays still work

**6. Admin shell and orders workspace** (skills: `frontend-design`, `vercel-composition-patterns`, `web-design-guidelines`)
- [ ] Session, login, layout, queue, detail, photo review, contact, mail, issues, summary, CSV
- [ ] Unit tests: message templates, status labels, sidebar storage when blocked, session-expiry handling

**7. Config and gallery pages**
- [ ] Forms, unsaved guard, upload, move, delete, cleanup button; unit test for the WebP→JPEG fallback

**8. Docs and handoff**
- [ ] `SPEC.md`: §3 `pickup_location`; §4 tables; §6 admin (flags, config fields, three pages); §7 gallery. `ARCHITECTURE.md`: stateless session, gallery source, `shira.adminSidebar`, lease. `README.md`: `db:migrate:local`, `gallery:import`, local login. `TASKS.md` checkboxes and both launch gates. `HANDOFF.md` ≤ 15 lines
- [ ] Report: raw `git diff --stat`, raw verification output, what was not verified. **Stop for approval**

---

## 9. Verification

```powershell
npm run db:migrate:local
```
```powershell
npm run gallery:import
```
```powershell
npm test
```
```powershell
npm run typecheck
```
```powershell
npm run build
```

In a browser against `npm run dev`, at 390px and 1440px:

- [ ] `/admin` logged out: one session request, no failed calls, no storefront chrome. The storefront build does not load the admin chunk
- [ ] Log in → place and pay a mock order → review photos → download the original → status to completed
- [ ] `MOCK_EMAIL_FAIL=artist`: failure badge, then resend succeeds
- [ ] Mock wrong amount: banner, resolve with a note, history still visible
- [ ] Delete the cookie mid-edit: login dialog appears, text survives
- [ ] Change price and pickup location: storefront updates, the old order does not. Save from a stale tab: refused
- [ ] Upload, reorder and delete a pair: the storefront follows on reload, with no layout shift
- [ ] Refresh and Back on an open order; unsaved-changes prompt; keyboard-only pass
- [ ] CSV opens correctly in Hebrew Excel (needs you, if Excel is not available here)
- [ ] `/admin` response carries `X-Robots-Tag: noindex` under `wrangler dev` with the built site

**Cannot be verified locally:** login CPU on the real Workers plan, the `Secure` cookie on the production domain, a real iPhone, screen readers, the remote gallery import.
