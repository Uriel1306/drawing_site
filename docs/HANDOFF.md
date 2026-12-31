# Handoff

- **State:** Phase 0 done (2026-12-31), uncommitted. Phase 1 not started; wait for approval.
- **Run:** `npm run dev` -> http://localhost:5173 (see README.md).
- **Verified:** migrate, seed, typecheck, build, `/api/config`, `/api/nope` 404, missing-config 500, browser render.
- **Not verified:** LAN phone access, a clone in a new folder with fresh `npm install`, any deploy.
- **Note:** Hebrew/space project path works with Wrangler 4.177.0.
- **Boundaries:** `scripts/check-boundaries.mjs` runs in `npm run typecheck`.
- **Open:** `npm audit` reports high severity `ws` advisories under Wrangler (dev tooling).
- **Next:** Phase 1 (shared pricing, uploads, HMAC media, cleanup function; adds Vitest).
