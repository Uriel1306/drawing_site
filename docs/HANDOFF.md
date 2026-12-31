# Handoff

- **State:** Phases 0-1 committed (`431de13`). Phase 2 done (2026-12-31), uncommitted. Phase 3 not started; wait for approval.
- **Run:** `npm run dev` -> http://localhost:5173 (see README.md). Tests: `npm test`.
- **Phase 2:** `preparePhoto(file, signal?)` in `frontend/src/images/` -> `{ raw, display, thumb }`. No page uses it yet. Plan: `docs/plans/phase-2-image-pipeline.md`.
- **Schema:** `0001_init.sql` was edited in place. Clones migrated before this need the local reset in README.md.
- **Verified:** tests, typecheck, build; in a browser: EXIF rotation, transparent PNG, thumbnail limit, lazy decoder, cancel, `/api/uploads` accepts the output.
- **Not verified:** decoding a real iPhone `.heic` (needs a sample file), Safari/iOS, any deploy, upload CPU time, real `CF-Connecting-IP`.
- **For Phase 3:** wire uploads, map `ImageError.reason` to Hebrew messages, manual figure stepper.
- **For Phase 4:** claim uploads with `created_at >= now - UPLOAD_GRACE_SECONDS`; decide cleanup of `failed` orders.
- **Open:** old `rate_limits` rows are never purged. One untracked photo folder in the root is the owner's to move; do not commit it.
