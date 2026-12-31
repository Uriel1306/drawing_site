# Phase 1: Core Engine, Storage and HMAC Media — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:executing-plans. Skills allowed in this phase: `cloudflare`, `wrangler`. No UI/design skills.

## Context

Phase 0 (commit `086b482`) gave us the monorepo, local D1/R2, the 7-table schema and `GET /api/health` + `/api/config`. Phase 1 adds the server core that Phases 2–5 build on: shared pricing and contracts, safe uploads, signed private media, public gallery reads, a reusable rate limiter and a two-path cleanup function, all covered by Vitest.

**Spec:** `SPEC.md` §2–5, §7; `docs/ARCHITECTURE.md` §3–5; `TASKS.md` Phase 1.
**Stack:** Hono 5 on Workers, D1, R2, Web Crypto, Zod 4, Vitest (new).

**Step 0 after approval:** copy this file to `docs/plans/phase-1-core-storage.md` (plan mode allows writing only here).

## Global constraints

- `backend/`: Web Standards only. `shared/`: imports `zod` only. `scripts/check-boundaries.mjs` stays green.
- No Unix-only syntax in `package.json`. Project path contains Hebrew and spaces: never use `new URL(...).pathname` as a file path.
- **Non-goals:** no CORS changes, no `DELETE /api/uploads/:key`, no cleanup HTTP route or `scheduled()` handler, no HEIC conversion, no UI, no new migration.
- No commits unless asked. Stop after Phase 1.

## File tree

```
package.json                      M  devDep vitest; "test": "vitest run"; typecheck also runs tsc -p tests
vitest.config.ts                  +  environment node, include tests/**/*.test.ts
shared/src/
  pricing.ts                      +  calculateItemTotal
  status.ts                       +  payment / fulfillment enums
  uploads.ts                      +  purposes, limits, rules, response schema
  config.ts                       M  export type Pricing, Size
  errors.ts                       M  more ERROR_CODES
  index.ts                        M  re-export
backend/src/
  index.ts                        M  mount /uploads, /media
  lib/time.ts                     +  nowSeconds()
  lib/magic-bytes.ts              +
  lib/client-ip.ts                +
  lib/rate-limit.ts               +
  lib/object-keys.ts              +
  lib/media-signing.ts            +
  lib/r2-stream.ts                +
  services/uploads.ts             +  put + insert + rollback
  services/cleanup.ts             +  paths A and B
  routes/uploads.ts               +
  routes/media.ts                 +
tests/                            +  root folder, outside the boundary scan, so it may use node:sqlite
  tsconfig.json  env.d.ts
  helpers/d1.ts                   +  D1 subset over node:sqlite, loaded with migrations/0001_init.sql
  helpers/r2.ts                   +  in-memory R2 with failNext('put'|'delete')
  pricing.test.ts  contracts.test.ts  magic-bytes.test.ts  uploads.test.ts
  rate-limit.test.ts  media.test.ts  cleanup.test.ts
docs/ARCHITECTURE.md              M  public media route, upload rate limit, cleanup margin
TASKS.md, docs/HANDOFF.md         M  end of phase
```

## Helper contracts (input → tool → output)

| Input | Tool | Output |
| --- | --- | --- |
| `(pricing: Pricing, {sizeId, figuresCount})` | `calculateItemTotal` (shared) | integer ILS; throws `PricingError('UNKNOWN_SIZE' \| 'TOO_MANY_FIGURES' \| 'INVALID_COUNT')` |
| `header: Uint8Array` (first 32 bytes) | `sniffContentType` | `'image/jpeg' \| 'image/png' \| 'image/webp' \| 'image/heic' \| 'image/heif' \| null` |
| `(headers: Headers, environment?: string)` | `resolveClientIp` | `CF-Connecting-IP`; else `'127.0.0.1'` when local, `'unknown'` otherwise |
| `(db, key, limit, windowSeconds, now?)` | `checkRateLimit` | `{ allowed: boolean, retryAfterSeconds: number }` |
| `(rawPathRemainder, prefix)` | `parseObjectKey` | decoded key, or `null` |
| `(key, exp, secret)` | `signMediaPath` | `/api/media/private/<encodeURIComponent(key)>?exp=..&sig=..` (relative) |
| `({key, exp?, sig?, secret?, now})` | `verifyMediaSignature` | `boolean` |
| `(storage, key, extraHeaders)` | `streamObject` | `Response` or `null` when missing |
| `({db, storage}, {body: Blob, contentType, sizeBytes, purpose, now})` | `storeUpload` | `UploadResponse`; rolls back R2 and rethrows on D1 failure |
| `({db, storage, now, limit = 1000})` | `cleanupOrphans` | `{ pathA: {deletedFiles, failed}, pathB: {cancelledOrders, deletedFiles, failed} }` |

## Data flow

```
POST /api/uploads   (multipart: purpose, file)
  checkRateLimit("upload:<ip>", 60, 900) -> 429 RATE_LIMITED + Retry-After
  bodyLimit(20MB + 64KB)                 -> 413 FILE_TOO_LARGE   (before buffering)
  purpose / file present / size > 0      -> 400 VALIDATION_FAILED
  size over the purpose limit            -> 413 FILE_TOO_LARGE
  sniff file.slice(0, 32); type allowed  -> 415 UNSUPPORTED_FORMAT
  key = private-orders/<uuid>.<ext from sniffed type>
  R2 put -> D1 insert  (insert fails: best-effort R2 delete, 500 INTERNAL)
  201 { objectKey, purpose, sizeBytes, contentType }

GET /api/media/private/<key>?exp&sig
  exp > now -> parseObjectKey(private-orders/) -> HMAC verify -> R2 get
  any check fails (or no secret): 401 UNAUTHORIZED, R2 never read; missing object: 404

GET /api/media/public/<key>
  parseObjectKey(public-gallery/) -> R2 get; bad key or missing object: 404
```

## Edge cases and decisions

- **Request format:** multipart. It buffers up to 20MB, which is within Worker memory; `bodyLimit` caps it first.
- **Raw path:** routes slice the key from `new URL(c.req.url).pathname`, not `c.req.param`, so it is decoded exactly once. A decoded key containing `%` is rejected (double encoding). The URL parser already resolves `..` and `%2e%2e`, which then fails routing or the prefix check.
- **HEIF vs AVIF:** AVIF also uses `ftyp`/`mif1`; any `avif`/`avis` brand is rejected.
- **Thumb limit:** `sizeBytes < 102400` (102399 passes). Other purposes: `<= 20971520`. Both match the D1 `CHECK`s.
- **D1 caps bound parameters at 100:** bulk deletes pass one JSON array and use `json_each(?)`.
- **Plain `?` placeholders only** (no `?1`), so the same SQL runs on the `node:sqlite` test adapter.
- **Cleanup margin:** path A uses `created_at < now - 48h - 300s`, so an order being claimed at the 48h edge cannot lose its file. Phase 4 must claim with `created_at >= now - 48h`.
- **Path B** selects (and deletes rows) only where `payment_status = 'cancelled' AND paid_at IS NULL` plus the 30-day cutoff, so paid-then-cancelled or refunded orders never lose files. Each path has its own `try`, so one failing does not block the other.
- **Rate limit** is a fixed window (a short burst of up to 120 across a boundary is accepted). Locally, all clients behind the Vite proxy share one bucket. IPv6 is keyed by full address.
- **Public media cache:** `public, max-age=3600` (my choice; not in SPEC). Both media routes send `nosniff` and `CSP: sandbox`.
- **Open, not fixed here:** orders with `payment_status = 'failed'` are covered by neither cleanup path (decide in Phase 4); old `rate_limits` rows are never purged.

## Review Focus

1. A real iPhone HEIC with major brand `mif1` is accepted (Task 2 brand table).
2. A thumbnail of exactly 102400 bytes gets 413, not a D1 `CHECK` 500 (Task 3).
3. A client sending `X-Forwarded-For` cannot get a fresh rate-limit bucket (Task 3).
4. A valid signature cannot be replayed on another key or a later `exp` (Task 4).
5. Cleanup over more than 100 expired files succeeds in one run (Task 5).

---

### Task 1: Vitest harness and shared contracts

**Files:** `package.json`, `vitest.config.ts`, `tests/{tsconfig.json,env.d.ts}`, `shared/src/{pricing,status,uploads}.ts`, modify `config.ts`, `errors.ts`, `index.ts`; tests `pricing.test.ts`, `contracts.test.ts`.

**Produces:**
- `calculateItemTotal(pricing, item): number`, `PricingError { reason }`; formula `base + extraFigureFeeIls * (max(1, figuresCount) - 1)`; max comes from `pricing.maxFiguresPerImage`.
- `PAYMENT_STATUSES`, `FULFILLMENT_STATUSES`, `paymentStatusSchema`, `fulfillmentStatusSchema` (values exactly as in `0001_init.sql`).
- `UPLOAD_PURPOSES`, `UPLOAD_CONTENT_TYPES`, `MAX_UPLOAD_BYTES = 20971520`, `THUMB_MAX_BYTES = 102399` (inclusive), `UPLOAD_RULES: Record<UploadPurpose, {types, maxBytes}>`, `uploadPurposeSchema`, `uploadResponseSchema`, types `UploadPurpose`, `UploadContentType`, `UploadResponse`.
  - raw: all five types; display and thumb: jpeg, png, webp.
- `ERROR_CODES` adds `FILE_TOO_LARGE`, `UNSUPPORTED_FORMAT`, `RATE_LIMITED`, `UNAUTHORIZED`, `UPLOAD_EXPIRED`, `PRICE_CHANGED`, `PAYMENT_FAILED`.

- [ ] `npm install -D vitest` at root; add `"test": "vitest run"`; append `tsc --noEmit -p tests` to `typecheck` **after** the workspace typechecks (backend generates `worker-configuration.d.ts`). `tests/tsconfig.json` includes that file; `env.d.ts` declares `*.sql?raw` and the small slice of `node:sqlite` used.
- [ ] Write failing tests (pricing: seed sizes 100/150, fee 50):

```ts
expect(total('small', 1)).toBe(100);
expect(total('large', 3)).toBe(250);
expect(total('small', 0)).toBe(100);                 // SPEC: max(1, n)
expect(total('small', 5)).toBe(300);                 // max 5
expect(() => total('small', 6)).toThrow(PricingError);
expect(totalWithMax8('small', 8)).toBe(450);
expect(() => totalWithMax8('small', 9)).toThrow(PricingError);
expect(() => total('small', 1.5)).toThrow(PricingError);   // also NaN
expect(() => total('small', -1)).toThrow(PricingError);    // reason 'INVALID_COUNT'; only 0 is raised to 1
expect(() => total('nope', 1)).toThrow(PricingError);
```
`contracts.test.ts`: import `0001_init.sql?raw`, extract the three `IN (...)` lists and assert they equal `PAYMENT_STATUSES`, `FULFILLMENT_STATUSES`, `UPLOAD_PURPOSES`.

- [ ] `npm test` → FAIL (modules missing). Implement. `npm test` → PASS; `npm run typecheck` → boundary check passes.

### Task 2: Magic-byte detection

**Files:** `backend/src/lib/magic-bytes.ts`, `tests/magic-bytes.test.ts`.
**Produces:** `sniffContentType(header: Uint8Array): UploadContentType | null`.

Signatures: JPEG `FF D8 FF`; PNG 8-byte signature; `RIFF....WEBP`; `ftyp` at offset 4, reading major brand (8–12) and compatible brands (16 up to box end or byte 32). HEIC brands `heic heix hevc hevx heim heis` (major or compatible) → `image/heic`; otherwise `mif1`/`msf1` → `image/heif`.

- [ ] Failing table test: each format → its type; major `mif1` + compatible `heic` → `image/heic`; `avif` major, and `mif1` + compatible `avif` → `null`; `isom` MP4, GIF, SVG text, PDF, empty, and 3-byte truncated PNG → `null`.
- [ ] Implement; `npm test` → PASS.

### Task 3: Rate limit, upload service and `POST /api/uploads`

**Files:** `lib/{time,client-ip,rate-limit}.ts`, `services/uploads.ts`, `routes/uploads.ts`, `index.ts`, `tests/helpers/{d1,r2}.ts`, `tests/{rate-limit,uploads}.test.ts`.
**Consumes:** Tasks 1–2. **Produces:** `checkRateLimit`, `resolveClientIp`, `storeUpload`, test helpers `createTestDb()`, `createTestR2()`.

One atomic statement (Phase 5 login reuses it):

```sql
INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1)
ON CONFLICT (key) DO UPDATE SET
  count = CASE WHEN rate_limits.window_start <= ? THEN 1 ELSE rate_limits.count + 1 END,
  window_start = CASE WHEN rate_limits.window_start <= ? THEN excluded.window_start ELSE rate_limits.window_start END
RETURNING count, window_start
-- bind: key, now, now - windowSeconds, now - windowSeconds
```

Helpers: `d1.ts` implements `prepare().bind().first()/all()/run()` with `process.getBuiltinModule('node:sqlite')`. Tests drive the real app: `app.request('/api/uploads', {method: 'POST', body: formData, headers}, env)`.

- [ ] Failing tests:
  - limiter: calls 1–60 allowed, 61st `allowed: false` with `retryAfterSeconds` in `1..900`; allowed again at `now + 900`; keys are independent.
  - IP: header wins; missing + `local` → `'127.0.0.1'`; missing + other → `'unknown'`; `X-Forwarded-For` ignored.
  - route: each purpose happy path → 201, parses with `uploadResponseSchema`, key starts `private-orders/`, row and object exist; `contentType` comes from bytes even when client MIME/name lie.
  - rules: HEIC as `order_display`/`order_thumb` → 415; text renamed `.jpg` → 415; 20971521 bytes → 413; thumb 102399 → 201, 102400 → 413; empty file, bad purpose, missing file, non-multipart → 400. Rejections leave R2 and D1 empty.
  - 61st request → 429 `RATE_LIMITED` with `Retry-After`.
  - rollback: D1 insert throws → 500 `INTERNAL`, R2 empty; if `delete` also fails, still 500 and the original error is the one logged as unhandled.
- [ ] Implement; `npm test` and `npm run typecheck` → PASS.

### Task 4: Key safety, HMAC signing and media routes

**Files:** `lib/{object-keys,media-signing,r2-stream}.ts`, `routes/media.ts`, `index.ts`, `tests/media.test.ts`.
**Produces:** `parseObjectKey`, `signMediaPath`, `verifyMediaSignature`, `streamObject` (Phase 4 emails and Phase 5 admin reuse them).

- Routes are mounted as wildcards `/private/*` and `/public/*` (not `:key`), so a proxy turning `%2F` into `/` still reaches `parseObjectKey`. Test both the encoded and the literal-slash form of a valid link.
- `parseObjectKey`: one `decodeURIComponent` (throws → `null`); reject `%`, `\`, control chars, empty / `.` / `..` segments, wrong prefix, bare prefix.
- Signature: `HMAC-SHA256(secret, key + "\n" + exp)`, lowercase hex. `exp` must match `^\d{1,12}$` and `sig` `^[0-9a-f]{64}$`; compare with `crypto.subtle.verify`.
- `streamObject`: `Content-Type` from stored `httpMetadata`, `Content-Length`, plus caller headers.
- Private headers: `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: sandbox`.

- [ ] Failing tests:
  - valid link → 200, exact bytes, the three headers.
  - 401 `UNAUTHORIZED` and **zero** `storage.get` calls for: expired, `exp == now`, altered sig, altered `exp`, sig of another key, correctly signed `public-gallery/x` key, `%2e%2e%2f`, `%252e%252e`, `%5c`, empty segment, missing `sig`, missing secret.
  - valid signature, no object → 404.
  - public: gallery object → 200 with `public, max-age=3600`; `private-orders/...`, `_dev-emails`, traversal and double encoding → 404 without reading R2.
- [ ] Implement; `npm test` and `npm run typecheck` → PASS.

### Task 5: Two-path cleanup

**Files:** `services/cleanup.ts`, `tests/cleanup.test.ts`.
**Produces:** `cleanupOrphans(...)` (contract above). Constants: `UPLOAD_GRACE_SECONDS = 172800`, `ABANDONED_ORDER_SECONDS = 2592000`, `CLEANUP_MARGIN_SECONDS = 300`.

- Path A: select unclaimed rows past the cutoff (`ORDER BY created_at LIMIT ?`) → `storage.delete(keys)` → delete rows `IN json_each(?) AND claimed_by_order_id IS NULL`.
- Path B: `UPDATE orders SET payment_status='cancelled' WHERE payment_status='pending_payment' AND created_at < ?` → select uploads claimed by orders with `payment_status = 'cancelled' AND paid_at IS NULL` past the cutoff → R2 delete → delete those rows.
- Never calls `storage.list`.

- [ ] Failing tests:
  - A: old unclaimed removed; fresh and claimed kept; 150 expired rows removed in one run.
  - A: failed R2 delete keeps rows, `failed: true`; second run removes them; path B still ran.
  - B: 31-day pending order → `cancelled`, raw/display/thumb and rows removed, `orders` row stays; 29-day pending and old `paid` orders untouched.
  - B: failed delete → order `cancelled`, rows kept; next run deletes them.
  - B: a 31-day `cancelled` order with `paid_at` set keeps its objects and rows.
  - an untracked `private-orders/_dev-emails/x.html` object survives.
- [ ] Implement; `npm test` → PASS.

### Task 6: Verify, docs, report

- [ ] Run the PowerShell verification below.
- [ ] `docs/ARCHITECTURE.md`: add `GET /api/media/public/:key`, upload limit 60/15min/IP, cleanup margin.
- [ ] Apply the `TASKS.md` delta, tick boxes, overwrite `docs/HANDOFF.md` (≤15 lines; also fix "Phase 0 uncommitted").
- [ ] Report raw output, `git diff --stat` (run `git add -N .` first so new files appear; it stages no content), and what was not verified.

## Verification (Windows PowerShell, repo root)

```powershell
npm test
```
```powershell
npm run typecheck
```
```powershell
npm run build
```

Smoke test against real local D1/R2. Start the app in a second terminal:

```powershell
npm run db:migrate:local; npm run db:seed:local; npm run dev
```

```powershell
New-Item -ItemType Directory -Force backend\.wrangler | Out-Null
[IO.File]::WriteAllBytes("$PWD\backend\.wrangler\smoke.jpg", [byte[]](0xFF,0xD8,0xFF,0xE0,0,0,0,0))
$up = curl.exe -s -F "purpose=order_raw" -F "file=@backend/.wrangler/smoke.jpg" http://127.0.0.1:8787/api/uploads | ConvertFrom-Json
$up
$secret = ((Get-Content backend\.dev.vars) -match '^MEDIA_SIGNING_SECRET=')[0].Split('=',2)[1]
$exp = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds() + 300
$hmac = New-Object Security.Cryptography.HMACSHA256 (,[Text.Encoding]::UTF8.GetBytes($secret))
$sig = -join ($hmac.ComputeHash([Text.Encoding]::UTF8.GetBytes("$($up.objectKey)`n$exp")) | ForEach-Object { $_.ToString('x2') })
$url = "http://127.0.0.1:8787/api/media/private/$([uri]::EscapeDataString($up.objectKey))?exp=$exp&sig=$sig"
curl.exe -s -D - -o NUL $url
curl.exe -s -D - ($url -replace 'sig=..', 'sig=zz')
```
Expected: 201 JSON; then 200 with the three private headers; then 401 envelope.

**Not covered:** deployed Worker, CPU time for 20MB uploads on the chosen plan, real `CF-Connecting-IP`, a real iPhone HEIC file (Phase 2).

## `TASKS.md` delta (apply at end of phase)

Add under Phase 1:

- [ ] `shared/`: enums סטטוס, קבועי וסכמות העלאה, הרחבת `ERROR_CODES`.
- [ ] כללי העלאה לפי `purpose` (magic bytes; `order_display`/`order_thumb` ללא HEIC; thumb `< 100KB`) + Rollback ל-R2 כשה-`INSERT` נכשל.
- [ ] עזר `rate_limits` משותף (60 העלאות / 15 דקות ל-IP).
- [ ] `GET /api/media/public/:key` (`public-gallery/` בלבד).

Verify line: replace with `npm test && npm run typecheck && npm run build`, keeping the existing scenario list and adding rollback, rate limit and key-traversal cases.
