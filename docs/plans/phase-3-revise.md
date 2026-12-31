# Phase 3 revise: UX, copy and accessibility (19 items)

Approved 2026-12-31. Follows `phase-3-storefront.md`. No changes to `backend/`, `shared/` or `CheckoutCta.tsx`; no new packages.

## Sweep

| Class | Hits | Non-hits |
| --- | --- | --- |
| Cropping | `PairImages`, `HomePage` hero, `CartItemRow`, `PhotoField` | `Lightbox` is already `object-contain` |
| Gallery names | 8 titles in `content/gallery.ts`, shown in the gallery and Lightbox; guesses in some `alt` texts | `gallery.generated.json` |
| Figure wording | `OrderForm`, `faq.ts`, `TermsPage`, `PrivacyPage`, `CartItemRow` | – |
| Navigation | no "בית" on desktop; no `aria-current` in the footer | header `NavLink`s set `aria-current` |
| Photo inspection | missing on `/order`; FAQ and terms did not say "after payment" | – |
| Turnaround and prices | – | always from config |
| `index.html` | English-only title; favicon invisible on dark tabs | `lang`, `dir`, description |
| FAQ rows | – | `<summary>` is clickable across the full width |

## Decisions

1. Figure count: "כמה דמויות מופיעות בתמונה?" with the hint "ספרו רק את מי שתרצו שאצייר", so nobody pays for passers-by.
2. Mobile header: brand name on two lines; the order button is in the hero, the sticky bar and the menu.
3. `/order` preview shows the whole photo (`object-contain`); every other crop is centred.
4. Carousel shows the visible range (`1–2 / 8`, `1 / 8`) in `<bdi dir="ltr">`; arrows move by one view.
5. What happens when no replacement photo is found is the owner's decision: `[להשלמה: …]` in the terms.
6. `/accessibility` is a draft and claims no conformance level.

## Contracts

| Input | Tool | Output |
| --- | --- | --- |
| stored JSON | `parsePreferences` | valid preferences, or the defaults |
| preferences | `applyPreferences` | `data-*` attributes on `<html>`; the inline script in `index.html` sets the same ones before first paint |
| frame label from config | `frameSwatch` | colour, or null for the neutral tile |
| slide and track edges | `visibleRange` | first and last slide that are mostly in view |

- The hero pair is limited through its **width**, computed from the viewport height, so its aspect ratios never change.
- Grayscale is set on `<html>` and on `<dialog>`: a modal is painted in the top layer.
- The mobile order bar is `sticky` at the end of `<main>`, so it can never cover the footer.
