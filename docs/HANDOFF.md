# Handoff

- **State:** Phases 0-4 committed (`767dff6`). Phase 5, its UI redesign and the orders workspace rebuild done (2026-12-31), uncommitted on `main`. Next: Pre-Launch, not planned yet; wait for approval.
- **Run:** once `npm run db:migrate:local` (for `0004`) and `npm run gallery:import`, then `npm run dev` -> http://localhost:5173, admin at `/admin` (see README.md).
- **Phase 5:** login, orders workspace, config editor, gallery in D1/R2. Plans: `docs/plans/phase-5-admin.md`, `phase-5-admin-redesign.md`, `phase-5-orders-rebuild.md` (current orders layout); contracts: `docs/ARCHITECTURE.md` §5.
- **Verified:** tests, typecheck, build; login on local workerd; in Chromium at 390px and 1440px: order review, status, mail resend, payment issue, expired session, unsaved text, config conflict, gallery upload/move/delete, Back with every overlay.
- **Not verified:** login CPU on a real Workers plan, the `Secure` cookie and `_headers` in production, remote gallery import, Safari (JPEG fallback), real iPhone, `.heic`, screen readers, the CSV in Excel itself.
- **Launch gates:** `TASKS.md` Phases 4-5: cron has run, login tested on the real plan, real admin secrets, real payment and email adapters.
- **Owner, before launch:** payment and email providers, refund rule, how long files of paid orders are kept, texts marked `[להשלמה: ...]`, font choice, permission for the published photos, final pickup address (public on the site).
- **Watch out:** on Windows, Node's `rmSync(recursive)` silently does nothing under this folder's Hebrew path; use `scripts/lib/empty-dir.mjs`.
- **Open:** `npm audit` reports `ws` through Wrangler (dev only; the offered fix is a downgrade).
