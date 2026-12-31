# Orders workspace rebuild: calm cards and a portrait deck

> Approved 2026-12-31 as written. The queue card's height also subtracts its sticky offset and a bottom gutter.

## Context

The last redesign squeezed everything into one locked screen. It fits at 1440×900, but breaks on smaller windows and leaves no room to breathe. This rebuild deletes that layout instead of adjusting it: ordinary page scrolling, white cards on a muted background, one portrait at a time.

**Unchanged:** DB, migrations `0001`–`0004`, auth, API contracts (`view` included), router and URL state, unsaved-changes guard, saving logic in `ConfigPage`, `GalleryManager`, all storefront pages.

## What I found

| Reported | Result |
| --- | --- |
| Contact bar covers portraits | **Reproduced.** At 1280×720 the sticky bar is 114px tall and lies over parts of 4 portraits. The detail pane has 915px of content in 598px |
| Right-edge clipping | **Not reproduced for text.** I swept widths 320–1900 in steps of 20 (list and open order) and large text at 1024: nothing passes the visible edge. Two real weaknesses are there, though: the shell uses `overflow: hidden`, so anything that ever is too wide is cut with no way to scroll to it; and queue rows touch the edge of their scroll box, so 5px of the focus ring is cut |
| `BidiInput` | Works, but swaps the field's text on focus and blur. Only the turnaround needs it: it is the one field that holds a range |

**If you still see clipped text after this, please tell me the browser, window width and zoom.** The rebuild removes the mechanism that could hide it, but I cannot claim to have fixed something I did not see.

---

## 1. Deleted

1. The locked shell: `h-dvh`, `overflow-hidden`, `data-workspace`, the `workspace` / `stacked` variants and the scrollbar-gutter exception in `index.css`
2. The sticky contact bar
3. `PhotoReview.tsx`: the 3-column grid, 3-line notes, "עוד" and its measuring code
4. `BidiInput.tsx`, `bidi-input.ts`, `bidi-input.test.ts`
5. Hairlines between queue rows, around the strip, contact and panes; the inline metadata row

---

## 2. `BidiInput`: the cleanest replacement

**Two number fields for the usual form:** `מ־ [7] עד [10] ימי עסקים`. Each field holds one number, so there is nothing to reorder and nothing invisible.

- The stored value stays the same string, `7–10 ימי עסקים`. No API or DB change.
- Leaving the second field empty gives `7 ימי עסקים`.
- **Free text stays possible** through a quiet "כתיבה חופשית" button, for something like "עד שבועיים". It is a plain field with a line below, "כך זה נראה באתר: …", drawn with `BidiText`.
- The number fields are used only when the stored text can be rebuilt from them **exactly**. Any other text opens as free text, so opening the page never counts as a change.
- Pickup becomes an ordinary text field.
- `config-form.ts` keeps removing pasted direction marks before comparing and saving, as you asked last time. That is now one line there instead of its own module.

---

## 3. Files

```
frontend/src/index.css M            remove the variants; add --workspace (muted background) and --card-edge
frontend/src/admin/
  AdminLayout.tsx M                 back to a plain page; min-w-0 audit
  Card.tsx +                        white surface, 24px padding (20px on phones)
  orders/
    OrdersPage.tsx M  Queue.tsx M  SummaryStrip.tsx M  StatusControl.tsx M (spacing only)
    OrderDetail.tsx M               three cards, alerts, disclosure
    PortraitsCard.tsx +             deck + details of the active portrait + Lightbox
    PortraitDeck.tsx +              the stack, stepper and keys
    deck.ts +  deck.test.ts +       which cards show, their offset and scale; pure
    ContactActions.tsx M            two lines
    MoreDetails.tsx +               the closed section
    EmailStatus.tsx M               quiet mails move into MoreDetails
    PaymentIssues.tsx M             sits on its own card, otherwise as now
    PhotoReview.tsx -
  config/
    TurnaroundField.tsx +  turnaround.ts +  turnaround.test.ts +
    ConfigPage.tsx M (one field)    config-form.ts M  config-form.test.ts M
    BidiInput.tsx -  bidi-input.ts -  bidi-input.test.ts -
SPEC.md §6, docs/HANDOFF.md M      docs/plans/phase-5-orders-rebuild.md +
```

---

## 4. Layout

### Rules

- **Background:** `--workspace` `#f0f0f0`, cards `#ffffff`. Dark: `#0b0b0b` and `#1b1b1b`. Separation comes from the background, not lines. In high contrast every card gets a visible border through `--card-edge`.
- **Spacing:** 24px page gutter, 24px between cards, 24px inside them. On phones 16 / 16 / 20.
- **Scrolling:** the page scrolls. The queue is a sticky card with its own scroll, at most the window height, so the list stays reachable beside a long order.
- **Width:** no `overflow: hidden` on any layout container. Grid columns are `minmax(0, 1fr)`; text columns get `min-w-0`. Queue rows are inset 8px, so focus rings show completely.
- **Queue rows:** no lines. Rounded blocks with a hover tint; the selected one has the muted background and a dark edge.

### 1440×900

Main column: 1440 − 15 (scrollbar) − 48 (gutters) − 320 (queue) − 24 (gap) = **1033px**, so **985px** inside a card.

```
nav 64  ·  summary strip 64 (on the background, no lines)
┌ Header & status ─────────────────────────────┐ ┌ Queue 320 ─────┐
│ נועה לוי   SB-2026-8PXEFM ⧉    שולמה…   ₪600   │ │ search          │ 128–276
│ (ממתינה)(בעבודה)(מוכנה)(הושלמה)      (בוטלה)   │ │ pills           │
└──────────────────────────────────────────────┘ │ rows…           │
┌ Portraits ───────────────────────────────────┐ │                 │
│  details of the active one     ▒▒▒┌─────────┐ │ │                 │ 300–724
│  size, frame, figures, price   ▒▒▒│ portrait│ │ │                 │
│  full notes                    ▒▒▒│ 320×320 │ │ │                 │
│  [הורדת המקור]                  ▒▒▒└─────────┘ │ │                 │
│                                   ‹ 1 / 6 ›   │ │                 │
└──────────────────────────────────────────────┘ │                 │
┌ Contact ─────────────────────────────────────┐ │                 │
│ ☎ 052-…      ✉ name@…                         │ │                 │ 748–900
│ [נוסח ▾]   [WhatsApp] [מייל]  העתק הודעה         │ └─────────────────┘
└──────────────────────────────────────────────┘
▸ פרטים נוספים (just below the fold)
```

Contact ends right at the fold when there are no alerts. An open payment issue or failed mail sits between the header and portraits (about 60px each) and pushes the rest down. The page then scrolls; nothing overlaps.

### 390×844

Gutter 16, card padding 20 → **318px** inside a card. Order: back button, header, status (`בוטלה` on its own row), alerts, portrait, stepper, details, contact, disclosure. No peeking cards: at this width they would be too thin to tap. The stepper has 44px buttons.

### Between

- **1280×720:** same two columns; portrait 280px.
- **1024px:** queue 288px. The portraits card is narrower than 672px, so details move under the deck.
- **Below 1024px:** one column; the order replaces the list, as today.

---

## 5. Portrait deck

**Frame:** a square of side `S = clamp(280px, 100dvh − 580px, 480px)`, never wider than the card. That is 320px at 900px height and 480px at 1080px. Square, because portrait and landscape photos then get equal treatment. `object-contain` on a plain neutral background.

**Stack:** card `k` behind the active one is shifted `44px × k` toward the left (reading direction), scaled `1 − 0.06k` around its left edge, with opacity 1 / 0.75 / 0.5 / 0.3. Every visible strip is therefore exactly 44px wide, a full touch target.

**Width:** `S + 44 × min(3, N − 1)`

| Portraits | Peeking | Deck at 1440×900 | Details column | Extra |
| --- | --- | --- | --- | --- |
| 1 | 0 | 320 | 576 (capped) | No stepper |
| 2 | 1 | 364 | 576 (capped) | `1 / 2` |
| 3 | 2 | 408 | 545 | `1 / 3` |
| 6 | 3 | 452 | 501 | `+2` on the last card |
| 20 | 3 | 452 | 501 | `+16` on the last card |

`+N` is `N − 1 − 3`: portraits neither active nor peeking. Only four images are in the page at once, whatever the count.

**Behaviour**

- The order is circular: after the last comes the first. So the stack always looks the same and no arrow is ever dead.
- Click a peeking card, use `‹ ›`, or press the arrow keys while focus is in the deck. Left is next and Right is previous, matching the direction of the stack. Keys do nothing elsewhere, so they never interfere with typing.
- Click the active portrait for the existing Lightbox (full display image, Back closes it). It opens the active one.
- Screen readers hear "תמונה 2 מתוך 6". Peeking cards are skipped by Tab, because the stepper does the same.
- The active portrait is remembered by its id, so a refresh of the links does not jump back to the first. Opening another order starts at 1.
- Cards move in 200ms; reduced-motion settings switch that off.
- The deck uses the thumbnails (up to 640px), which are sharp at these sizes.

**Details column:** size, frame, figures, price, full notes, "הורדת המקור". At least as tall as the frame, so stepping between short notes moves nothing. A very long note makes the card taller. With no note the line is simply absent.

---

## 6. Other cards

- **Header and status:** name 24px bold; number and copy button beside it; payment summary at the far end. Status pills below. `בוטלה` stands at the opposite end of the row.
- **Contact:** line 1 is phone and email with icons. Line 2 is the selector and three actions. The status-aware preselection stays.
- **פרטים נוספים:** a closed `<details>` card with turnaround, pickup, extra-figure price, receipt and mails already sent, one per line, each with its quiet "שלח מייל מחדש".
- **Alerts:** failed mails and open issues as now, each on its own white card with a red edge. Handled issues move into "פרטים נוספים".
- **Skeletons** follow the new card shapes. An empty queue and a missing photo keep their texts.

---

## 7. Tasks

1. **Tests first:** `deck.ts` (`visibleCards(active, count)`, offsets, scale, `+N`, circular steps for 1, 2, 3, 6, 20) and `turnaround.ts` (`parseTurnaround` / `formatTurnaround`: exact round trip, one number, wrong order, texts that must stay free).
2. Delete the patches in section 1. Background, `Card`, layout, strip, queue.
3. Header card, alerts, contact card, disclosure.
4. Deck and portraits card.
5. `TurnaroundField`; adapt `config-form` tests, keeping the "marks are never a change" test.
6. Docs, verification, report. **Stop for approval.**

---

## 8. Verification

```powershell
npm test
```
```powershell
npm run typecheck
```
```powershell
npm run build
```

In the browser, with orders of 1, 2, 3, 6 and 20 portraits (mixed ratios, one 500-character note). Orders of 1, 2, 3 and 6 exist; I will create one with 20 through the local mock flow.

- [ ] Screenshots at 1440×900, 1280×720, 1024×768 and 390×844
- [ ] **Clipping:** widths 320–1920 in the page itself, normal and extra-large text, with a real scrollbar: no element beyond the visible width, no clipped focus ring
- [ ] **Overlap:** no two cards intersect at any of those sizes, before and after scrolling to the end
- [ ] Measured deck widths match the table; every strip and button ≥ 44px
- [ ] Peek click, stepper, both arrow keys, wrap-around; arrows typed in the search field do not move the deck
- [ ] Lightbox opens the active portrait; Back closes it and the deck stays on the same one
- [ ] Payment issue, failed mail, unsaved note, Back, refresh and mobile list position still work
- [ ] Config: `7–10` as two fields; free text; no change reported after opening; the stored string is identical after a round trip; values restored
- [ ] Dark and high contrast; keyboard-only pass through the whole order page (skipped last time)

**Report:** raw `git diff --stat`, files touched, raw output of the three commands, what is unverified.
