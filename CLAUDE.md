# Project Rules — SHIRA BLACK & WHITE

- **Source of Truth (`SSOT`):** Product contracts, DB schema, and UI/UX rules live in `SPEC.md`. Phase progress lives in `TASKS.md`. System topology lives in `docs/ARCHITECTURE.md`. Session state lives in `docs/HANDOFF.md`. Do not duplicate rules across files.
- **Monorepo Boundaries:** Enforce strict separation between `frontend/` (React + Vite + Tailwind RTL + client-side image pipeline), `backend/` (Hono Cloudflare Worker + D1 + R2), and `shared/` (pure `calculateItemTotal()`, shared types & validation schemas). Never leak Worker/D1/R2 imports into `frontend/` or browser/React imports into `backend/`.
- **No Unrequested Scope:** Do not add shipping fields/logic, customer accounts, stock placeholder images, or WhatsApp confirmation buttons outside `SPEC.md`.
- **Execution Rhythm:** Work strictly one Phase at a time from `TASKS.md`. Save every approved Plan Mode output under `docs/plans/phase-<N>-<slug>.md` (never rely only on `~/.claude/plans/`). Stop and wait for explicit approval after each Phase.
- **Local-First & Windows 10 Guardrails:**
  - `npm run dev` must run cleanly on Windows 10 with zero external API keys: Vite dev server proxies `/api/*` (and `/media/*` if served by Worker) to local `wrangler dev` (`http://127.0.0.1:8787`) with local D1/R2; production build outputs `frontend/dist` served by the single Worker's Static Assets binding with SPA fallback.
  - Never use Unix-only shell syntax (`rm -rf`, `cp`, `FOO=bar cmd`, `&` backgrounding) in `package.json` scripts; use cross-platform Node `.mjs` orchestration/scripts or `concurrently` / native CLI flags.
  - `backend/` runs on Cloudflare V8 isolates: use Web Standards ONLY (`crypto.subtle`, `Uint8Array`, Web Streams) — never import Node `fs`, `path`, or `node:crypto` inside Worker code (Node APIs are allowed ONLY in root `scripts/*.mjs` CLI tools).
- **Skill & Tool Routing by Phase:** Load only relevant skills/MCPs per phase to keep context lean:
  - Architecture & Phases 0–1: `cloudflare`, `wrangler` (do not load UI/design skills).
  - Phase 2 (HEIC + image pipeline): `vercel-react-best-practices` + `playwright` MCP (console, memory & upload verification).
  - Phase 3 (Storefront UI, RTL, `ConfirmDialog`): `frontend-design`, `web-design-guidelines`, `vercel-composition-patterns`, `vercel-react-best-practices` + `playwright` MCP (`390px` & `1440px`).
  - Phase 4 (Checkout, Webhook, Adapters): `cloudflare`, `vercel-react-best-practices` + `playwright` MCP.
  - Phase 5 (`/admin` 3 pages: `orders`, `config`, `gallery`): `cloudflare`, `frontend-design`, `vercel-composition-patterns`, `web-design-guidelines` + `playwright` MCP.
- **RTL & Accessibility:** Use Tailwind logical properties only (`ms-`, `me-`, `ps-`, `pe-`, `text-start`, `start-`, `end-`). Wrap numbers, `₪` prices, dimensions (`A4`, `13×18`), phones, order IDs, and emails in `dir="ltr" tabular-nums`. Always use the shared accessible `ConfirmDialog` instead of `window.confirm`.
- **Completion Report & Handoff:** At the end of every Phase:
  1. Run the Phase's verification command.
  2. Update checkboxes in `TASKS.md`.
  3. Overwrite `docs/HANDOFF.md` (max 15 lines).
  4. Return raw `git diff --stat`, raw verification command output, and a brief note on what was not verified.
