# Phase 0 — Monorepo Skeleton and Local DX Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `npm run dev` on Windows 10 serves an RTL React shell that reads the seeded site config from a local Worker + D1.

**Architecture:** npm workspaces (`shared`, `backend`, `frontend`). Vite proxies `/api/*` to `wrangler dev`; production is one Worker serving `frontend/dist` as static assets. See [ARCHITECTURE.md](../ARCHITECTURE.md).

**Tech Stack:** Node 24, TypeScript 7, Hono 5, Zod 4, Wrangler 4, D1, R2, React 19, Vite 8, Tailwind 4.

**Spec:** [SPEC.md](../../SPEC.md), [TASKS.md](../../TASKS.md) Phase 0.

## Global Constraints

- Local-first: no external API keys, no Cloudflare login.
- `package.json` scripts: no Unix-only syntax. Commands below are Windows PowerShell 5.1 (no `&&`).
- All local Wrangler state lives in `backend/.wrangler/state`: backend scripts run as workspace scripts, direct calls use `--cwd backend`, never `--persist-to`.
- Worker code: Web Standards only. Node APIs only in `scripts/*.mjs`.
- `shared/` has no platform or DOM APIs.
- Tailwind logical properties only; numbers, phones and emails get `dir="ltr" tabular-nums`.
- No UI design work, stock images, shipping fields or customer accounts.
- No commits or pushes unless the user asks. If asked, branch from `main` first.
- Skills: `cloudflare`, `wrangler`.
- Phase 0 has no unit-test runner (Vitest arrives in Phase 1). Each task is proven by the commands in it.

## Decisions this plan makes (approved)

`SPEC.md` does not define these, and the migration fixes them in `CHECK` constraints and columns:

1. `payment_status`: `pending_payment`, `paid`, `failed`, `cancelled`.
2. `fulfillment_status`: `new`, `in_progress`, `awaiting_approval`, `ready_for_pickup`, `completed`, `cancelled`.
3. Customer columns: `customer_first_name` (required), `customer_last_name`, `customer_email`, `customer_phone` (required), `customer_notes`.
4. `order_number` is checked as `SB-<4 digits>-…`, not fixed to 2026.
5. `ADMIN_PASSWORD_HASH` format: `pbkdf2-sha256:100000:<salt b64>:<hash b64>`. Colons, because `$` can be expanded by env-file loaders. 100000 is the Workers PBKDF2 ceiling as far as I know (not stated in the docs; Phase 5 verifies it).

## Review Focus

| Input or condition | Expected | Pinned by |
| --- | --- | --- |
| Fresh clone: no `frontend/dist`, no `backend/.dev.vars` | `npm run dev` just works | Task 1, Task 5 |
| Project path with Hebrew letters and spaces | Wrangler and Vite run; if not, stop and report | Task 1 gate |
| Migrate or seed run again after config was edited | Edits survive | Task 3 |
| `site_config` row missing or invalid | JSON error envelope, no stack trace | Task 4 |
| Unknown `/api/*` path opened in a browser | JSON 404, not `index.html` | Task 4 |

## File tree

```
.gitignore                          (add worker-configuration.d.ts)
package.json
tsconfig.base.json
scripts/
  setup-local.mjs                   creates frontend/dist and backend/.dev.vars if missing
  seed-gallery-from-csv.mjs
shared/
  package.json
  tsconfig.json
  src/index.ts
  src/config.ts
  src/errors.ts
backend/
  package.json
  tsconfig.json
  wrangler.toml
  .dev.vars.example
  src/index.ts
  src/errors.ts
  src/db/site-config.ts
  src/routes/health.ts
  src/routes/config.ts
migrations/
  0001_init.sql
  0002_seed.sql
frontend/
  package.json
  tsconfig.json
  vite.config.ts
  index.html
  src/main.tsx
  src/App.tsx
  src/api.ts
  src/index.css
  src/vite-env.d.ts
```

`fetch-models.mjs` and `calibrate-vision.mjs` belong to Phase 2.

---

### Task 1: Workspace root and path gate

**Files:** Create `package.json`, `tsconfig.base.json`, `scripts/setup-local.mjs`, the three workspace `package.json` files, `backend/.dev.vars.example`, `backend/wrangler.toml`, `backend/src/index.ts` (stub). Modify `.gitignore`.

**Produces:** workspaces `@shira/shared`, `@shira/backend`, `@shira/frontend`; `npm run setup`.

- [ ] **Step 1: Root `package.json`**

```json
{
  "name": "shira-black-and-white",
  "private": true,
  "type": "module",
  "engines": { "node": ">=22.19.0" },
  "workspaces": ["shared", "backend", "frontend"],
  "scripts": {
    "setup": "node scripts/setup-local.mjs",
    "predev": "npm run setup",
    "dev": "concurrently -k -n api,web \"npm run dev -w backend\" \"npm run dev -w frontend\"",
    "db:migrate:local": "npm run db:migrate:local -w backend",
    "db:seed:local": "npm run db:seed:local -w backend",
    "typecheck": "npm run setup && npm run typecheck --workspaces --if-present",
    "build": "npm run setup && npm run build -w frontend && npm run build -w backend"
  },
  "devDependencies": { "concurrently": "^10.1.0", "typescript": "^7.1.2" }
}
```

- [ ] **Step 2: Workspace `package.json` files** (all `"private": true`, `"type": "module"`)

| Package | dependencies | devDependencies | scripts |
| --- | --- | --- | --- |
| `@shira/shared` (`"exports": "./src/index.ts"`) | `zod ^4.6.7` | none | `typecheck: tsc --noEmit` |
| `@shira/backend` | `@shira/shared *`, `hono ^5.0.7` | `wrangler ^4.177.0` | below |
| `@shira/frontend` | `@shira/shared *`, `react ^19.3.1`, `react-dom ^19.3.1` | `vite ^8.4.6`, `@vitejs/plugin-react ^6.4.0`, `tailwindcss ^4.3.5`, `@tailwindcss/vite ^4.3.5`, `@types/react ^19.3.4`, `@types/react-dom ^19.3.0` | `dev: vite`, `build: vite build`, `typecheck: tsc --noEmit` |

Backend scripts:

```json
{
  "dev": "wrangler dev --ip 127.0.0.1 --port 8787",
  "db:migrate:local": "wrangler d1 migrations apply DB --local",
  "db:seed:local": "wrangler d1 execute DB --local --file ../migrations/0002_seed.sql",
  "typecheck": "wrangler types && tsc --noEmit",
  "build": "wrangler deploy --dry-run --outdir dist"
}
```

- [ ] **Step 3: `tsconfig.base.json`**: `target` and `lib` `ES2022`, `module` `ESNext`, `moduleResolution` `bundler`, `strict`, `noUncheckedIndexedAccess`, `isolatedModules`, `verbatimModuleSyntax`, `skipLibCheck`, `noEmit`, `types: []`.

- [ ] **Step 4: `scripts/setup-local.mjs`**

Creates `frontend/dist/` (recursive), then copies `backend/.dev.vars.example` to `backend/.dev.vars` with `COPYFILE_EXCL`, ignoring `EEXIST` so an existing file is never overwritten. Resolve paths with `fileURLToPath(new URL('..', import.meta.url))`; `URL.pathname` would percent-encode the Hebrew folder names. `wrangler dev` refuses to start without the assets folder.

- [ ] **Step 5: `backend/.dev.vars.example`** (local-only dummy values; the admin password behind the hash is `local-dev-only-password`)

```
ENVIRONMENT=local
ADMIN_EMAIL=admin@example.test
ADMIN_PASSWORD_HASH=pbkdf2-sha256:100000:i+SOgNYHORflzWbZkfHRdA==:mjBv5mk460kTuvAiAT5yt465Y4HEq5dkirQGHNk5Ohw=
SESSION_SECRET=local-only-session-secret-not-for-production
WEBHOOK_SECRET=local-only-webhook-secret-not-for-production
MEDIA_SIGNING_SECRET=local-only-media-secret-not-for-production
PUBLIC_BASE_URL=http://localhost:5173
```

- [ ] **Step 6: `backend/wrangler.toml`**

```toml
name = "shira-black-and-white"
main = "src/index.ts"
compatibility_date = "2026-12-31"

[assets]
directory = "../frontend/dist"
binding = "ASSETS"
not_found_handling = "single-page-application"
run_worker_first = ["/api/*"]

[[d1_databases]]
binding = "DB"
database_name = "shira-db"
database_id = "local-shira-db"   # replace at first deploy; local data is keyed by this value
migrations_dir = "../migrations"

[[r2_buckets]]
binding = "STORAGE"
bucket_name = "shira-storage"
```

No `[vars]` entry for `ENVIRONMENT`, so production never has it. If Wrangler reports that the compatibility date is newer than its runtime, use the date it names.

- [ ] **Step 7:** `backend/src/index.ts` stub: `export default { fetch: () => new Response('ok') }`. Add `worker-configuration.d.ts` to `.gitignore`.

- [ ] **Step 8: Install and gate the Hebrew path**

```powershell
npm install
```
```powershell
npm run setup
```
```powershell
npm run dev -w backend
```

Expected: `Ready on http://127.0.0.1:8787`, and `Invoke-RestMethod http://127.0.0.1:8787/api/x` in a second tab prints `ok`. Stop it with Ctrl+C.

**Gate:** if Wrangler or workerd fails because of the path, stop and report. The likely fix is moving the repo to an ASCII-only path, which is the user's decision.

### Task 2: Shared schemas

**Files:** Create `shared/tsconfig.json`, `shared/src/{index,config,errors}.ts`.

**Produces:**

```ts
// config.ts
export const sizeSchema;        // { id: string; label: string; dimensions: string; priceIls: int >= 0 }
export const pricingSchema;     // { sizes: Size[] (min 1); frames: string[] (min 1); extraFigureFeeIls: int >= 0; maxFiguresPerImage: int 1..20 }
export const contactSchema;     // { phone: string; email: email; whatsappUrl: https URL; turnaroundText: string }
export const siteConfigSchema;  // { pricing; contact; updatedAt: int }
export type SiteConfig = z.infer<typeof siteConfigSchema>;

// errors.ts
export const ERROR_CODES = ['VALIDATION_FAILED', 'NOT_FOUND', 'CONFIG_UNAVAILABLE', 'INTERNAL'] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];
export const apiErrorSchema;    // { error: { code: ErrorCode; message: string; fieldErrors?: Record<string, string> } }
export type ApiError = z.infer<typeof apiErrorSchema>;
```

- [ ] **Step 1:** Write the files. All strings are non-empty. `whatsappUrl` uses `z.url({ protocol: /^https$/ })` so an admin edit can never store a `javascript:` link. `index.ts` re-exports both modules.
- [ ] **Step 2:** Run `npm run typecheck -w shared`. Expected: exit 0.

`calculateItemTotal()` is Phase 1.

### Task 3: Database migrations and seed

**Files:** Create `migrations/0001_init.sql`, `migrations/0002_seed.sql`, `scripts/seed-gallery-from-csv.mjs`.

**Produces:** seven tables; one `site_config` row. All timestamps are unix seconds. Money is integer ILS.

- [ ] **Step 1: `migrations/0001_init.sql`**

```sql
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
```

- [ ] **Step 2: `migrations/0002_seed.sql`** (save as UTF-8). `ON CONFLICT DO NOTHING` makes `db:seed:local` restore a missing row without overwriting edits.

```sql
INSERT INTO site_config (
  id, sizes_json, frames_json, extra_figure_fee_ils, max_figures_per_image,
  business_phone, business_email, whatsapp_url, turnaround_text, updated_at
) VALUES (
  1,
  '[{"id":"small","label":"ציור קטן","dimensions":"13×18 ס״מ","priceIls":100},{"id":"large","label":"ציור גדול","dimensions":"A4","priceIls":150}]',
  '["שחור","לבן","עץ"]',
  50, 5,
  '052-646-6930', 'pencilportrait3030@gmail.com', 'https://wa.me/972526466930', '7–10 ימי עסקים',
  unixepoch()
) ON CONFLICT (id) DO NOTHING;
```

- [ ] **Step 3: `scripts/seed-gallery-from-csv.mjs`** (skeleton)

Usage: `node scripts/seed-gallery-from-csv.mjs <file.csv>`. A header comment documents the columns: `title`, `alt_text`, `drawing_file` (required); `original_file`, `size_label`, `show_in_gallery`, `show_in_carousel`, `sort_order` (optional); file paths are relative to the CSV. It reads the first line (stripping a UTF-8 BOM), exits 1 with usage if no argument, exits 1 naming any missing required column, and otherwise prints `Header OK. Import is not implemented yet.` It uploads and inserts nothing. `shira_site/images.csv` is a link list, not this format.

- [ ] **Step 4: Apply and check**

```powershell
npm run db:migrate:local
```
```powershell
npm run db:seed:local
```
```powershell
npx wrangler d1 execute DB --local --cwd backend --command "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('site_config','orders','order_items','pending_uploads','gallery_items','admin_sessions','rate_limits')"
```
Expected: 7 rows. Wrangler may ask to confirm the migration; answer `y`.

- [ ] **Step 5: Constraints and seed safety**

```powershell
npx wrangler d1 execute DB --local --cwd backend --command "INSERT INTO pending_uploads VALUES ('private-orders/x','image/jpeg',1,'bogus',NULL,0)"
```
Expected: `CHECK constraint failed`.
```powershell
npx wrangler d1 execute DB --local --cwd backend --command "UPDATE site_config SET extra_figure_fee_ils = 60"
```
```powershell
npm run db:seed:local
```
```powershell
npx wrangler d1 execute DB --local --cwd backend --command "SELECT extra_figure_fee_ils, (SELECT COUNT(*) FROM gallery_items) AS gallery FROM site_config"
```
Expected: `60` and `0`. Then set it back with the same `UPDATE` using `50`.

```powershell
Test-Path backend\.wrangler\state
```
```powershell
Test-Path .wrangler\state
```
Expected: `True`, then `False`.

### Task 4: Worker API

**Files:** Replace `backend/src/index.ts`; create `backend/tsconfig.json`, `backend/src/{errors.ts,db/site-config.ts,routes/health.ts,routes/config.ts}`.

**Consumes:** `siteConfigSchema`, `SiteConfig`, `ErrorCode`, `ApiError`.

**Produces:**

```ts
// errors.ts
export class HttpError extends Error {
  constructor(status: ContentfulStatusCode, code: ErrorCode, message: string, fieldErrors?: Record<string, string>);
}
export function registerErrorHandlers(app: Hono<{ Bindings: Env }>): void;

// db/site-config.ts
export async function readSiteConfig(db: D1Database): Promise<SiteConfig>;
```

- [ ] **Step 1:** `tsconfig.json` extends the base and includes `src` plus the generated `worker-configuration.d.ts` (which provides `Env` and runtime types).
- [ ] **Step 2:** `errors.ts`. `onError`: `HttpError` maps to its status and code; Hono `HTTPException` keeps its status; anything else is `console.error`ed and returned as 500 `INTERNAL` with `"Something went wrong"`. `notFound` returns 404 `NOT_FOUND`.
- [ ] **Step 3:** `readSiteConfig` maps columns to `{ pricing, contact, updatedAt }` and validates with `siteConfigSchema`. A missing row, bad JSON or failed validation throws `HttpError(500, 'CONFIG_UNAVAILABLE', 'Configuration unavailable')` after logging the cause.
- [ ] **Step 4:** Routes: `GET /api/health` returns `{ "status": "ok" }`; `GET /api/config` returns the `SiteConfig` with `Cache-Control: no-store`. `index.ts` mounts them on `new Hono<{ Bindings: Env }>().basePath('/api')` and registers the handlers.
- [ ] **Step 5: Verify**

```powershell
npm run typecheck -w backend
```
```powershell
npm run dev -w backend
```
In a second tab:
```powershell
node -e "fetch('http://127.0.0.1:8787/api/config').then(r=>r.json()).then(c=>console.log(JSON.stringify(c,null,2)))"
```
Expected: two sizes (100, 150), three frames, fee 50, max 5, and the four contact values from the seed. (`node` is used because PowerShell 5.1 garbles Hebrew from `Invoke-RestMethod`.)
```powershell
node -e "fetch('http://127.0.0.1:8787/api/nope',{headers:{'Sec-Fetch-Mode':'navigate'}}).then(async r=>console.log(r.status,await r.text()))"
```
Expected: `404 {"error":{"code":"NOT_FOUND",...}}`.
```powershell
npx wrangler d1 execute DB --local --cwd backend --command "DELETE FROM site_config"
```
```powershell
node -e "fetch('http://127.0.0.1:8787/api/config').then(async r=>console.log(r.status,await r.text()))"
```
Expected: `500` with `CONFIG_UNAVAILABLE` and no stack trace.
```powershell
npm run db:seed:local
```
Expected: the config request succeeds again. Stop the dev server.

### Task 5: Frontend shell and full verification

**Files:** Create `frontend/{tsconfig.json,vite.config.ts,index.html}`, `frontend/src/{main.tsx,App.tsx,api.ts,index.css,vite-env.d.ts}`.

**Consumes:** `siteConfigSchema`, `SiteConfig`, `apiErrorSchema`.

**Produces:** `fetchSiteConfig(): Promise<SiteConfig>`.

- [ ] **Step 1:** `vite.config.ts`: React and Tailwind plugins; `server: { port: 5173, strictPort: true, proxy: { '/api': 'http://127.0.0.1:8787' } }`. `tsconfig.json` adds `lib: ["ES2022","DOM","DOM.Iterable"]`, `jsx: "react-jsx"`, `types: ["vite/client"]`.
- [ ] **Step 2:** `index.html` has `<html lang="he" dir="rtl">`; `index.css` is `@import "tailwindcss";`.
- [ ] **Step 3:** `api.ts` parses the response with `siteConfigSchema`. A non-2xx JSON body throws its `error.message`; a non-JSON body or network failure throws a generic message.
- [ ] **Step 4:** `App.tsx` is an unstyled shell with three states: loading, error (`role="alert"`, Hebrew message) and loaded (business name, the sizes with prices, the phone). Prices, dimensions and phone are wrapped in `dir="ltr"` with `tabular-nums`.
- [ ] **Step 5: Verify the whole phase** (TASKS.md Phase 0)

```powershell
npm run db:migrate:local
```
```powershell
npm run db:seed:local
```
```powershell
npm run typecheck
```
```powershell
npm run build
```
Expected: each exits 0; `frontend/dist/index.html` exists and the backend dry run lists the `DB`, `STORAGE` and `ASSETS` bindings.

- [ ] **Step 6: Fresh-clone and browser check**

```powershell
Remove-Item -Recurse -Force frontend\dist, backend\.dev.vars
```
```powershell
npm run dev
```
Expected: both servers start. At `http://localhost:5173` the page is RTL, shows both sizes and the phone, and the console has no errors. `http://localhost:5173/api/config` returns JSON.

- [ ] **Step 7: LAN check** (optional, needs a phone): `npm run dev -w frontend -- --host` next to the backend, then open `http://<PC IPv4>:5173` on the phone. Windows Firewall may prompt; allowing it is the user's choice.

- [ ] **Step 8: Close the phase:** tick Phase 0 in `TASKS.md`, write `docs/HANDOFF.md` (max 15 lines), report `git diff --stat`, raw command output and what was not verified, then stop.
