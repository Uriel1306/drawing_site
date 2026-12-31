# Handoff

- **State:** Phases 0-2 committed (`390a103`). Phase 3 done (2026-12-31), uncommitted. Phase 4 not started; wait for approval.
- **Run:** `npm run dev` -> http://localhost:5173 (see README.md). Tests: `npm test`. If styles look stale, restart it.
- **Phase 3:** storefront, cart, order flow, info pages. Plans: `docs/plans/phase-3-storefront.md`, then `phase-3-revise.md` (19 UX, copy and accessibility fixes).
- **Verified:** tests, typecheck (with RTL check), build; in Chromium at 390 and 1440: order, partial failure and retry, 429, reload, dialogs with Back/Escape, two tabs, blocked storage, deep links on Vite and Wrangler; header at 320-1440 px in every text size; grayscale inside open dialogs.
- **Not verified:** real iPhone (keyboard, swipe, safe areas), a real `.heic`, screen readers, any deploy.
- **Owner must:** approve the texts and fill the `[להשלמה: ...]` marks (including the refund rule for a rejected photo), choose a font, confirm permission for the published photos.
- **For Phase 4:** connect `frontend/src/cart/CheckoutCta.tsx`; add `item_notes`; clear the cart after an order; claim uploads with `created_at >= now - UPLOAD_GRACE_SECONDS` (now in `shared/`); decide cleanup of `failed` orders.
- **For Phase 5:** nothing deletes abandoned uploads until the cleanup route exists; do not launch before it. Move the static gallery into D1.
- **Open:** `npm audit` reports `ws` through Wrangler (dev only; the offered fix is a downgrade). Old `rate_limits` rows are never purged.
