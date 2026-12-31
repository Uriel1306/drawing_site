# Phase 3: storefront, order flow and cart

Approved 2026-12-31.

## Context

Phases 0–2 delivered the API, uploads, signed media and `preparePhoto()`, but the frontend is still one test page. Phase 3 builds what a customer sees: home, gallery, order form, cart and info pages, phone first. It ends at a disabled checkout button, which is where Phase 4 connects.

**Spec:** `SPEC.md` §3, §5, §6, plus the owner's Phase 3 brief. Where they differ, the brief wins and `SPEC.md` is updated (Task 9).

**Decided by the owner (2026-12-31):**
- Notes are kept **per portrait**. Phase 4 adds an `item_notes` column to `order_items` in a new migration.
- `/gallery` includes a simple Lightbox (uncropped view, no zoom or gestures).

**Not in scope:** search, filters, editing items in the cart, checkout or card fields, `/admin`, shipping, WhatsApp confirmation buttons.

**Execution:** one session, task by task, tests first for the logic. No commits unless asked.

---

## 1. Audit

### Pricing and config against the `/order` UI

| Check | Finding | Action |
| --- | --- | --- |
| Public config endpoint | **Exists.** `GET /api/config` returns `pricing` (with `maxFiguresPerImage`) and `contact`, `no-store`. `fetchSiteConfig()` already validates it | Reuse. No limits or prices hardcoded |
| Size | `calculateItemTotal()` matches by `sizeId` | Radio group from `pricing.sizes` |
| Frame | Not in `calculateItemTotal()`; `frames` are plain strings with no price | Radio group, "included in the price". The label is the identifier |
| Figures | Count 0 is charged as 1; above the maximum throws | Stepper `1..maxFiguresPerImage` |
| Config changed after an item was saved | `calculateItemTotal()` **throws** on an unknown size or too many figures, and does not notice a removed frame | Catch in `resolveCartItem()` and mark the item "unavailable" |
| Notes | **Mismatch:** no per-item column | Stored in the cart now; column in Phase 4 |
| Old site content | Says up to 10 figures, delivery for ₪40, A4 and 13×18 mixed | Use config values; remove every delivery mention |

### Uploads and storage

| Check | Finding | Action |
| --- | --- | --- |
| `POST /api/uploads` response | Only `objectKey, purpose, sizeBytes, contentType`: no time and no preview link | Add `uploadedAt` and `previewPath` (§3) |
| 48-hour window | `UPLOAD_GRACE_SECONDS` lives in `backend/src/services/cleanup.ts` | Move to `shared/src/uploads.ts` |
| Rate limit | 60 requests / 15 min per IP. JPEG = 2 requests, HEIC = 3, so 30 or 20 photos | Enough; keep it. Handle `429` with `Retry-After` |
| Deleting an upload | No endpoint. `cleanupOrphans()` exists, but **nothing calls it until Phase 5** | Leftovers wait for cleanup. Do not launch before Phase 5 |
| `fetchSiteConfig()` errors | Drops the error code and `Retry-After` | Typed `ApiRequestError` |

### Bug-class sweep

| Class | Result |
| --- | --- |
| Physical CSS (`ml-`, `left-`…), `100vh`, `outline-none`, `window.confirm` | **No hits** in `frontend/` |
| Numbers inside Hebrew | **Hit:** `App.tsx` puts all of `13×18 ס״מ` in `dir="ltr"`, so the unit lands on the wrong side. Without isolation, `13×18` and `7–10` display reversed. Fix: isolate only the numeric part |
| Viewport | **Hit:** `index.html` has no `viewport-fit=cover` |
| Fonts, dark mode, touch targets | Not built yet |
| SPA fallback, dev | **No hit.** Vite falls back to `index.html`, also for `/gallery` with a `public/gallery/` folder (read in Vite's source) |
| SPA fallback, production | `wrangler.toml` is correct. `/gallery` against the folder of the same name is **to be tested** in Task 8 |
| Missing images | Fallback returns `index.html` with status 200, so a missing image is not a 404. `<img onError>` still fires |
| `check-boundaries.mjs` | An ASCII `"` in Hebrew JSX text can hide the rest of that line from the scan. Copy uses `״` and `׳` |

### Gallery source

- No `.xlsx` for the gallery was found. The source is `shira_site/images.csv`: 8 pairs, 2 logos, 1 stock image. It is **already in git** and holds only public links; it stays. `*.xlsx` and `*.xls` go into `.gitignore`.
- All 18 owned links answered `200` with an image type (headers checked, nothing downloaded). One returns AVIF with its query string and JPEG without it, so the script strips the query.
- The skeleton `seed-gallery-from-csv.mjs` expects columns this file does not have. It gets rewritten.

---

## 2. Files

★ = reusable primitive.

```
shared/src/uploads.ts                 M  UPLOAD_GRACE_SECONDS, response fields
backend/src/services/uploads.ts       M  uploadedAt, previewPath
backend/src/services/cleanup.ts       M  import the constant
backend/src/routes/uploads.ts         M  pass the signing secret
scripts/seed-gallery-from-csv.mjs     M  real import
scripts/lib/gallery-import.mjs        +  CSV parsing, byte checks (pure)
scripts/check-logical-css.mjs         +  RTL check, run by `npm run typecheck`
scripts/lib/logical-css.mjs           +  matcher (pure)
package.json, .gitignore, README.md   M  sharp (dev), Node >=22.22 for react-router 8

frontend/index.html                   M  viewport, theme script
frontend/public/gallery/*.webp        +  generated
frontend/public/logo.webp             +  generated
frontend/src/
  main.tsx, App.tsx, index.css        M  router, layout, tokens
  api.ts                              M  ApiRequestError, uploadFile()
  config/SiteConfigProvider.tsx       +  one fetch, skeleton, retry
  ui/ Dialog, ConfirmDialog, Button, Price, BidiText, SmartImage,
      Skeleton, LiveRegion, Banner, FieldError                       + ★
  overlay/useOverlay.ts               + ★ overlays tied to browser history
  theme/theme.ts, ThemeToggle.tsx     +
  theme/font-trial.ts                 +  dev only, deleted after the font is chosen
  layout/ Header, Footer, usePageFocus +
  cart/ schema.ts, storage.ts, store.ts, resolve.ts   +  logic
        CartDrawer, CartItem, CheckoutCta             +  UI
  order/ submit-photo.ts, submission.ts, errors.ts    +  logic
         PhotoField, FigureStepper, OptionGroup, OrderSummary +
  gallery/ PairCard, Carousel, Lightbox               +
  content/ gallery.generated.json, gallery.ts, faq.ts, privacy.tsx, terms.tsx +
  pages/ Home, Gallery, Order, Faq, Privacy, Terms, NotFound +
```

New packages: `react-router` 8 and one `@fontsource-variable/*` font (two more as dev dependencies during the trial). `sharp` is already installed through Wrangler and becomes an explicit root dev dependency, pinned to the `0.35.5` that miniflare requires so only one copy is installed.

---

## 3. Contracts

| Input | Tool | Output |
| --- | --- | --- |
| upload + signing secret | `storeUpload` | existing fields + `uploadedAt` (server unix seconds) + `previewPath: string \| null` |
| `File`, purpose, signal | `uploadFile` | `UploadResponse`, or `ApiRequestError { code, status, retryAfterSeconds }` |
| photo, keys already uploaded, signal, `onStage` | `submitPhoto` | `{ objectKeys, previewPath, uploadedAt }` |
| state, event | `submissionReducer` | next state |
| any thrown error | `toOrderError` | `{ kind: 'field' \| 'system', message, retryAt? }` |
| `Storage \| null` | `createCartStorage` | `{ load, save, persistent }`, never throws |
| storage | `createCartStore` | `{ getSnapshot, subscribe, add, remove }` |
| cart item, pricing, now | `resolveCartItem` | `ready` + total, `expired`, or `unavailable` |
| config text | `<BidiText>` | the text, with numeric runs and `A4` (one run) in `<bdi dir="ltr" class="tabular-nums">` |

### Cart thumbnails after reload

`previewPath` is a relative HMAC link for the **thumbnail only**, valid for the same 48 hours as the upload. It reuses `signMediaPath()`. Raw and display uploads get `null`.

- An unsigned `/api/media/private/*` address never reaches an `<img>`. The schema accepts only paths with that prefix **and** a signature.
- Missing secret: log it and return `null`. The upload still succeeds.
- Link expired, missing or broken: neutral "photo saved" tile, no broken icon.
- Anyone holding the link can view that thumbnail for 48 hours. It exists only in the customer's own browser. This adds a case to `ARCHITECTURE.md` §5.

### Cart storage

```ts
// localStorage key: 'shira.cart'
{ schemaVersion: 1,
  items: [{ objectKeys: { raw, display, thumb }, previewPath, uploadedAt,
            sizeId, frame, selectedFiguresCount, notes }] }
```

- `objectKeys.raw` is the item id. (`crypto.randomUUID` is unavailable when testing from a phone over HTTP.) For non-HEIC photos `display` equals `raw`.
- Notes: at most `MAX_ITEM_NOTES_LENGTH` (500, exported from `shared/` for Phase 4 too), trimmed. No price, file or blob is ever stored.
- `add()` is idempotent by `objectKeys.raw`.
- Every change re-reads storage first, so two tabs do not overwrite each other. Other tabs update through the `storage` event.
- Broken JSON or an older version: start empty and tell the customer. A **newer** version (an old tab after a deploy): keep it untouched, use memory, ask for a refresh.
- Storage blocked or full: keep the cart in memory and show "העגלה תישמר רק עד סגירת הדף".
- Expiry: `now >= uploadedAt + 48h − 30min`. Expired items are left out of the total and block checkout until removed. The server decides finally in Phase 4.

### Order submission

```
idle -> preparing -> uploading (n of m) -> added
             \------------\-> error -> (retry) preparing | uploading
```

- A synchronous `ref` lock stops double taps; the button is also marked busy.
- **Upload order: thumbnail, display, raw.** The smallest goes first, so a `429` or server fault appears before 20 MB is sent.
- An item enters the cart only after **all** its uploads succeed.
- After a partial failure, finished keys stay in memory and retry sends only what is missing. Replacing or removing the photo discards them; the server cleanup deletes them after 48 hours. `uploadedAt` is the oldest of the set.
- Each upload times out after 5 minutes. Leaving the page or pressing cancel aborts it. Opening the cart does not, because the order page stays mounted.
- Labels: "מכינים את התמונה…", "מעלים… 1 מתוך 2", "נוסף לעגלה".

### Photo preview

`PhotoField` runs `checkPhotoFile()` on selection, then shows a local object URL. If the image fails to load, it shows the card "תמונת אייפון — תומר ותוצג בהוספה לעגלה" for HEIC. A non-HEIC file that cannot load gets an inline error. The HEIC decoder is never loaded before "הוסף לעגלה". One effect owns the URL and revokes it on replace, remove, cancel, error and unmount.

### Errors

| Source | Shown as |
| --- | --- |
| `EMPTY_FILE`, `FILE_TOO_LARGE`, `UNSUPPORTED_FORMAT`, `DECODE_FAILED`, `ENCODE_FAILED`, `413`, `415` | next to the photo field: choose another photo |
| `DECODER_LOAD_FAILED`, network, timeout, `5xx`, non-JSON, `400` | banner with retry |
| `429` | banner "נסו שוב בעוד X דקות"; retry enabled at `retryAt` |
| Missing photo, size or frame | next to the field; focus moves to the first one |

### Dialogs and the Back button

- `Dialog` wraps native `<dialog>` with `showModal()`. `ConfirmDialog`, `CartDrawer` and `Lightbox` all use it.
- `Dialog` calls `preventDefault()` on the native `cancel` event and sends Escape through the same `onClose` as the close button and Back, so dialog and history stay in sync.
- `ConfirmDialog` props: `open, title, body, confirmLabel, tone, onConfirm, onClose`. Initial focus is on cancel.
- Overlays live in browser history: `/cart` is a real address drawn over the previous page (over home on a direct visit); the confirm dialog and Lightbox add a history entry. Back closes the top one, and so do Escape and the close button.
- Closing is locked until the location changes, so a double tap cannot go back twice and leave the page.
- Focus returns to the trigger, or to the cart heading when the trigger was just removed.
- A modal makes the rest of the page inert, **including live regions outside it**. `Dialog` therefore contains its own `LiveRegion`, fed from the same store.

---

## 4. Gallery import

`node scripts/seed-gallery-from-csv.mjs shira_site/images.csv`, run once by hand; the output is committed.

1. Parse the CSV. Require both images for each example. Skip the stock image.
2. Allow only `https://files.cdn-files-a.com/`, no redirects to other hosts. Strip the query. 20 s timeout, 10 MB cap, 4 downloads at a time.
3. Check the leading bytes for JPEG, PNG or WebP, then decode with `sharp`. HTML disguised as `.jpg` fails here. Minimum short edge 300 px.
4. Apply EXIF rotation and drop all metadata, including GPS.
5. Write WebP without enlarging: 600 px wide (≤ 90 KB) and 1200 px wide (≤ 220 KB), quality 80 stepping down to 60, then a smaller width. Logo 256 px (≤ 20 KB).
6. Write files only if **every** image passed; otherwise list the failures and exit 1.
7. Write `gallery.generated.json` with paths and real dimensions. Titles and Hebrew `alt` text are written by hand in `content/gallery.ts`, keyed by example number.

Files live in `frontend/public/gallery/` as static assets, with no R2 or Worker traffic. `SmartImage` shows a neutral tile when an image is missing, and an empty list shows a short message with a link to `/order`.

**Consequence for Phase 5:** the admin gallery tab manages D1 and R2 items, so it cannot edit these static pairs. Pages read only from `content/gallery.ts`, so Phase 5 can import the pairs into D1 and switch the source in one place.

---

## 5. Mobile, RTL and visual rules

| Area | `390×844` | `1440×900` |
| --- | --- | --- |
| Header | one row, 56 px: small logo, menu, theme, cart | one row, 72 px, links visible |
| Hero | heading, one line, CTA above the fold | text and one pair side by side |
| Pair card | both images side by side, `aspect-[3/4]` each | 3 columns |
| Carousel | one card plus a peek, swipe | arrows and a counter, 2 cards |
| Order | one column, sticky price and CTA | form plus sticky side summary |
| Cart | full width, `h-dvh`, sticky total | 420 px panel at the inline end |

- **Touch and input:** targets ≥ 44×44 px, inputs ≥ 16 px, `overscroll-behavior: contain` in drawer and dialogs, page scroll locked behind them.
- **Safe areas:** `env(safe-area-inset-*)` on header, sticky bars, drawer and dialogs.
- **Keyboard:** while the notes field has focus, the sticky bar becomes static through `:has(textarea:focus)`. No viewport-measuring JavaScript.
- **Images:** `object-cover object-top`, explicit `width`/`height`, `srcset`, `loading="lazy"` except the first visible pair.
- **Carousel in RTL:** `scrollLeft` is negative in RTL, so arrows use `scrollBy` with the measured distance between slide and track. "Next" points left. No autoplay.
- **Bidi:** `<Price>` renders `₪150` isolated LTR. Phone, email and `SB-…` use `<bdi dir="ltr">`. Config text goes through `<BidiText>`.
- **Theme:** an inline script in `<head>` sets `data-theme` before first paint, from storage and then `prefers-color-scheme`. The toggle saves only an explicit choice.
- **Motion:** 150–200 ms fades and slides, off under `prefers-reduced-motion`.
- **Fonts:** `?font=heebo|assistant|rubik`, loaded only behind `import.meta.env.DEV`, so it is never in `dist`. After the owner chooses, the winner is self-hosted and the switch and other packages are removed. Heebo until then.

| Token | Light | Dark | Requirement |
| --- | --- | --- | --- |
| background / text | `#FAFAFA` / `#111111` | `#111111` / `#FAFAFA` | ≥ 4.5:1 |
| muted text | `#525252` | `#A3A3A3` | ≥ 4.5:1 |
| control border | `#8A8A8A` | `#737373` | ≥ 3:1 |
| error text | `#B91C1C` | `#FCA5A5` | ≥ 4.5:1, plus icon and text |
| backdrop | black 50% | black 70% + panel border | panel edge visible |

Disabled controls keep readable text and say why they are disabled.

**RTL check:** fails on physical Tailwind classes (`ml- mr- pl- pr- left- right- text-left text-right rounded-l/r/tl/tr/bl/br border-l/r float-* scroll-m/p l/r`, with variants and negatives), physical CSS properties and inline styles such as `marginLeft`. It matches whole tokens only, so `copyright`, `leftover` and `safe-area-inset-left` pass.

---

## 6. Hebrew content

Based on the owner's existing text, first person feminine, with delivery removed and prices, sizes, figure limit and preparation time read from config.

- **Home:** Hero, carousel, 4 steps, 4 questions with a link to `/faq`.
- **`/privacy`:** what is collected, why, who processes it, browser storage, deletion of unordered uploads (48 h) and unpaid orders (30 days), contact.
- **`/terms`:** custom-made work, approval before finishing, pickup in Holon, cropping, cancellation, rights to the photo.
- All three pages show "טיוטה — ממתין לאישור בעלת העסק לפני השקה" from one `CONTENT_IS_DRAFT` constant.

**The owner must supply or confirm:** legal business name and ID number, pickup address, retention period for paid orders, cancellation policy (Israeli rules on custom-made goods need a lawyer's check), and **permission from the people shown to publish their original photos**.

---

## 7. Failure modes

| Case | Behaviour |
| --- | --- |
| Raw fails after the thumbnail succeeded, or the reverse | not in the cart; banner; retry sends only what is missing |
| Double tap on add | one submission |
| HEIC the browser cannot preview | file card; decoder loads only on add |
| HEIC decoder fails to download | banner with retry, same file |
| `429` | wait time shown; form and photo kept |
| Offline or backend stopped | banner; form kept |
| `/api/config` fails | gallery and info pages work; order and cart show retry; no guessed prices |
| Private mode, storage full | in-memory cart with a notice |
| Edited or corrupt storage | rejected by the schema, no crash |
| Size or frame removed, figure limit lowered | item "unavailable", excluded from the total, remove and re-add |
| Upload near or past 48 h | "פג תוקף התמונה", re-upload required |
| Wrong clock on the phone | may show expiry early or late; the server check in Phase 4 decides |
| Item removed in another tab while its confirm dialog is open | dialog closes, nothing else removed |
| Back with drawer and dialog open | closes the dialog, then the drawer, then navigates |
| Reload or direct visit to `/cart` | drawer over the home page; closing goes to `/` |
| Same file chosen again after removal | works; the input value is reset |
| 1 pair or none in the gallery | no arrows, or the empty message |
| Deep link or refresh | `index.html`; unknown address shows a Hebrew "not found" page |

---

## 8. Tasks

Each logic task: write the listed tests, see them fail, implement, see them pass.

- [x] **1. Upload contract.** `tests/uploads.test.ts`: `uploadedAt` equals the row's `created_at`; a thumbnail's `previewPath` opens through `/api/media/private/*` and is refused after 48 h; raw and display return `null`; a missing secret returns `201` with `null`.
- [x] **2. RTL check.** `tests/logical-css.test.ts`: catches `ml-4`, `md:-left-2`, `hover:pr-[3px]`, `margin-left:`, `marginLeft`; passes `copyright`, `leftover`, `ms-4`, `text-start`, `safe-area-inset-left`. Wire into `typecheck` (`allowJs` in `tests/tsconfig.json`).
- [x] **3. Gallery import.** `tests/gallery-import.test.ts`: rejects HTML bytes named `.jpg`, an incomplete pair and a foreign host; strips the query. Then run it, look at all 16 images and write the `alt` text.
- [x] **4. Foundation.** Tokens, theme script, router, layout, `Dialog`, `ConfirmDialog`, `useOverlay`, other primitives. Test: `BidiText` splitting for `13×18 ס״מ`, `A4`, `7–10 ימי עסקים`.
- [x] **5. Cart logic.** Tests: round trip, each version case, corrupt JSON, `getItem`/`setItem` throwing, second-tab change kept, unsigned `previewPath` rejected, all `resolveCartItem` results, expiry boundary.
- [x] **6. Order logic.** Tests: upload order, partial failure then resume, oldest `uploadedAt`, abort, every reducer transition including ignored double submit, every row of the error table, `Retry-After`.
- [x] **7. Pages.** Order and cart, then gallery and home, then info pages. `CheckoutCta` is disabled with "התשלום ייפתח בקרוב" and is the only Phase 4 connection point.
- [x] **8. Verification** (§9).
- [x] **9. Docs.** `SPEC.md`: §2 gallery hosting, §4 planned `item_notes`, §6 no cart editing, new routes, notes. `ARCHITECTURE.md`: §3 upload response, §5 thumbnail links. `TASKS.md`: Phase 3 boxes; Phase 4 `item_notes` migration, notes in `POST /api/orders`, clearing the cart; Phase 5 gallery import. `HANDOFF.md` within 15 lines. Then stop for approval.

---

## 9. Verification

**Automated,** run in parallel: `npm test`, `npm run typecheck` (now with the RTL check), `npm run build`. Then check that the HEIC decoder is still a separate chunk and that no trial-font code or `cdn-files-a.com` link is in `frontend/dist`.

**Routing:** request `/gallery`, `/gallery/`, `/order`, `/cart`, `/privacy`, `/terms`, `/faq` from Vite (`5173`) and from Wrangler serving the build (`8787`). Each must return `index.html`; `/api/nope` must return the JSON error. If `/gallery` conflicts with its folder in Wrangler, rename the folder to `showcase/`.

**Browser,** at `390×844` and `1440×900`, light and dark:
- Add a JPEG, reload, and confirm the cart still shows its thumbnail. Remove it through the dialog.
- Back button and Escape on each overlay; focus return; a double tap on close.
- Fail the raw upload, then retry, and count requests. Force a `429`.
- Fake `.heic`: file card shown and no decoder request before add.
- Two tabs in sync. Storage blocked.
- Carousel arrows and scrolling in RTL. No horizontal page scroll. No layout shift.
- Measured: target sizes, input font sizes, contrast of every token pair, no console errors.

**What these checks cannot prove:**
- Real iPhone behaviour: keyboard over the notes field, swipe feel, safe areas, Back gesture
- Decoding a real iPhone `.heic` (no sample file yet)
- Screen reader experience in Hebrew
- Visual taste, `object-top` cropping per photo, and the font choice
- Hebrew tone, legal correctness, and permission to publish the photos
- Shared mobile addresses reaching the upload limit in production

At the end: raw `git diff --stat`, raw output of the three commands, and what was not verified.
