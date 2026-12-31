# Handoff

- **State:** Phase 0 committed (`086b482`). Phase 1 done (2026-12-31), uncommitted. Phase 2 not started; wait for approval.
- **Run:** `npm run dev` -> http://localhost:5173 (see README.md). Tests: `npm test`.
- **Phase 1:** `POST /api/uploads`, `/api/media/{private,public}/*`, `cleanupOrphans()` (no route until Phase 5).
- **Verified:** tests, typecheck, build; uploads (20MB ok, 21MB 413) and media on local Worker; cleanup on real local D1/R2.
- **Not verified:** any deploy, upload CPU time on the chosen plan, real `CF-Connecting-IP`, real iPhone HEIC.
- **For Phase 4:** claim uploads with `created_at >= now - UPLOAD_GRACE_SECONDS`; decide cleanup of `failed` orders.
- **Open:** old `rate_limits` rows are never purged; `npm audit` reports `ws` advisories under Wrangler.
- **Next:** Phase 2 (client-side HEIC + MediaPipe).
