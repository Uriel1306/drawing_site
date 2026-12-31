# Project Rules — SHIRA BLACK & WHITE

- **Source of Truth (`SSOT`):** Product contracts, DB schema, and UI/UX rules live in `SPEC.md`. Phase progress lives in `TASKS.md`. System topology lives in `docs/ARCHITECTURE.md`. Session state lives in `docs/HANDOFF.md`. Do not duplicate rules across files.
- **No Unrequested Scope:** Do not add shipping fields/logic, customer accounts, stock placeholder images, or WhatsApp confirmation buttons outside `SPEC.md`.
- **Execution Rhythm:** Work strictly one Phase at a time from `TASKS.md`. Save every approved Plan Mode output under `docs/plans/phase-<N>-<slug>.md` (never rely only on `~/.claude/plans/`). Stop and wait for explicit approval after each Phase.
- **Local-First:** Everything must run locally on Windows 10 via `npm run dev` (`wrangler dev` + local D1/R2) with zero external API keys required.
- **RTL & Accessibility:** Use Tailwind logical properties only (`ms-`, `me-`, `ps-`, `pe-`, `text-start`, `start-`, `end-`). Wrap numbers, `₪` prices, dimensions (`A4`, `13×18`), phones, and emails in `dir="ltr" tabular-nums`. Use the shared `ConfirmDialog` component instead of `window.confirm`.
- **Completion Report & Handoff:** At the end of every Phase:
  1. Run the Phase's verification command.
  2. Update checkboxes in `TASKS.md`.
  3. Overwrite `docs/HANDOFF.md` (max 15 lines).
  4. Return raw `git diff --stat`, raw verification command output, and a brief note on what was not verified.
