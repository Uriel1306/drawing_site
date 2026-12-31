# Handoff

- **State:** Phases 0-3 committed (`a3642b1`). Phase 4 done (2026-12-31), uncommitted. Phase 5 not started; wait for approval.
- **Run:** `npm run db:migrate:local` once for `0003`, then `npm run dev` -> http://localhost:5173 (see README.md). Tests: `npm test`.
- **Phase 4:** orders, checkout, mock payment, emails, hourly job. Plan: `docs/plans/phase-4-orders-payments.md`; contracts: `docs/ARCHITECTURE.md` §3-4.
- **Verified:** tests, typecheck, build; on local D1/R2: every payment outcome, cancel-vs-paid races both ways, one-sided mail failure and retry, lost callback found by cron; in Chromium: checkout, price change, 40s wait, closed tab, flagged payment.
- **Not verified:** a real payment or email provider, inline images in Gmail/Outlook, cron in production, real iPhone, a real `.heic`, screen readers, any deploy.
- **Launch gate:** the hourly job must have run in production. A real `PaymentAdapter` and `EmailAdapter` must exist; without them ordering is refused.
- **Owner, before launch:** payment provider (and receipts), email provider with a sending domain, refund rule for a rejected photo, how long files of paid orders are kept, missing texts marked `[להשלמה: ...]`, font choice, permission for the published photos.
- **For Phase 5:** show `payment_issue` and failed `order_emails`; reuse `toWhatsAppNumber()` from `shared/`; the gallery moves to D1/R2 as its only source (`docs/ARCHITECTURE.md` §5).
- **Open:** `npm audit` reports `ws` through Wrangler (dev only; the offered fix is a downgrade).
