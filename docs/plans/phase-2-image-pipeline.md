# Phase 2: client-side image pipeline

Approved 2026-12-31. Product rules: `SPEC.md` §5; contracts for later phases: `SPEC.md` §6–7.

**Scope:** photo preparation in `frontend/src/images/` only. Upload wiring and the manual figure stepper are Phase 3. `order_items` stores only what the customer chose, so unused columns were removed from `0001_init.sql` in place (nothing was deployed). Clones that migrated earlier need the local reset in `README.md`.

## Input → tool → output

| Input | Tool | Output |
| --- | --- | --- |
| `File` | `checkPhotoFile` | `'web'` or `'heic'`, by MIME or extension; otherwise an `ImageError` |
| `Blob`, callback | `withImage` | callback result; the object URL is always revoked in `finally` |
| HEIC the browser cannot open | `decodeHeic`, using `import('heic-to/csp')` | full-size JPEG |
| image, long edge, quality | `renderJpeg` (canvas) | upright JPEG on a white background |
| encoder, ladder, size check | `shrinkToFit` | first JPEG that fits, or `ENCODE_FAILED` |
| `File`, optional `AbortSignal` | `preparePhoto` | `{ raw: File, display: Blob \| null, thumb: Blob }` |

Size limits, MIME types and extensions come from `shared/src/uploads.ts`.

## Edge cases

| Case | Behaviour |
| --- | --- |
| Empty MIME on Windows, or `.HEIC` in capitals | recognised by extension |
| Safari opens HEIC natively | decoder not loaded; a display JPEG is still made |
| Corrupt JPG, or HEIC renamed to `.jpg` | `DECODE_FAILED`; the HEIC decoder is not tried |
| Decoder fails to download | `DECODER_LOAD_FAILED`: retry, not a bad photo |
| Decoder worker crashes or hangs | `DECODE_FAILED` after 60 seconds, queue continues |
| Empty, over 20MB, GIF/AVIF/SVG | rejected before decoding |
| Thumbnail | `< 102399` bytes; long edge 640/480/360/270/200 × quality 0.8/0.65/0.5, at most 15 tries |
| HEIC display | canvas capped at 16,777,216 pixels (iOS), then shrunk to `<= 20MB` |
| Cancelled mid-decode | result discarded, URL revoked, queue continues |

`heic-to` is LGPL-3.0 and stays in its own lazily loaded chunk.

## Verification

`npm test`, `npm run typecheck`, `npm run build`, then a browser run: rotated JPEG, transparent PNG, output accepted by `/api/uploads`, decoder requested only for HEIC. Decoding a real iPhone `.heic` needs a sample file.
