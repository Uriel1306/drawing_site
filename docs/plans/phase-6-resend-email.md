# Phase 6: Resend email adapter

## Context

Orders currently mail only through `ConsoleEmailAdapter`, which is refused outside local. A real email adapter is a launch gate (`docs/HANDOFF.md`). This plan adds `ResendEmailAdapter` over native `fetch`, and closes the retry, lease and idempotency gaps a real provider exposes. No npm packages, migrations, frontend, auth or payment-logic changes. No commits.

Baseline: `npm test` = 561 passed.

## Sweep

| # | Question | Result | Evidence |
|---|---|---|---|
| 1 | `replyTo`, `text`, `idempotencyKey` in the adapter input | **Partial hit** | `replyTo` and `text` exist; `idempotencyKey` is missing (`email/adapter.ts:10`) |
| 2 | Independent customer/studio tracking | **Mostly fine, one hit** | One row, claim and `try/catch` each. But `Promise.all` (`order-emails.ts:135`) rejects early if a D1 write fails, so `waitUntil` may end while the other mail is in flight. In the cron loop (`:147`) the same fault skips every remaining mail |
| 3 | `await` / `waitUntil` | **Mostly fine, one hit** | Webhook uses `waitUntil`; cron awaits. Admin resend (`routes/admin/orders.ts:49`) is awaited only, so closing the tab can cut it off. A cut-off row is not stuck: the cron takes it again after the 5-minute lease |
| 4 | Atomic claim, sequential cron | **Claim and order fine, two hits** | Conditional `UPDATE` with lease; sequential loop. But the lease is computed from the *start* of the run: 50 mails at up to 10s each outlast 5 minutes, so late claims are born expired. And nothing stops the run on `429` |
| 5 | Retryable vs. permanent errors | **Hit** | Every failure retries after 30 minutes; no `retry-after` |
| 6 | Parser crash, unbounded body, secret leak | **No current hit** (no HTTP yet) | `last_error` is cut to 500. New risk: a key with a stray newline makes `fetch` throw an error that quotes the `Authorization` value |
| 7 | Templates | **Hits** | Inline CSS and plain text are fine. `dir="rtl"` is on `<html>`/`<body>` only and `lang` on `<html>` only; the inner wrapper has neither. Numbers use `<bdi dir="ltr">`, not `<span dir="ltr">` |

**Found beyond the list**

- **Retries would send a different body under the same key.** The photo link expiry is `now + 14 days` (`order-emails.ts:65`), so it changes every attempt. Resend answers same key + different body with `409 invalid_idempotent_request`. The body must be deterministic.
- **Resend requires a `User-Agent`** and returns `403` without one. Workers `fetch` does not add one.
- **One `409` is temporary:** `concurrent_idempotent_requests` means the first request is still running, and Resend documents it as safe to retry.

## Decisions (approved 2027-01-01)

1. **Customer `reply_to` uses the order's snapshot of the `site_config` contact email**, as today, not the live row. A live value could change between retries (causing the `409` above) and could differ from the address printed in the mail.
2. **`409`:** permanent for everything except `concurrent_idempotent_requests`.
3. **`@resend.dev` is blocked only when `ENVIRONMENT=production`** (changed on approval: a remote staging site is planned before a domain is bought).
4. **Missing or invalid Resend env sends nothing and is permanent** (changed on approval), like a `401`/`403` from Resend: after fixing the settings, each affected mail needs a manual resend.
5. **Retried links expire 14 days after payment**, so a mail delivered on a late retry has up to a day less. Manual resends get a full 14 days from the click.

## Data flow

```
webhook (waitUntil) | hourly cron (sequential) | admin resend (await + waitUntil)
  -> deliverEmail: atomic claim ... RETURNING attempts, sent_at
  -> buildMessage: deterministic body + idempotencyKey
  -> emailAdapter(env): checks env -> ResendEmailAdapter.send
       POST https://api.resend.com/emails, 10s timeout, redirect: 'manual'
  -> 2xx            sent
     retryable      failed, next_retry_at = now + max(30 min, retry-after)
     permanent      failed, next_retry_at = far future; admin can still resend
```

**Idempotency key**, ASCII, built in `deliverEmail`:

- Automatic: `<orderId>/<recipient>/auto-<sent_at or 0>`. Stable across retries.
- Manual: `<orderId>/<recipient>/manual-<attempts>`. Fresh on each claimed click, because the claim increments `attempts`.

`sent_at` survives a later failure. So if a resend of an already delivered mail fails, the cron retry uses a new key instead of receiving the original "success" back and sending nothing. Automatic retries stop 24h after payment, which fits Resend's 24h key lifetime.

**Known limit without a migration:** the manual key is not stored. If a manual resend times out but Resend had accepted it, the cron retry can send one extra copy. This is within the documented at-least-once behaviour.

## Changes

**`backend/src/email/adapter.ts`**
- Add `idempotencyKey: string` to `EmailMessage`.
- Add `EmailSendError extends Error` with `retryable`, `rateLimited`, `retryAfterSeconds`.

**`backend/src/email/resend-adapter.ts`** (new)
- Headers: `Authorization`, `Content-Type`, `User-Agent`, `Idempotency-Key`.
- Body: `from`, `to`, `subject`, `html`, `text`, `reply_to`, and `attachments` with `content` (base64), `filename` (`photo-1.jpg`), `content_type`, `content_id`.
- `reply_to`: trimmed, checked with `z.email()`, omitted if empty or invalid.
- 2xx is success without parsing; the unread body is cancelled, and a cancel error is ignored.
- Errors: `res.text()` guarded, `JSON.parse` guarded, API key redacted, then cut to 300 characters. Message form: `Resend 403 validation_error: ...`.
- Thrown `fetch` errors become a fixed `Resend timeout` or `Resend network error`. The original error is never stored, logged or attached as `cause`.
- Retryable: network, timeout, `429`, `5xx`, `409 concurrent_idempotent_requests`. Everything else is permanent.
- `retry-after`: whole seconds, capped at 24h; anything else is ignored.

**`backend/src/lib/base64.ts`** (new): `toBase64`, moved out of `console-adapter.ts` and used by both adapters.

**`backend/src/config/env.ts`**
- Add the `resend` branch; `console` stays local only; unknown values still throw.
- Trim both values. Reject a key containing whitespace or non-ASCII. Errors name the variable, never its value.
- Take the address out of `Name <a@b>` before checking it: a plain `endsWith('@resend.dev')` misses `Shira <x@resend.dev>`. Compare case-insensitively.
- Read the two variables through a local optional type. `wrangler types` generates `Env` from `.dev.vars`, so with commented placeholders a fresh clone would otherwise fail typecheck.

**`backend/src/services/order-emails.ts`**
- Claim with `RETURNING attempts, sent_at`; build the key from it.
- Link expiry: `paid_at + 14 days` for automatic sends, `now + 14 days` for manual.
- Return `'skipped' | 'sent' | 'failed' | 'rate_limited'` instead of a boolean.
- `deliverOrderEmails`: `Promise.allSettled`, logging rejections.
- `deliverDueEmails`: advance `now` by elapsed time for each mail so leases are real; catch and log per mail; stop the run on `429`. Unsent mails are unclaimed and go out next hour.

**`backend/src/routes/admin/orders.ts`**: also pass the send to `waitUntil`; adapt to the new return value. Same API responses.

**`backend/src/email/order-templates.ts`**: `dir="rtl" lang="he"` plus font, size, line height and colour on the inner wrapper; `<span dir="ltr">` instead of `<bdi>`.

**`backend/.dev.vars.example`**: commented `# RESEND_API_KEY=` and `# EMAIL_FROM=`, with one line on `EMAIL_ADAPTER=resend`.

**Docs**: copy this plan to `docs/plans/phase-6-resend-email.md`; update `docs/ARCHITECTURE.md` (retry rules, env), `SPEC.md` §2 (Resend chosen), `TASKS.md` (Phase 6 and its launch gate), `docs/HANDOFF.md` (max 15 lines).

## Tests (written first)

`tests/resend-adapter.test.ts` (new, mocked `fetch`):
- Success: exact URL, headers, body, attachment fields.
- `reply_to` trimmed; omitted when empty or invalid.
- `400/401/403/404/422` permanent; `409` mismatch permanent, `409` concurrent retryable.
- `429` with valid, missing and nonsense `retry-after`.
- `502` HTML body: no crash, cut to 300.
- Timeout and network error: retryable, generic text.
- Key absent from every error, including when the response or the thrown error echoes it.
- Factory: each variable missing, malformed key, `@resend.dev` blocked in production (plain, display-name, upper case) and allowed in local and staging, `console` refused in production.

`tests/order-emails.test.ts` (extended):
- `reply_to` for both recipients.
- `403` on one mail: the other is `sent`, and the cron never retries the failed one.
- `5xx`, then retry an hour later: same key and byte-identical body.
- Manual resend: new key each time; a failed resend of a delivered mail retries under a key other than the original.
- Long `retry-after` honoured; `429` stops the run with the rest unclaimed.
- A slow run still gives a full lease; a D1 fault on one mail does not stop the others.
- Existing `<bdi>` assertions become `<span>`; the wrapper has `dir` and `lang`.

`tests/admin-orders.test.ts`: the resend is registered with `waitUntil`; a permanent failure can be resent.

## Verification

```powershell
npm test
```
```powershell
npm run typecheck
```
```powershell
npm run build
```

Then `git diff --stat`, and a check that `package.json`, the lockfile, `migrations/` and `frontend/` are unchanged.

**Not covered by this:** a real send. Your `backend/.dev.vars` already has entries for `RESEND_API_KEY` and `EMAIL_FROM`; I listed names only and did not read the values. A live check (inbox, inline photo, RTL in Gmail and Outlook, reply address) is yours to run after approval, with a verified sender domain. It also settles `content_type`, which Resend's docs mention in prose but do not show in a REST example.

Sources: [errors](https://resend.com/docs/api-reference/errors), [idempotency keys](https://resend.com/docs/dashboard/emails/idempotency-keys), [send email](https://resend.com/docs/api-reference/emails/send-email), [rate limits](https://resend.com/docs/api-reference/rate-limit), [introduction](https://resend.com/docs/api-reference/introduction), [inline images](https://resend.com/docs/dashboard/emails/embed-inline-images).
