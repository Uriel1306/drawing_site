# Phase 4: orders, mock payment, emails and scheduled job

## Context

Phase 3 ends at a disabled checkout button. Phase 4 turns a cart into a paid order that survives double clicks, lost callbacks, closed tabs and failed mail, all on local mock adapters. The contracts were locked in `docs/ARCHITECTURE.md` §3–4; this plan implements them and lists the few places where it refines them.

**Not in scope:** coupons, real payment or email providers, WhatsApp buttons, any `/admin` UI, card or ID-number fields. No commits.

**Execution:** task by task, tests first. Skills: `cloudflare`, `vercel-react-best-practices`.

## Confirmed by the owner (2026-12-31)

1. **Order number stays `SB-2026-XXXXXX`,** with 6 random characters without `0 O 1 I`. You asked for `SB-` + 6. The `CHECK` in the frozen `0001_init.sql` rejects that format (tested), and removing it means rebuilding `orders` and the tables that reference it. `SPEC.md` already uses the year.
2. **No `clientRequestId`.** The server finds the open order through the photo keys the cart sends, plus a hash of the request. This also covers a lost response, a second tab and cleared storage, where a client id would be gone.
3. **`order_emails` table** (one row per recipient) replaces the three unused `email_*` columns in `orders`.
4. **Mock payments need `PAYMENT_ADAPTER=mock` *and* `ENVIRONMENT=local`.** This is stricter than you asked: one wrong production setting cannot expose them.
5. **Last name stays optional,** as in `SPEC.md`.
6. **Pickup location** in the snapshot is the constant "חולון". `site_config` has no such field, and the full address is still owed by the owner.

---

## 1. Sweep

| Check | Result |
| --- | --- |
| Price, limits, notes | **Reuse:** `calculateItemTotal()`, `MAX_ITEM_NOTES_LENGTH`, `UPLOAD_GRACE_SECONDS` |
| Signing, rate limit, IP, time, errors | **Reuse:** `signMediaPath()`, `checkRateLimit()`, `resolveClientIp()`, `nowSeconds()`, `HttpError` |
| Config | **Reuse** `readSiteConfig()`, called once per order |
| Cleanup | **Reuse** `cleanupOrphans()`. **Hit:** it would cancel a flagged order after 30 days and delete its photos. Both path B queries must skip orders with `payment_issue` |
| Phone helper, HTML escaping, order numbers, Israel time | **Missing** |
| `0001_init.sql` | `payment_ref UNIQUE` already serves as `provider_payment_id`. `payment_provider` is `NOT NULL`. Status enums need no change. The `order_number` check needs the year |
| `PUBLIC_BASE_URL` | In the example file and local file; **no code reads it** |
| `PAYMENT_ADAPTER`, `EMAIL_ADAPTER`, `MOCK_EMAIL_FAIL` | **Missing.** `setup-local.mjs` only creates `.dev.vars` when absent, so existing clones would never get new keys. It must append missing ones |
| Cron | No trigger, no `scheduled()`. The installed Wrangler serves `/cdn-cgi/local/scheduled` and accepts a `time` parameter |
| Worker entry | Exports the Hono app directly; adding `scheduled()` changes that. 2 test files import it |
| Test helpers | The D1 fake has no `batch()` and loads only `0001`; the R2 fake has no `head()` |
| Cart | No size limit and no way to remove several items at once |

---

## 2. Migration `0003_orders_payments.sql`

`0001` and `0002` are not touched.

- **`order_items`:** `item_notes` (≤ 500).
- **`orders`:**
  - `request_hash`
  - `payment_session_ref`: the latest payment page, for status checks
  - `payment_issue`: JSON list, null when all is well
  - `receipt_ref`, `receipt_url`
  - Drop `email_customer_status`, `email_studio_status`, `email_last_error`: never used, always empty
- **`order_emails`:** `order_id`, `recipient` (`customer` / `artist`), `status` (`pending` / `sent` / `failed`), `attempts`, `next_retry_at`, `last_error`, `sent_at`. Primary key: order + recipient. Index on `next_retry_at` for unsent rows.

Existing clones must run `npm run db:migrate:local`; `README.md` will say so.

---

## 3. Files

```
shared/src/      phone.ts +   orders.ts +   pickup.ts +   errors.ts M   index.ts M
migrations/      0003_orders_payments.sql +
backend/src/
  index.ts M     exports { fetch, scheduled }        app.ts +   the Hono app
  config/env.ts + adapter selection, public base URL
  lib/           order-number.ts +  escape-html.ts +  hash.ts +  israel-time.ts +
  routes/        orders.ts +  payments.ts +  mock-payment.ts +
  services/      create-order.ts +  apply-payment.ts +  order-emails.ts +  scheduled.ts +  cleanup.ts M
  payments/      adapter.ts +  mock-adapter.ts +
  email/         adapter.ts +  console-adapter.ts +  order-templates.ts +
backend/         wrangler.toml M (hourly cron)   .dev.vars.example M
frontend/src/
  api.ts M       cart/store.ts M  cart/CartDrawer.tsx M  cart/CheckoutCta.tsx M  order/OrderForm.tsx M
  checkout/      open-order.ts +  poll-status.ts +  useOpenOrder.ts +  CheckoutForm.tsx +  errors.ts +
  pages/         CheckoutPage.tsx +  OrderConfirmationPage.tsx +  PrivacyPage.tsx M (open order in browser storage)
  App.tsx M
scripts/         run-cron.mjs +  setup-local.mjs M
tests/           orders, payments, order-emails, scheduled, phone, mock-payment + ; helpers/d1.ts, r2.ts M
package.json M   "cron:local"
SPEC.md, TASKS.md, README.md, docs/ARCHITECTURE.md, docs/HANDOFF.md M
```

No new packages.

---

## 4. Contracts

| Input | Tool | Output |
| --- | --- | --- |
| `05X…`, `+9725…`, `9725…`, with spaces or dashes | `normalizeIsraeliMobile` | `+9725XXXXXXXX`, or null |
| canonical phone | `toWhatsAppNumber`, `formatIsraeliMobile` | `9725…` for Phase 5, `052-123-4567` for display |
| order request | `POST /api/orders` | `201` (new) or `200` (reused): `orderId`, `orderNumber`, `totalIls`, `paymentUrl` |
| order id (UUID) | `GET /api/orders/:id/status` | `orderNumber`, `paymentStatus`, `totalIls`, `receiptRef`, `needsAttention`; `no-store` |
| raw callback body + signature | `POST /api/payments/webhook` | `200`, or `401` with no DB access |
| order, amount, return address | `adapter.createPayment` | `sessionRef`, `paymentUrl` |
| raw bytes + headers | `adapter.verifyCallback` | normalised result, or null for a bad signature |
| `sessionRef` | `adapter.getPaymentStatus` | the same normalised result, or "still open" |
| normalised result | `applyPayment` | `paid`, `duplicate`, `flagged` or `ignored` |
| order id, recipient | `deliverEmail` | sent, or recorded for retry |

**Normalised result:** `orderId`, `paymentRef`, `amountIls`, `outcome` (`paid` / `declined` / `cancelled`), optional `receipt { ref, url }`.

### `POST /api/orders`

Strict schema in `shared/src/orders.ts`:

- `customer`: `firstName`, optional `lastName`, `phone`, `email`, all with length limits
- `acceptedTerms: true`, `expectedTotalIls`
- `items` (1 to `MAX_ITEMS_PER_ORDER` = 20): `objectKeys`, `sizeId`, `frame`, `selectedFiguresCount`, `notes`
- No photo key may appear in two items. Card, ID-number or general note fields are rejected as unknown.

Steps:

1. Rate limit: 20 requests per 15 minutes per IP. Validate and normalise the phone.
2. Read `site_config` **once**. Check size, frame and figures; compute the total with `calculateItemTotal()`. A different total returns `409 PRICE_CHANGED` and writes nothing.
3. Hash the normalised request. If the photos belong to an open order with the same hash and no payment issue, reuse it and go to step 6.
4. Check photos (D1 row, R2 object) to give an error per item: `UPLOAD_EXPIRED`, or `ALREADY_ORDERED` when they belong to a paid or flagged order.
5. One `DB.batch()`:
   1. Cancel open orders holding any of these photos: `WHERE payment_status = 'pending_payment' AND payment_issue IS NULL`.
   2. Insert the order with the snapshot of that same config read.
   3. Insert items. Each photo key comes from a subquery that returns a key only if it is unclaimed **or** its order is now cancelled, never paid and not flagged. Otherwise it is `NULL`, and the `NOT NULL` column aborts everything, including the cancel.
   4. Claim the photos for the new order.

   If the batch aborts, look at the photos once more: a double submit finds the order that won and reuses it.
6. `createPayment`, then save `payment_session_ref`. If it fails, return `PAYMENT_FAILED`; sending again reuses the order.

`meta.changes` tells how many orders were replaced, but safety does not depend on it: code cannot stop a D1 batch halfway, a constraint can. I ran this SQL against the real schema in SQLite: replacing, paid-first, late payment, expired and wrong-purpose photos all behaved as described. Task 3 repeats it on local D1.

**Snapshot:** `pricing`, `contact` (phone, email, preparation time), `pickupLocation`, `configUpdatedAt`.

### Payment callback

- Read raw bytes (16 KB limit), verify HMAC-SHA256 with `crypto.subtle.verify` (constant time), and only then parse.
- `applyPayment` is one batch, shared with the scheduled job:
  1. Mark paid, only if the order is `pending_payment`, the amount matches, and the reference is not used by another order.
  2. Create both `order_emails` rows, only if this reference made the order paid. "Paid" and "mail is owed" are therefore saved together.
  3. Otherwise append to `payment_issue`, once per reference: `late_payment`, `wrong_amount`, `second_payment` or `reused_reference`.
- `declined` and `cancelled` write nothing, so they can never undo a paid order.
- Mail starts after the response through `waitUntil`. An unknown order is logged and answered `200`; a database error returns `500` so the provider tries again.
- **Production note:** the provider's payment page must expire long before the 30-day cleanup.

**Flagged orders** that are not paid get no mail at all, cannot be reused or replaced, and keep their photos. An already paid order that is charged twice is still produced normally; the second payment is only flagged.

### Emails

- **Claiming a send:** one conditional update sets `attempts + 1` and moves `next_retry_at` 5 minutes ahead. Callback and cron cannot both send the same mail.
- **Failure:** status `failed`, the error text, next try in 30 minutes, up to 24 hours after `paid_at`. Each recipient is independent.
- **Content:** order number, items with notes, total, pickup, preparation time, contact details, thumbnail as an inline image, and a high-res link valid for 14 days. All customer text goes through `escapeHtml`; subjects contain no customer text. Dates use `Asia/Jerusalem`.
- **Links** are built from `PUBLIC_BASE_URL`. If it is missing, `http://localhost:5173` is used only when `ENVIRONMENT=local`; elsewhere the send fails and is retried, never guessed from the request.
- **`ConsoleEmailAdapter`** logs, and stores the HTML under `private-orders/_dev-emails/` with a signed link. `MOCK_EMAIL_FAIL=all|customer|artist` is read only there.

### Scheduled job

Hourly, each duty isolated: `cleanupOrphans()`, due emails, status checks for orders open between 10 minutes and 48 hours (at most 50), and `rate_limits` rows older than a day.

- It uses the event's scheduled time, so `npm run cron:local -- --hours=2` can test retries without waiting.
- Cleanup stays safe: it deletes only photos older than 48 h + 5 min, which can no longer be ordered, and rechecks the claim before deleting rows.

### Mock payment page

`GET /api/mock-payment/:sessionRef`: a plain RTL page from the Worker, so no mock code reaches the frontend bundle. Everything under this path returns `404` unless both settings allow it. Its state lives in R2 under `private-orders/_dev-payments/`. Callbacks go through the real signed webhook route.

| Button | Effect |
| --- | --- |
| Pay | paid callback, return to the site |
| Declined / Cancel | order stays open, return to checkout |
| Wrong amount / Late payment | flagged; "late" cancels the order first |
| Pay, callback sent twice | one order, one mail each |
| Pay and close the tab | callback only, no return |
| Pay, callback lost | only the scheduled check finds it |

`MockReceipt` returns a reference such as `MOCK-R-…` and no URL.

### Frontend

- **`/checkout`:** summary, form, terms checkbox. The phone field uses `type="tel"`, `inputMode="tel"`, `autoComplete="tel"`, `dir="ltr"`. Customer details are never saved in the browser. Errors sit next to fields and focus moves to the first one. A `ref` lock stops double submits.
- **`PRICE_CHANGED`:** reload the config, show old and new totals, and require another tap.
- **Open order** (`shira.openOrder`): order id and its `objectKeys.raw`, saved before leaving for payment.
- **`/order-confirmation`:** asks every 2 seconds for up to 40 seconds, then shows "בדיקה מחדש" and keeps cart and open order.
  - Paid: order number and total; remove only that order's items and then the open order. Other tabs follow through the existing `storage` event.
  - `needsAttention`: "קיבלנו תשלום שדורש בדיקה", with contact details and no way to pay again.
- The return address carries the order id after `#`, as a fallback when storage is blocked. It never reaches server logs.
- **On every site load,** an open order is checked once, which covers a closed tab.
- **Status limit:** 300 requests per 5 minutes per IP; one full wait uses about 20.
- **20-portrait limit:** checked before uploading, not only at checkout.

---

## 5. Edge cases

| Case | Behaviour |
| --- | --- |
| Double tap, two tabs, or lost response | one order; the second request gets the same one |
| Cart changed while the old order is being paid | the whole batch aborts, the paid order keeps its photos, `ALREADY_ORDERED` |
| Old payment page paid after its order was replaced | `late_payment` flag, no mail |
| Two payment pages, both paid | paid once; the second is flagged |
| Same callback again | `200`, no write, no mail |
| Declined arrives after paid | ignored, `200` |
| Bad signature, or a body changed by one byte | `401`, database untouched |
| Artist mail fails, customer mail sent | only the artist mail is retried |
| Worker stops between "paid" and "sent" | the row is still `pending`; cron sends it |
| Worker stops between "sent" and recording it | that mail may arrive twice; accepted |
| `PUBLIC_BASE_URL` missing in production | mail fails visibly and is retried; no wrong links |
| Order paid at 23:30 UTC | the mail shows the Israeli date |
| No callback within 40 seconds | "בדיקה מחדש"; nothing cleared |
| Item added to the cart during payment | stays in the cart |
| Price edited in admin after the order | snapshot and mail unchanged |
| Name or note contains HTML | shown as text |
| `PAYMENT_ADAPTER` unset | ordering returns `PAYMENT_FAILED` before anything is written |

---

## 6. Tasks

- [x] **1. Shared contracts.** Phone formats, including invalid and landline numbers; strict order schema; 20 and 21 items; repeated photo; new error codes.
- [x] **2. Migration, settings, test helpers.** All migrations load in tests; `batch()` rolls back; `setup-local` appends missing keys and never changes existing ones.
- [x] **3. Orders.** Every step and error above; reuse; replacement; **cancel vs. paid in both orders**; snapshot unchanged after a config edit; config read exactly once.
- [x] **4. Payments.** Raw-body signature, each outcome, monotonic status, one mail set per order, mock routes `404` with either setting missing, status endpoint rejects `SB-…`.
- [x] **5. Emails.** Independent retry, claim race, 24-hour stop, escaping, Israel time, base URL rules, nothing for flagged orders.
- [x] **6. Scheduled job.** Duties isolated, lost callback recovered, flagged photos kept, `cron:local`.
- [x] **7. Frontend.** Open-order storage, polling with a fake clock, clearing only paid items; then pages.
- [x] **8. Verify and update docs.** Including the refinements above in `ARCHITECTURE.md` and `SPEC.md`. Stop for approval.

## 7. Verification

- **Commands, in parallel:** `npm test`, `npm run typecheck`, `npm run build`.
- **On local D1 and R2:** apply the migration to the existing local database; every mock button; the cancel-vs-paid race with parallel requests; `MOCK_EMAIL_FAIL=artist`, then remove it and run `npm run cron:local -- --hours=2`; read both mail previews and open their links.
- **Browser at `390×844` and `1440×900`, light and dark:** checkout, field errors, price change, confirmation states, closed-tab recovery, two tabs, keyboard use, 44 px targets.
- **Build scan:** no mock payment code in `frontend/dist`.

**Cannot be verified here:** a real provider's signature, page expiry and status check; real mail delivery and inline images in Gmail or Outlook; cron in production; real phones.

At the end: raw `git diff --stat`, raw output of the three commands, and what was not verified.
