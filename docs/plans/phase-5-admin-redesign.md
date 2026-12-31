# Phase 5 redesign: a calmer `/admin`

> Approved 2026-12-31, decisions 1–5 as written. Isolate marks are also removed before comparing for unsaved changes.

## Context

Phase 5 works, but the screens are noisy. Measured at 1440×900 on an order with two portraits: the page is 1412px tall *and* the queue scrolls separately (2536px inside 836px), and the contact section starts at 954px, below the fold. At 390px the same order is 2007px tall. This pass changes layout and copy so an order can be reviewed and answered on one screen.

**Unchanged:** database, migrations `0001`–`0004`, auth, payment and email logic, storefront pages.

## Decisions

1. **One small API addition (you chose this):** optional `view=active|issues` on `GET /api/admin/orders` and `/export.csv`. Without it, both behave exactly as today.
   - `active`: paid and not completed or cancelled, plus any open payment issue.
   - `issues`: open payment issues only.
   - `הכול` sends the existing `include=pending,cancelled`, so unpaid orders appear only there.
2. **A fourth contact option, "הודעה חופשית"** (greeting and order number only). None of your three texts suits an unpaid or cancelled order, so without it something wrong would have to be preselected.
3. **`דורשות בדיקה` = open payment issues + failed mails,** with the split written beside it when both exist ("2 תשלום, 1 מייל"). Otherwise failed mails would vanish from the strip.
4. **Counts for "ממתינות לאישור" and "מוכנות לאיסוף" leave the strip,** as you asked. They remain visible on the order cards.
5. **Thousands separators are admin-only.** The shared `Price` is also used in the shop, which stays untouched.

---

## 1. Sweep

### Bidi

| Where | Problem | Fix |
| --- | --- | --- |
| `Queue.tsx`, card line 2 | `31.12, 2 דיוקנאות`: two numbers touch, so it reads as "2, 31.12" | Count and date at opposite ends of the line, each isolated |
| `ConfigPage.tsx`, turnaround input | Shows `10–7`. **Confirmed live.** An input cannot contain `<bdi>` | Invisible isolate marks while the field is not focused. **Confirmed live** to show `7–10`. Removed on focus and never saved |
| `ConfigPage.tsx`, confirm dialog | `<bdi>` around the whole text still shows `10–7`. **Confirmed live** | `BidiText`; `Ltr` for phone and email |
| `SummaryStrip`, `Queue`, `OrderDetail`, `PhotoReview`, `PaymentIssues` | `₪1600` | New `Money` in `admin/Money.tsx`: `₪1,600` inside `Ltr` |
| Order numbers, times, phones, emails, sizes, turnaround in the order | No hit: already `Ltr` / `BidiText` | – |

### Noise

| Where | Now | After |
| --- | --- | --- |
| Page shell | Page and queue both scroll | Fixed shell, panes scroll |
| Summary | 7 numbers, 2 large buttons | 4 numbers, 2 compact buttons |
| Filters | Dropdown + 2 checkboxes, about 130px | 3 pills, 44px |
| `PhotoReview` | Striped padding behind photos, "ללא הערות", full-width rows | Neutral background, nothing when empty, grid |
| `ContactActions` | 3×3 buttons + 2 outlined links | 1 selector + 3 actions, icon links |
| `EmailStatus` | Two outlined "שלח מייל מחדש" on sent mails | Quiet link; a button only after a failure |
| `PaymentIssues` | Large box with an open textarea | Slim bar, note on demand |
| `OrderDetail` | Order number at the far side; "מה סוכם" as a block | Grouped with the name; one metadata row |
| `UploadPairForm` | 2 required descriptions | 1 optional description |
| `ConfigPage`, phone hint | **Wrong:** claims a WhatsApp link on the site. `whatsappUrl` is shown on no page | Corrected |

---

## 2. Files

```
frontend/src/admin/
  AdminLayout.tsx M        api.ts M (view instead of 3 filters)      Money.tsx +
  orders/  OrdersPage M    Queue M    useQueue M    SummaryStrip M    OrderDetail M
           PhotoReview M   ContactActions M         messages.ts M     EmailStatus M
           PaymentIssues M StatusControl M          StatusMark M      orders.test.ts M
  config/  ConfigPage M    CleanupSection M         config-form.ts M  config-form.test.ts M
           BidiInput.tsx + bidi-input.ts +          bidi-input.test.ts +
  gallery/ UploadPairForm M  GalleryManager M       alts.ts +         alts.test.ts +
frontend/src/ui/icons.tsx M (phone, mail, copy: additions only)
frontend/src/ui/TextField.tsx M (optional `hint`, tied to the field with aria-describedby)
frontend/src/index.css M (`workspace` variant; no scrollbar gutter while the shell is locked)
shared/src/admin.ts M    backend/src/services/admin-orders.ts M    backend/src/routes/admin/orders.ts M
tests/admin-orders.test.ts M
SPEC.md §6, docs/HANDOFF.md M    docs/plans/phase-5-admin-redesign.md +
```

---

## 3. Before and after

### Orders, 1440×900

```
┌ nav 64 ───────────────────────────────────────────────────────────────────────┐
│ חדשות 12   בעבודה 3   דורשות בדיקה 2   הכנסות ₪1,600        [רענון] [ייצוא ל־Excel] │ 56
├──────────────────────────────────────────────────┬────────────────────────────┤
│ נועה לוי   SB-2026-8PXEFM ⧉   שולמה 31.12, ₪200    │ [חיפוש…                  ] │
│ (ממתינה)(בעבודה)(מוכנה)(הושלמה)  │  (בוטלה)       │ (פעילות)(בעיות תשלום)(הכול) │
│ ┌────┐ קטן 13×18  ┌────┐ …        ┌────┐ …        │ נועה לוי              ₪200 │
│ │    │ שחור, 1    │    │          │    │          │ 2 דיוקנאות            31.12│
│ └────┘ הערה…      └────┘          └────┘          │ ▫ חדשה                     │
│ זמן הכנה 7–10…  איסוף חולון  מייל נשלח · שלח מחדש  │ …                          │
│ ☎ 052-…  ✉ …   [נוסח ▾] [WhatsApp][מייל][העתק]     │ (only this column scrolls) │
└──────────────────────────────────────────────────┴────────────────────────────┘
```

- **Shell:** full viewport height, inner scrolling only. It applies from 1024px wide *and* 512px high (`workspace` variant). On shorter windows or at high browser zoom the page scrolls normally, so nothing becomes unreachable.
- **Queue:** search and pills stay put, the list scrolls. A card is two lines plus one status line. Alerts share the status line as short red text instead of boxes. The collapse button and its saved choice stay.
- **Search inside a pill:** when nothing matches under `פעילות` or `בעיות תשלום`, the empty state offers "חיפוש בכל ההזמנות" beside "נקה חיפוש וסינון". Otherwise a completed order would look lost.
- **Header:** name, order number and a copy button (44px target, small icon) sit together.
- **Status:** four flow pills, then a divider and `בוטלה` in muted red. On phones it gets its own row. Confirmation dialogs are unchanged.
- **Portraits:** grid of 1, 2 or 3 columns by pane width. 120px thumbnail on a plain surface, facts beside it, notes shortened to 3 lines with "עוד". Lightbox and "הורדת המקור" stay; the Lightbox shows full notes.
- **Contact:** phone and email as icon links; one labelled `<select>` for the text; `WhatsApp`, `מייל`, `העתק הודעה`. On desktop the bar sticks to the bottom of the pane, so it is visible with any number of portraits.
- **Preselected text**, reset when the status changes:

| Order | Text |
| --- | --- |
| Paid, `new` | ההזמנה התקבלה |
| Paid, `awaiting_approval` | בקשה לתמונה אחרת |
| Paid, `ready_for_pickup` | מוכן לאיסוף |
| Unpaid, cancelled, `in_progress`, `completed` | הודעה חופשית |

- **Payment issue:** one-line bar with reason, amount and "סמן כטופל". The button (`aria-expanded`) opens the note, "שמירה" and "ביטול". Handled issues become a closed "תשלום שטופל" line; date, reference and note stay inside.
- **Mails:** sent mails are part of the metadata row with a quiet "שלח מייל מחדש" link (same confirmation). A failed mail moves to the top as an alert with a real button.

### Config

One `max-w-3xl` column with two titled groups.

- **Pricing:** three price fields side by side from 640px. Under them a live line, for example "ציור קטן + דמות נוספת = ₪150", from `calculateItemTotal()` and the typed values. Hidden while a value is invalid or max figures is 1.
- **Range hints:** price "1 עד 100,000 ₪", extra figure "0 עד 100,000 ₪", figures "1 עד 20". A test checks them against `configUpdateSchema`, so they cannot drift.
- **Where each detail appears** (checked in the code):

| Field | Helper line says |
| --- | --- |
| Phone | Bottom of every page, information pages, customer mails |
| Email | Same, and it receives the mail about each new order |
| Turnaround | Home, FAQ, order, checkout, terms, customer mails |
| Pickup | Same pages, both mails, and that every visitor can see it |

- **Footer bar:** one bar across both groups, sticking to the bottom: "אין שינויים" or "2 שינויים שלא נשמרו", and "שמירת השינויים". Messages appear in it.
- **Maintenance:** a closed `<details>` titled "תחזוקה" at the end.

### Gallery

- Two photo pickers and one optional field, "מה רואים בתמונה?", with the example "כלב חום בדשא".
- `describePair(text)` returns `צילום מקורי של …` and `דיוקן בעיפרון של …`; blank gives `צילום מקורי` and `דיוקן בעיפרון`. A leading "צילום של" or "ציור של" is dropped, so it is not repeated. The length limit leaves room for the prefix (200 in total).
- The hint says the text is read to people who cannot see the picture. A blank one is allowed but tells them nothing about the subject.
- The list shows one description per pair. The 8 existing pairs keep their texts.

---

## 4. Edge cases

| Case | Behaviour |
| --- | --- |
| 3 portraits | One row |
| 4–6 portraits | Two rows; should still fit at 1440×900 without an alert bar |
| 7–20 portraits | Detail pane scrolls; contact bar stays visible |
| Missing photo | Plain tile "הקובץ אינו זמין", same size |
| 500-character note | 3 lines + "עוד"; line breaks kept; long words wrap |
| Long name or email | Wraps or truncates; the order number never breaks |
| 390px | Order: header, status, alerts, portraits (1 column), contact, metadata. Normal page scroll, contact bar not sticky, no sideways scroll |
| Extra-large text setting | Pills and strip wrap; the shell falls back to page scroll when too short |
| Queue empty, failed, loading | As today, with skeletons matched to the new card height |
| Open note, then another order or Back | Unsaved-changes prompt, as today; "ביטול" clears the note |
| Switching orders | Detail pane returns to its top; queue keeps its position |
| Session expires while typing in an isolated field | Text kept; marks never reach the server |
| Refresh | Selected order stays (URL); search and pill reset, as today |

---

## 5. Tasks

1. **API `view`:** tests first (`active`, `issues`, combined with search and paging, export, unknown value is 400, no `view` unchanged). Then `orderFiltersSchema` and `filterSql()`.
2. **Pure logic, tests first:** `defaultMessage(order)`, the fourth text, `describePair()`, `addIsolates()` / `stripIsolates()`, range hints, price preview, `Money`.
3. **Shell, strip, queue.**
4. **Order detail:** header, status, portraits, contact, issue bar, mails, metadata.
5. **Config, then gallery.**
6. **Docs:** `SPEC.md` §6, `HANDOFF.md`. Then verification and report. **Stop for approval.**

---

## 6. Verification

```powershell
npm test
```
```powershell
npm run typecheck
```
```powershell
npm run build
```

In the browser against `npm run dev`:

- [ ] **1440×900:** `document.documentElement.scrollHeight` equals the viewport. With 1, 3 and 6 portraits, header, status, all portraits and contact are visible without scrolling
- [ ] **390×844:** no sideways scroll on all three pages; every target ≥ 44px; order page clearly shorter than 2007px
- [ ] 1024×500: falls back to page scroll, everything reachable
- [ ] `7–10` reads correctly in the config input, the confirm dialog and the order; after a save, the stored value has no isolate marks
- [ ] Each pill, the search fallback, and an export under each pill
- [ ] Preselected text for unpaid, new, waiting, ready and completed orders; links open the right text; copy works
- [ ] Issue bar: open, cancel, save; unsaved prompt; failed-mail alert and resend
- [ ] Upload with and without a description; check both saved alt texts, then delete the test pair
- [ ] Back, Lightbox, refresh on an open order, collapsed queue, dark and high-contrast themes, keyboard-only pass
- [ ] Focus lands on the list heading after deleting a pair (not rechecked last time)

Test orders are created through the local mock flow. Existing local orders, prices and gallery pairs are left or put back as they were.

**Report:** raw `git diff --stat`, raw output of the three commands, and what was not verified. Note that Phase 5 itself is still uncommitted, so the diff will contain both; I will also list the files this redesign touched.
