# Design Document: certificate-reader

## Overview

The reader has three layers, kept apart so that the logic can be tested in Node:

1. **OCR (`src/ocr/`)**: the official PaddleOCR.js SDK in a Web Worker. Model archives come from our own origin, are checked against SHA-256 values in a registry, and become `OcrLine[]` through a pure adapter.
2. **Field locating (`src/core/certificate/`)**: pure TypeScript. It finds the printed labels of the form among the OCR lines and collects the handwriting beside or below each label into 12 `FieldSuggestion`s. It also re-reads a box, accepts typed text, and parses dates and ages. No AI, no guessing: every output word is a word of some input line.
3. **Screen (`src/ui/`, copy in `src/content/certificate-reader.ts`)**: pick an image, follow the progress, see the image beside the fields, fix any field by drawing a box or typing, and read glossary notes under the two cause fields.

Contract: #[[file:kickoff/acceptance/05-certificate-reader.md]]. The phrase lists, thresholds and rule order are copied from it without change.

**Revision 05b** (#[[file:kickoff/acceptance/05b-reader-tuning.md]]) replaces the field-locating rules, the phrase lists and the engine backend after a measurement on 20 real scans. The section "Revision 05b" below is the current design of field locating and of the engine; the Step 05 algorithm sections are kept, marked as replaced, so the history stays readable.

## Architecture

```mermaid
flowchart LR
  subgraph Browser main thread
    UI[src/ui<br/>CertificateReader] -->|lazy import| ENG[src/ocr/engine.ts<br/>createOcrEngine]
    UI --> CORE[src/core/certificate<br/>locateFields, applyBoxReading, ...]
    UI --> GLOSS[src/core/glossary<br/>findTermsInText]
    UI --> COPY[src/content/certificate-reader.ts]
    ENG --> REG[src/ocr/models.ts<br/>registry: files, bytes, sha256]
    ENG --> ADP[src/ocr/adapter.ts<br/>toOcrLines]
    ENG -->|fetch + progress + crypto.subtle| MODELS[(/models/*.tar)]
  end
  ENG -->|worker: true| W[SDK worker<br/>OpenCV.js + ONNX Runtime Web 1.24.3]
  W -->|wasmPaths| ORT[(/ort/*.mjs, *.wasm)]
  W -->|blob: URLs of verified archives| MODELS
  FETCH[scripts/fetch-models.mjs] -->|upstream bcebos| MODELS
  COPYORT[scripts/copy-ort-assets.mjs] -->|node_modules/onnxruntime-web/dist| ORT
```

| Path | Contents |
|---|---|
| `src/core/certificate/types.ts` | `Point`, `OcrLine`, `Box`, `FieldKey`, `FieldSource`, `FieldSuggestion`, `CertificateFields`. |
| `src/core/certificate/phrases.ts` | `FIELD_KEYS`, `REVIEW_THRESHOLD`, `FIELD_LABELS`, `STOP_LABELS`, `PRINTED_FILLERS`, `RIGHT_COLUMN_MARKERS`, `DATE_AGE_WORDS`, `MULTILINE_FIELDS` (exact contract lists, frozen). |
| `src/core/certificate/geometry.ts` | `polyToBox`, `unionBoxes`, `boxFromDrag`, `cropRect`, `orderLines` and the row-grouping rule it shares with field locating. |
| `src/core/certificate/tokens.ts` | `normalizeLabelToken`, sideways lines, tokenizing lines (05b splits) with proportional token boxes, page line height, bounded Levenshtein and word matching. |
| `src/core/certificate/labels.ts` | Phrase matching (one-line, two-line), item markers, bare BIRTHPLACE reassignment, label choice, right-column markers. |
| `src/core/certificate/locate.ts` | `locateFields`: `h`, `stopX`, beside walk, below walk, keep test, cleaning. |
| `src/core/certificate/real-forms.test.ts` | The locator on the 20 real OCR fixtures in `eval/ocr/pp-ocrv5-mobile-en/` (read with `node:fs`). |
| `src/core/certificate/edit.ts` | `applyBoxReading`, `applyTypedText`. |
| `src/core/certificate/parse.ts` | `parseCertificateDate`, `parseAge`. |
| `src/core/certificate/index.ts` | Public API (plus `MODULE_NAME`). |
| `src/ocr/models.ts` | Pure-data registry of the four variants and seven archives. |
| `src/ocr/adapter.ts` | `toOcrLines`. |
| `src/ocr/engine.ts` | `createOcrEngine` (browser only; never imported by Node tests). |
| `src/ocr/download.ts` | Verified download with progress (`fetch` stream + `crypto.subtle`), browser only. |
| `src/ocr/main-thread-stubs/*.ts` | Stand-ins for OpenCV.js and ONNX Runtime on the main thread (see "Bundling"). |
| `src/ui/*` | `CertificateReader` screen and its parts. |
| `src/content/certificate-reader.ts` | `certificateReaderCopy`. |
| `scripts/fetch-models.mjs`, `scripts/copy-ort-assets.mjs` | Build-time file preparation. |

## Components and Interfaces

The public API of `src/core/certificate`, `src/ocr/models.ts`, `src/ocr/adapter.ts` and `src/ocr/engine.ts` is exactly the contract's (copied into the code). Internal additions:

```ts
// src/ocr/engine.ts
export type OcrEngineErrorCode = 'download-failed' | 'file-check-failed' | 'start-failed' | 'read-failed';
export class OcrEngineError extends Error { readonly code: OcrEngineErrorCode }
```

The UI maps each code to a plain-words message in the copy file; the raw error text is only logged to the console.

## Data Models

- `OcrLine` = `{ poly, text, score }` in image pixels (the SDK's coordinates for the full image, or for the crop when re-reading).
- `FieldSuggestion` and `CertificateFields` exactly as in the contract. A `FieldSuggestion` is a plain, JSON-ready object; no class instances.
- Model registry (`src/ocr/models.ts`), filled from one download of each archive on 2026-11-20:

| file | bytes | sha256 | `model_name` in `inference.yml` |
|---|---|---|---|
| `PP-OCRv5_mobile_det_onnx_infer.tar` | 4 843 520 | `781056046c9ed77a15c94681605db6a0f62317c2e9cce6931c71da2478d4bc30` | `PP-OCRv5_mobile_det` |
| `en_PP-OCRv5_mobile_rec_onnx_infer.tar` | 7 874 560 | `4424e851309b291b00aab8191cd4314cefbd2d1b2381ff8994019d262fa95e28` | `en_PP-OCRv5_mobile_rec` |
| `PP-OCRv5_mobile_rec_onnx_infer.tar` | 16 701 440 | `f7e792bc836f36e7ef895ad47c426d75b0b75b1650caa6d63fe9418441ffba8c` | `PP-OCRv5_mobile_rec` |
| `PP-OCRv6_tiny_det_onnx_infer.tar` | 1 792 000 | `ff6ab415b0a6e0c488550f2fb5d5046f1719848df220b2dc21b56402a65bc05d` | `PP-OCRv6_tiny_det` |
| `PP-OCRv6_tiny_rec_onnx_infer.tar` | 4 526 080 | `1e13b22717b1edd89d4cde4fda272b6c17d5b505c97c2baea99da1a3a2d54b29` | `PP-OCRv6_tiny_rec` |
| `PP-OCRv6_small_det_onnx_infer.tar` | 9 891 840 | `d218f6fbf0f1c23d2161bd6ac7f5eaa6104fa89955c09290497e31008e2618e4` | `PP-OCRv6_small_det` |
| `PP-OCRv6_small_rec_onnx_infer.tar` | 21 319 680 | `d267ab077a44a0eedb1ea8f8c542d263f211de8e9d7a029bf9fcfff7e5a88fb1` | `PP-OCRv6_small_rec` |

The default variant (`pp-ocrv5-mobile-en`) downloads 12 718 080 bytes (about 12.7 MB) once.

## Algorithms

> **Step 05 history.** The next two sections ("Tokens and phrase matching" and "Field values") describe the Step 05 rules. Revision 05b replaced them; see "Revision 05b" below for the current rules.

### Tokens and phrase matching (`tokens.ts`, `labels.ts`) — Step 05, replaced

Every line is turned once into a `LineInfo`: its index, box, `cy`, and its tokens. A token is a maximal run of non-whitespace characters `[a, b)` of the text (length `L` in UTF-16 code units), with `x0 = box.x + box.w·a/L`, `x1 = box.x + box.w·b/L` and the line's `y`/`h`, plus its normalized form. Matching runs over the line's *non-empty* tokens (normalized form ≠ `""`), so a stray `*` or `—` never breaks "NAME OF FATHER".

A phrase word `W` matches a token `T` when `T === W`, or when `W.length ≥ 5` and `levenshtein(T, W) ≤ 1` (a bounded distance that stops at 2).

1. **One-line matches.** For every line, every phrase of `FIELD_LABELS` (per field, in `FIELD_KEYS` order), `STOP_LABELS` and `PRINTED_FILLERS` is tried at every start position. The candidates are sorted by: more words; field label < stop label < filler; `FIELD_KEYS` index; list index; start position (leftmost). They are accepted in that order unless they share a token with an accepted match.
2. **Two-line matches.** For every pair (A, B) where B is directly below A, every field-label phrase of n ≥ 2 words is tried with k = 1 … n−1 words on A (A's last k non-empty tokens) and n−k on B (B's first non-empty tokens). Candidates are sorted by more words, `FIELD_KEYS` index, list index, then A's reading position. A candidate is accepted when it shares no token with an accepted two-line match and has more words than every one-line match it shares a token with; those one-line matches are removed.
3. **Item numbers.** A token outside every match whose normalized form is 1–2 digits, whose next non-empty token on the line belongs to a field or stop match, and whose previous non-empty token (if any) does not belong to a field match.
4. **Right-column markers.** Matches (field or stop, one- or two-line) whose phrase is in `RIGHT_COLUMN_MARKERS`. The lines that hold them give `markerTopCy` (the smallest `cy`) and `markerLefts` (their `box.x`).
5. **Label per field.** Among the field's matches: most words; ties by the `orderLines` position of the match's first line, then token position.

### Field values (`locate.ts`) — Step 05, replaced

For a field with a label (`h` = height of the label's first line, `R` = right edge of `labelBox`, `bottom = labelBox.y + labelBox.h`):

- **Label tokens** = tokens of every field match except this label, of every stop match, and every item number.
- **Row band** = lines with `labelBox.y − 0.6h ≤ cy ≤ bottom + 0.6h`.
- **stopX** = min of (a) `x0` of label tokens on row-band lines with `x0 > R`; (b) if the label phrase is not a marker and `labelBox.y + labelBox.h/2 > markerTopCy`: every `markerLefts` value `> R`; else `+∞`.
- **Same-row words** = row-band tokens with `R − h ≤ x0 < stopX`, not label tokens, and on a line holding this label's tokens only those after its last label token there; sorted by `x0`, line top, line index, token position.
- **Below rows** = lines with `bottom + 0.6h < cy ≤ bottom + 12h`, `box.x ≥ firstLine.x − h`, `box.x < stopX`, grouped with the `orderLines` row rule. The walk stops when the first row's `cy > bottom + 4h` or a later row's `cy > previous cy + 4h`. In each row the tokens are read by `x0` (same ties); the first label token stops the walk completely. A normal field reads below rows only when its cleaned same-row words are empty, and stops after the first row that gives a word. A multi-line field always reads on.
- **Cleaning** drops filler tokens, tokens normalizing to `""`, and `DATE_AGE_WORDS` (exact normalized match) for `dateOfBirth`, `dateOfDeath`, `age` only. The text is the kept original tokens joined by single spaces, trimmed of spaces and `.,:;*()[]-_'"` at both ends. `score` = minimum score of the lines that gave a kept word (0 if none); `box` = union of kept token boxes; `lineIndexes` = those lines ascending; `needsReview = text === '' || score < REVIEW_THRESHOLD`.

A field without a label gets the empty suggestion of rule 12. All arithmetic is relative to `h`, so the result does not depend on translation or uniform scaling, and every sort ends on an index tie-break, so it does not depend on the order of the input lines.

### Reading order (`geometry.ts`)

`orderLines` sorts indexes by `cy`, `box.x`, index, then forms rows: a line joins the current row when its `cy ≤ cy(row's first line) + 0.5·h(row's first line)`; each row is then ordered by `box.x`, index. The same `groupRows` function forms the below rows in field locating.

### Box re-read, typing, crop

- `applyBoxReading` orders the crop's lines with `orderLines`, trims, skips empty texts, collapses whitespace and joins with one space; `score` = minimum of the used lines (0 if none).
- `applyTypedText` trims; `score: 1`; `source: 'typed'`; `needsReview: text === ''`.
- `boxFromDrag` = `{ x: min, y: min, w: |Δx|, h: |Δy| }`.
- `cropRect`: `null` unless the box overlaps the image (`x < W`, `x + w > 0`, `y < H`, `y + h > 0`, all finite, image at least 1×1). Otherwise grow by `pad`, clamp to `[0, W] × [0, H]`, `floor` the near edges and `ceil` the far edges, with `w, h ≥ 1`.

### Parsing (`parse.ts`)

- **Dates.** The text is split into tokens (whitespace and commas). A token of the form `M/D/YYYY` or `M-D-YYYY` (1–2 digit month and day, 4-digit year) is a US numeric date; each part is kept only if it is in range. Otherwise: the first month name or abbreviation (`jan` … `dec`, full names, `sept`, optional period, any case) gives the month; the day is a 1–2 digit number (optional `st/nd/rd/th`, optional comma or period) immediately after the month name, else immediately before it; the year is the first token that is exactly 4 digits in 1700–2100. Without a month name no day is read (a lone number is never taken for a day). `l9l1` has letters, so it is not a year; a 2-digit year is never a year, and `11/3/11` is not a numeric date at all.
- **Ages.** Numbers are read left to right with an optional unit right after them (attached or after spaces, optional period): `y|yr|yrs|year|years` → years, `m|mo|mos|month|months` → months, `d|ds|da|das|day|days` → days. Only the first number of the text may be unit-less, and then it means years. A number followed by any other word (`2 hrs`, `30 min`) has an unknown unit and is ignored. Each part keeps its first value; values outside 0–130 / 0–12 / 0–31 are dropped.

### OCR engine (`engine.ts`, `download.ts`)

1. `getOcrVariant(variantId ?? DEFAULT_OCR_VARIANT)`.
2. Download `/models/<det.file>` and `/models/<rec.file>` with `fetch` (`cache: 'no-cache'`, same origin), reading the body stream and reporting `{ stage: 'download', loadedBytes, totalBytes }` with `totalBytes = det.bytes + rec.bytes` from the registry. `'no-cache'` makes the browser revalidate its cached copy with our server (a cheap `304 Not Modified` on later visits), so a corrected file on the server always replaces a bad cached copy; the SHA-256 check below runs on every start either way. (Step 05's design said `'force-cache'`; the code has always used `'no-cache'`, which is the better choice. Fixed in 05b.)
3. For each archive: the byte count must equal `bytes`, and `crypto.subtle.digest('SHA-256')` must equal `sha256`. A mismatch throws `OcrEngineError('file-check-failed')`; an HTTP or network failure throws `'download-failed'`. There is no fallback to any other URL.
4. `{ stage: 'starting' }`, then `PaddleOCR.create({ worker: true, ortOptions: { backend: 'wasm', wasmPaths: new URL('/ort/', location.origin).href }, textDetectionModelName, textDetectionModelAsset: { url: blobUrl }, textRecognitionModelName, textRecognitionModelAsset: { url: blobUrl } })`. The asset URLs are `blob:` URLs of the verified bytes, so the worker reads exactly the bytes that were checked (the SDK only accepts a URL). The SDK checks `model_name` inside each archive. The blob URLs are revoked after initialization. Then `{ stage: 'ready' }`.
5. `read(image)`: `{ stage: 'reading' }`, then `predict(image, params)`, `toOcrLines(result.items)`, `{ width, height }` from the SDK result, and `{ stage: 'ready' }`.
   - `params` caps the detector at `DETECTION_MAX_SIDE = 1920` px on the longest side (`textDetLimitType: 'max'`) for larger images (decision E6).
   - Reads are queued one at a time.
   - *(Step 05 only, removed in 05b)* On WebGPU, a read that threw, found no text, or gave no answer within `WEBGPU_STALL_MS` (120 s) was repeated on a fresh SDK instance with `backend: 'wasm'` (deviation D4, now closed). Since 05b the engine runs on WebAssembly from the start; see "Revision 05b → OCR engine".
6. `dispose()` waits for the queue, then disposes the SDK instance. If the worker does not answer within 3 s, its transport client is disposed directly, which terminates the worker.

### Bundling (`vite.config.ts`)

- The SDK creates its worker with `new URL('./assets/worker-entry-….js', import.meta.url)`. In `vite build` this file is emitted as an asset; in `vite dev` the SDK is excluded from dependency pre-bundling (so the relative URL still works), and its CommonJS helpers (`js-yaml`, `clipper-lib`) are pre-bundled.
- In worker mode the main thread never uses OpenCV.js or ONNX Runtime: the worker bundle carries its own copies. The SDK's entry still imports them (`@techstark/opencv-js`, about 10 MB with its WebAssembly inlined, and `onnxruntime-web`, whose bundler entry would also emit a 25 MB `.wasm`). `resolve.alias` maps both to small stand-ins in `src/ocr/main-thread-stubs/` that throw if called. The worker asset is copied as it is and keeps the real libraries.
- The engine module is loaded with a dynamic `import()` when the user first picks an image, so the first page load stays small.

### Model and runtime files (`scripts/`)

- `fetch-models.mjs` imports `src/ocr/models.ts` directly (Node 24 strips the types; the file has no imports). It selects the default variant, `--variant <id>` or `--all`, removes duplicate files, and for each file: if `public/models/<file>` exists with the right size and SHA-256, skip; else download the upstream URL to `<file>.part`, check size and SHA-256, and rename. Any mismatch, HTTP error or unknown variant prints one plain sentence and exits 1.
- `copy-ort-assets.mjs` reads the SDK's worker bundle, finds the ONNX Runtime version it was built with (`ONNX Runtime Web vX.Y.Z`) and the runtime files it asks for (`ort-wasm-*.mjs` / `.wasm`), checks that `node_modules/onnxruntime-web` has the same version (exit 1 with a plain message if not), and copies exactly those files to `public/ort/` (skipping files that are already identical in size).
- `package.json`: `predev` and `prebuild` run `copy-ort-assets` and `fetch-models`. `.gitignore` adds `public/models/*.tar`, `public/models/*.part` and `public/ort/`.

### Security headers

`vercel.json` (all routes) and `vite preview` send `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Embedder-Policy: require-corp` and the contract's Content-Security-Policy. `vite dev` keeps only COOP/COEP (its hot-reload client needs inline scripts and a WebSocket). The `script-src` difference is explained under "Deviations".

### Screen (`src/ui/`)

- `CertificateReader.tsx` holds the state: phase (`pick`, `working`, `review`, `error`), the image (object URL, `ImageBitmap`, size, name), the OCR lines, the fields, the selected field, the field being drawn and the field being re-read. It lazily creates one engine and disposes it on unmount.
- `ImagePicker.tsx`: file input (`accept="image/jpeg,image/png,image/webp"`), a drop zone, and sample buttons from `/samples/samples.json` with their source links and licences.
- `ProgressPanel.tsx`: download percentage and MB, then "Starting…", then "Reading the certificate…"; respects `prefers-reduced-motion`.
- `CertificateImage.tsx`: the image with an SVG overlay (`viewBox` in image pixels), solid boxes for found fields, dashed for fields that need review and for OCR lines below 0.85, a highlight for the selected field, and the drag layer for drawing (pointer events with pointer capture, `touch-action: none` only while drawing, Esc cancels).
- `FieldCard.tsx`: title, text box (`textarea` for the two cause fields), "Please check" badge, source note, "Draw a box to re-read" button (44 px), and for cause fields the `GlossaryNotes` list.
- All text comes from `certificateReaderCopy`. Colours come from Tailwind theme tokens (parchment, ink, faded red, ghost), with a candle-light dark mode and system serif fonts. No web fonts are loaded, because every request must stay on our origin.

## Error Handling

| Situation | What the user sees |
|---|---|
| File is not JPEG/PNG/WebP, or cannot be decoded | "We can only read JPEG, PNG or WebP images…" with the picker still available. |
| Model download fails (network or HTTP error) | "We could not download the reading tools…" + "Try again". |
| Model file check fails (size or SHA-256) | "A reading-tool file did not match its expected fingerprint…" — no fallback; + "Try again". |
| The SDK cannot start | "The reader could not start in this browser…" + "Try again". |
| OCR fails on an image or a box | "Something went wrong while reading…" + "Try again" (the fields already found are kept for a box re-read). |
| Nothing found for a field | Empty text box with "Please check". |

The core functions never throw for any input lines.

## Correctness Properties

*A property is a characteristic or behaviour that should hold true across all valid executions of a system: a formal statement about what the system should do. Properties are the bridge between human-readable requirements and machine-verifiable correctness guarantees.*

The property tests use a form generator. It lays out label lines from the real forms on a grid, at random sizes and positions:
- values beside or under the labels, or merged into the label line;
- two-line labels, also with the second line indented under the phrase ("10. NAME OF" / "FATHER", 05b);
- item numbers, also glued to the label (`7.AGE`, `3SEX`, `2.FULL NAME`, `16.DATE OF DEATH`), `5a.`, letter markers (`(a) FULL NAME`) and a lone "17." beside "I HEREBY CERTIFY" (05b);
- bare "Birthplace" items under numbered name items (05b);
- a right-hand medical column;
- random handwriting words and OCR scores;
- noise lines, and for P8 sideways lines.

Positions are whole numbers, and every gap is at least a few line heights, so no generated value sits exactly on a threshold. Every line has its own `(cy, x)`.

### Property 1: Shuffling the lines changes nothing (P1)

*For any* generated form and *any* permutation of its lines, `locateFields` gives the same `text`, `score` and `needsReview` for every field, and the `lineIndexes` of the shuffled run map through the permutation to the original `lineIndexes`.

**Validates: Requirements 1.5, 3.4, 3.6, 3.10, 4.2**

### Property 2: Translating or scaling the page changes nothing (P2)

*For any* generated form, translating every coordinate by whole numbers, or scaling every coordinate by 2 or 0.5, gives the same `text` for every field.

**Validates: Requirements 2.7, 3.5, 3.11, 4.1–4.8**

### Property 3: The locator never invents text (P3)

*For any* list of lines (random words, label words, punctuation, empty and whitespace texts, degenerate polygons), every space-separated word of every output `text` is a substring of some input line's text.

**Validates: Requirements 4.10, 4.13, 11.2**

### Property 4: Review flag follows text and score (P4)

*For any* list of lines, every field has `needsReview === (text === '' || score < REVIEW_THRESHOLD)`. Also: `score` is 0 when `text` is `''`; `lineIndexes` are ascending valid indexes; `source` is `'auto'`; and a missing label means no `box` and no `labelBox`.

**Validates: Requirements 4.11, 4.12**

### Property 5: `orderLines` is a permutation (P5)

*For any* list of lines (including empty polygons, equal positions and zero heights), `orderLines` returns each index `0 … n−1` exactly once.

**Validates: Requirement 5.1**

### Property 6: Parsers never throw and stay in range (P6)

*For any* string (random Unicode, and strings built from month names, numbers, units and punctuation), `parseCertificateDate` and `parseAge` return without throwing. Every returned value is an integer within range: year 1700–2100, month 1–12, day 1–31; years 0–130, months 0–12, days 0–31.

**Validates: Requirements 6.2, 6.6, 6.7**

### Property 7: Edits are well-formed (P7)

*For any* field suggestion, crop lines, box and text:
- `applyBoxReading` and `applyTypedText` keep `key` and `labelBox`, set `lineIndexes: []` and the right `source`, and follow the review rule;
- `boxFromDrag` is symmetric in its two corners and has `w, h ≥ 0`;
- `cropRect` either returns `null` or an integer box inside the image with `w, h ≥ 1` that contains the overlap of the box with the image.

**Validates: Requirements 5.2–5.6**

### Property 8: Sideways lines change nothing (P8, 05b)

*For any* generated form (or list of arbitrary lines) and *any* number of added sideways lines (box `h > 1.5·w`, text with at least 3 visible characters, often printed label words such as FATHER or AGE), inserted anywhere in the list, `locateFields` gives the same `text` for every field.

**Validates: Requirement 2.2**

## Testing Strategy

- **Unit tests** (Vitest, next to the code), one `describe` per 05b rule number:
  - `tokens.test.ts`: rules 1–5 (boxes, sideways lines, `.`/`,` and glued-digit splits, token boxes, page line height, word matching with the 6-letter limit for one-word stop labels).
  - `labels.test.ts`: rules 6–11 (NUMBERED_NAME_LABEL, longest-first and tie order, two-line labels aligned to the phrase's first token, item markers and item fillers, lone item numbers, bare BIRTHPLACE, label choice and the `h` cap, right-column markers).
  - `locate.test.ts`: rules 12–15 (both `stopX` parts, the beside walk with its `10h`/`4h` limits and `leftEnd`, `leftX`, below rows and their walk, `colStop`, when to stop, the keep test with unit words, sex, cleaning, missing labels).
  - `forms.test.ts`: whole synthetic layouts copied from the 1910s US standard, 1911 Pennsylvania and 1947 Pennsylvania forms.
  - `real-forms.test.ts` (05b): every fixture in `eval/ocr/pp-ocrv5-mobile-en/` (read with `node:fs`): no throw, no invented words, valid ascending `lineIndexes`, the same texts after five seeded shuffles; the exact 1912 Kane values.
  - `geometry.test.ts`: `polyToBox`, `orderLines`, `boxFromDrag`, `cropRect`.
  - `edit.test.ts`: `applyBoxReading`, `applyTypedText`.
  - `parse.test.ts`: every date and age form, ranges, never-guess cases.
  - `src/ocr/adapter.test.ts`: `toOcrLines`.
  - `src/ocr/models.test.ts`: four variants, model names, file names, upstream URLs, byte sizes and hashes, default, unknown id.
  - `src/ui/copy.test.ts`: no string in `certificateReaderCopy`, including function results, contains any of `BANNED_PHRASES`, and the required sentences are there.
- **Property tests:** `src/core/certificate/certificate.property.test.ts` covers P1–P8 with fast-check.
- **Browser check (manual, scripted, not committed):** `npm run build && npm run preview`, then headless Chromium through the DevTools protocol. It checks:
  - `crossOriginIsolated`;
  - the CSP header;
  - a sample certificate read end to end;
  - every request same-origin;
  - a box re-read and typing;
  - the page at 375 px.

## Deviations

- **D1 `'unsafe-eval'` in `script-src` (allowed by O8, explained here).** The SDK's worker bundle contains OpenCV.js, and OpenCV's Emscripten `embind` layer builds every registered class and function wrapper with `new Function(...)` (`createNamedFunction`, `craftInvokerFunction`) while the module starts. The JSEP build of ONNX Runtime does the same for its `emval` method callers. With the CSP exactly as written, `vite preview` in Chrome 157 stopped at start-up with: *"Uncaught EvalError: Evaluating a string as JavaScript violates the following Content Security Policy directive because 'unsafe-eval' is not an allowed source of script"*. `'wasm-unsafe-eval'` alone only allows WebAssembly compilation. So `script-src` is `'self' 'wasm-unsafe-eval' 'unsafe-eval' blob:`. Every other directive, including `connect-src 'self' blob: data:`, is exactly as written.
- **D2 ONNX Runtime Web pinned to 1.24.3 with an npm `overrides` entry (no new dependency).** The SDK 0.4.2 declares `onnxruntime-web: ^1.22.0`, which npm resolved to 1.31.1. But the SDK's prebuilt worker bundles the JavaScript of ONNX Runtime Web **1.24.3**, and that code loads `ort-wasm-simd-threaded.jsep.mjs`/`.wasm` from `wasmPaths`. Serving 1.31.1 runtime files to 1.24.3 code mixes two versions of the same WebAssembly interface. `"overrides": { "onnxruntime-web": "1.24.3" }` makes `node_modules/onnxruntime-web/dist/` hold the matching files. `copy-ort-assets.mjs` checks the two versions on every run.
- **D3 Only the runtime files the SDK asks for are copied.** `copy-ort-assets.mjs` copies the `ort-wasm-*` `.mjs`/`.wasm` files named inside the SDK's worker bundle (for 0.4.2: the JSEP pair, about 25 MB), not all eight runtime builds (about 81 MB).
- **D4 Falling back from WebGPU to WebAssembly — CLOSED in 05b.** The question below was decided: O1' replaces O1 with `backend: 'wasm'` always. Claude's acceptance check reproduced the problem (`DXGI_ERROR_DEVICE_HUNG`: 120 s of "Reading…" before the fallback), and WebAssembly was faster on every run (25–45 s a page). The engine no longer tries WebGPU, so the fallback, `WEBGPU_STALL_MS` and the stall timeout are gone; this is now the contract, not a deviation. The Step 05 text follows for history.

  *(Step 05)* The engine still starts with `'auto'`. But on the test machine (Chrome 157, Intel gen-8 GPU), WebGPU was unreliable:
  - at full scan resolution (3144 × 2972) the detector silently found 0 boxes after 74 s, while WebAssembly found 121 lines;
  - re-reading a box then failed with *"createBuffer failed, size (2506752) is too large for the implementation when mappedAtCreation == true"*;
  - in one run the GPU device was lost (`DXGI_ERROR_DEVICE_REMOVED`) and the SDK's promise never settled, so the screen would have said "Reading…" forever.

  A literal `'auto'` therefore leaves some users with an empty or frozen reader. The engine keeps `'auto'` as the first choice. A WebGPU read that throws, returns no text, or gives no answer within 120 s is repeated once on a new SDK instance with `backend: 'wasm'`, and that instance is then used for the rest of the visit. The fallback changes only the processor, never the files: there is no fallback for downloads or hashes. **Please decide** whether to keep this, or to use `'wasm'` outright: on the test machine WebAssembly was also faster (27 s against 57 s per page).

## Contract issues found (rules kept exactly as written)

C1–C3 were found in Step 05 and are **resolved by Revision 05b**:
- C1 by rule 5 (one-word stop labels need 6 letters for a fuzzy match, so `COLOR` is exact only);
- C2 by rule 14.1 (`leftX` is `2h` left of the label line's start, or of the end of the item marker or label before it);
- C3 by rule 12(b) (the column edge is a marker's first-token `x0 − 2h`).

The issues found in 05b are C4–C13, under "Revision 05b → Contract issues found". The Step 05 text follows for history.

- **C1 "COLON" matches the stop label "COLOR".** "COLOR" has 5 letters, so the 1-edit fuzzy rule matches the word "colon" in a handwritten cause such as "Carcinoma of colon". That word then becomes a stop label, and the cause is cut to "Carcinoma of". The field is not flagged by the score alone, but the glossary note then shows only "carcinoma" and the user can re-read or type. A unit test documents this. Possible fix for a later contract: exact match for one-word stop labels, or a `COLON` exception.

- **C2 The left-edge rule for below rows cuts real cause handwriting.** On the real 1911 scan, OCR read the printed line as `...M. The CAUSE OF DEATH was as follows:`, starting at x = 1739 with a 63 px line height. The handwritten cause lines start at x = 1648–1668, more than h to the left. So rule 10 (`box.x ≥ x of the label's first line − h`) drops all three cause lines, and the cause comes out empty.
- **C3 The medical-half edge is the left edge of OCR lines, which varies by a few pixels.** On the same scan, the right-column line "that I last saw h … alive on" starts at x = 1668, 3 px left of the left-most marker line ("DATE OF DEATH", x = 1671). Rule 8(b) therefore lets it into the left-column date of birth.

C2 and C3 only show up on real OCR geometry; the synthetic layouts and every contract rule behave as specified. The eval step (Step 7) will measure how often this happens. A wider left margin (for example 3h) and a small tolerance on the medical-half edge are possible contract changes.

## Browser check results (2026-11-20, `npm run build && npm run preview`, headless Chrome 157 via the DevTools protocol)

| Check | Result |
|---|---|
| `crossOriginIsolated` | `true` |
| Headers on `/` | COOP `same-origin`, COEP `require-corp`, the CSP above (D1) |
| Requests | 16–23 per run, all to `http://127.0.0.1:4174` (plus local `blob:`/`data:` URLs): `/`, `/assets/*`, `/samples/*`, `/models/*.tar`, `/ort/ort-wasm-simd-threaded.jsep.{mjs,wasm}`. No CDN, no other origin. |
| Sample read end to end (1911 Walker) | Download progress in % and MB, then "Starting the reader…", then "Reading the certificate…"; 12 fields shown in about 50–60 s (first visit, including the 12.7 MB download) |
| Boxes | Field boxes drawn, dashed for fields to check and for OCR lines below 0.85 |
| Draw a box to re-read | Mouse drag on the full name → field re-read, note "Re-read from your box" (after the WebGPU-to-WASM fallback, D4) |
| Esc while drawing | Cancels (no button left pressed) |
| Typing | "Virginia USA" typed with a space kept; note "Typed by you"; "Please check" badge gone |
| Glossary notes | Typing "Carcinoma of rectum, 2 years. Contributory: Senility" shows both terms with their first modern meaning and source; "Xyzzy fever of the plover" shows the "We don't know this term…" sentence; both end with "This is not medical advice." |
| 375 px wide | No horizontal scrolling; no button, input or link shorter than 44 px |

## Decisions

- **E1 Whitespace-only text** counts as empty in `toOcrLines` (`text.trim() === ''`).
- **E2 Token positions** use UTF-16 code units, matching JavaScript string indexes.
- **E3 `cropRect` overlap** uses the unpadded box (a box entirely outside the image gives `null` even if the padding would reach the image).
- **E4 Unknown age units** (`hrs`, `min`) make a number unusable rather than turning it into years.
- **E5 No web fonts.** The CSP allows Google Fonts, but privacy.md and O8 allow only same-origin requests, so the app uses system serif fonts.
- **E6 Detector size cap (SDK runtime parameter, not a contract rule).** For images whose longest side is over 1920 px, `predict` gets `textDetLimitType: 'max'` and `textDetLimitSideLen: 1920`. The recognizer still reads each line from the full-resolution image.
  - Without the cap, WebGPU found no text on the 3144 px scan. With it, WebGPU found 119 lines.
  - WebAssembly found 129 lines in 27 s, against 121 lines in 49 s at full resolution.
  - Smaller images and re-read boxes keep the SDK defaults.
- **E7 Favicon.** `index.html` declares an empty `data:` icon, so the browser does not request `/favicon.ico` (a 404).

## Revision 05b — reader tuning on real scans

Contract: #[[file:kickoff/acceptance/05b-reader-tuning.md]]. Everything in Step 05 stays in force unless this section replaces it. The public API is unchanged, plus `export const NUMBERED_NAME_LABEL = 'NAME'`.

### Why

Claude ran the app's own OCR (PaddleOCR.js 0.4.2, `pp-ocrv5-mobile-en`, WebAssembly, detector capped at 1920 px) on all 20 certificates and saved the lines in `eval/ocr/pp-ocrv5-mobile-en/`. Then Claude read every certificate by eye. "Found" means the text is at least half the same as the truth.

| Rules | Answers found (of 225) | Fields with text from the wrong place |
|---|---|---|
| Step 05 | 40 | 77 |
| 05b | 106 | 43 |

What went wrong on the real scans, and which rule answers it:

| Problem on real OCR output | 05b rule |
|---|---|
| Sideways margin text gave boxes up to 1432 px tall, which broke reading order and label pairing. | 2 (ignore sideways lines) |
| OCR glued item numbers to labels: `3SEX`, `7.AGE`, `16.DATE OF DEATH`, `DEATH.AP`. | 3 (split tokens) |
| Merged label + handwriting lines are 110–190 px tall, so every distance based on `h` was too large. | 4, 10.4 (`h` capped at `1.5·medianH`) |
| Values sit under-left of the label; causes start further left than their label (C2). | 14.1 (`leftX` = `2h` left of the label line or segment) |
| Right-column handwriting starts a few pixels left of the printed right column (C3). | 12(b) (marker `x0 − 2h`) |
| Numbered forms disagree: "13. Birthplace" is the father's on the 1940s forms but "13. BIRTHPLACE OF MOTHER" on the 1910s forms; on the 1939 form the father's is "14. BIRTHPLACE". | 6 (`NAME` after an item number), 9 (the label directly above decides) |
| Second lines of numbered two-line labels are indented ("10. NAME OF" / "FATHER"). | 7.3 (align to the phrase's first token) |
| `COLOR` matched the handwritten "colon" (C1). | 5 (6 letters for one-word stop labels) |
| Words far to the right of a label (another column, a stamp) joined its value. | 13.4 (`10h` to the first word, `4h` between words) |
| Printed text to the right of a below value ("If LESS than 1 day") ended values or let the next column in. | 14.4 (`colStop`) |
| WebGPU hung on a common Intel GPU (`DXGI_ERROR_DEVICE_HUNG`): 120 s of "Reading…" before the WebAssembly fallback. WebAssembly was faster on every run (25–45 s a page). | O1' |

### Phrase lists (`phrases.ts`)

Copied exactly from the 05b contract, frozen, in the contract's order:
- `FIELD_LABELS`: adds `NAME OF DECEASED` (fullName) and `DISEASE OR CONDITION DIRECTLY LEADING TO DEATH` (causeOfDeath). Removes `12 NAME`, `13 BIRTHPLACE` and `15 BIRTHPLACE`: fixed item numbers were wrong on half the forms; rules 6 and 9 replace them.
- `NUMBERED_NAME_LABEL = 'NAME'`: an extra fatherName phrase that only counts right after an item number.
- `STOP_LABELS`: 66 entries; `PRINTED_FILLERS`: 23; `DATE_AGE_WORDS`: 17 (now also `YRS`, `MOS`, `DS`, `HRS`, `HR`, `MIN`, `MINS`); `MULTILINE_FIELDS` unchanged; `RIGHT_COLUMN_MARKERS` built from the new cause list.
- Phrase list order (for tie-breaks): `FIELD_LABELS` in `FIELD_KEYS` order, then `NUMBERED_NAME_LABEL`, then `STOP_LABELS`, then `PRINTED_FILLERS`. Each phrase gets one global index in `labels.ts`.
- Internal: `UNIT_WORD_FIELDS` (the five fields whose unit words are not kept) and `DATE_AGE_FIELDS` (the three that stop at the first empty below row).

### The rules (`tokens.ts`, `labels.ts`, `locate.ts`)

Rule numbers are the contract's. `h(A)` means a line's raw box height; `h` alone means the label's capped height (rule 10.4).

| # | Rule | Where |
|---|---|---|
| 1 | Axis-aligned box; `cy = y + h/2`. | `lineInfo` |
| 2 | A line with `h > 1.5·w` and ≥ 3 non-whitespace characters is sideways: no tokens, never a label or value, not in `lineIndexes`, not in rule 4, and left out of the reading positions. | `isSideways`, `locateFields` |
| 3 | Split on whitespace; then after each `.`/`,` run with a letter or digit on both sides (`/(?<=[A-Za-z0-9])[.,]+(?=[A-Za-z0-9])/`); then a whole piece matching `/^\d{1,2}[A-Z][A-Za-z'’]{2,}$/` after its digits. Token boxes are proportional to character offsets in the line text. | `splitWord`, `lineInfo` |
| 4 | `medianH` = lower median of `h > 0` over non-sideways lines with at least one token (`+∞` if none). | `pageLineHeight` |
| 5 | Exact match, or Levenshtein ≤ 1 when the phrase word has ≥ 5 letters (≥ 6 for a one-word stop label). | `wordMatches`, `PhraseDef.minFuzzyLength` |
| 6 | One-line candidates on non-empty tokens; `NAME` only after a 1–2 digit token; accepted longest first, then field > stop > filler, `FIELD_KEYS` rank (non-field last), phrase order, leftmost; overlaps skipped. | `oneLineMatches` |
| 7 | B under A: `cy(B) > cy(A) + 0.5·h(A)` and `B.y − A.bottom ≤ h(A)`. A field phrase of `n ≥ 2` words runs from A's token `s` to A's end and on into B's first tokens, with `|B.x − x0(s)| ≤ 1.5·h(A)`. All pairs' candidates are accepted longest first (then `FIELD_KEYS`, phrase order, A's reading position, `s`, B's reading position — C4); a candidate is skipped if it overlaps an accepted two-line match or a one-line match with as many words, else it replaces the one-line matches it overlaps. | `twoLineCandidates`, `analyzeLabels` |
| 8 | Plain number markers (`/^\d{1,2}$/` normalized, or `/^\d{1,2}[a-z][.)]?$/i`) and letter markers (`(a)`, `b.`, `c)`) with a next token and no field token before them become item markers before a field/stop match, or fillers before a filler match. A lone "17." line becomes an item marker when the nearest line to its right in its row starts with a field or stop match. | `analyzeLabels` |
| 9 | A one-line `BIRTHPLACE` takes the field match just above it (`ocy < cy − 0.5h`, `cy − ocy ≤ 6h`, first tokens within `3h`; largest `ocy`, then smallest x difference, then reading order — C5): under a father's name it becomes fatherBirthplace, under a maiden name motherBirthplace. | `analyzeLabels` (`fieldOf`) |
| 10 | Per field, the match with the most words, then reading order. Other field matches, stop matches and item markers are label tokens. `labelBox` = union of the label's tokens; `h = min(h(first line), 1.5·medianH)`; `R`, `T`, `B`, `LC` from `labelBox`. | `analyzeLabels`, `locateField` |
| 11 | Markers: accepted field and stop matches with a `RIGHT_COLUMN_MARKERS` phrase; `topMarkerCy` from their first tokens' lines. | `analyzeLabels` |
| 12 | `stopX` = min of (a) label tokens right of `R` on lines with `cy ∈ [T, B]`, and (b) for a non-marker label with `LC > topMarkerCy`, each marker's first-token `x0 − 2h` right of `R`. | `locateField` |
| 13 | Beside: lines with `cy ∈ [LC ± 0.6h]`, tokens with `R − h ≤ x0 < stopX`, no label tokens, after the label on its lines; sorted; walk the kept ones: first within `10h` of `leftEnd`, each next within `4h` of the previous `x1`, stop at the first that fails. | `locateField` |
| 14 | Below (multi-line fields, or no beside word): eligible tokens `x0 ∈ [leftX, stopX)`; candidate lines `cy ∈ (LC + 0.6h, B + 12h]`; rows joined with `0.5·min(h(first), h)`; walk from `prevCy = max(B, LC + 0.6h)` with `4h` gaps; a label token at `x0 ≤ R + 4h` ends the walk, one further right narrows `colStop`; normal fields stop after the first row with a word, dates and age at the first row without one once a word was taken. | `belowRows`, `locateField` |
| 15 | Keep: plain, non-empty, not a unit word in dates/age/causes (exact, or 1 edit from a ≥ 5-letter unit), a digit for age. Sex keeps only the first word. Text, score, box, `lineIndexes`, `needsReview` and the empty suggestion as in Step 05. | `isUnitWord`, `locateField` |

Data flow in `locateFields`: every input line becomes a `LineInfo` (index, text, box, `cy`, score, `sideways`, tokens, non-empty `words`). The non-sideways lines give the reading positions (`orderLines` order over those lines only), `medianH` and the `LabelAnalysis`: accepted matches, the match of each token, the field of each field match after rule 9, item markers, item fillers, the label of each field, the markers and `topMarkerCy`. Each field is then located on its own. All distances are multiples of `h` or `h(A)` (one exception, see C13), and every sort ends on a line index or token position, so the result does not depend on the input order, on translation or on uniform scaling.

### OCR engine (`src/ocr/engine.ts`, O1' and O9)

- `ortOptions.backend` is `ORT_BACKEND = 'wasm'`, always. The WebGPU attempt, the fallback, `WEBGPU_STALL_MS`, the stall timeout and the WebGPU check are removed.
- `ortOptions.wasmPaths` is `ortWasmPaths()` = `new URL('/ort/', location.origin).href`, computed when the engine starts. With the bare path `'/ort/'`, `npm run dev` fails: Vite rewrites the SDK worker's same-origin dynamic import to `/ort/…jsep.mjs?import`, which it refuses for files in `public/`. The absolute URL is not rewritten. It is still our own origin, so the CSP (`script-src 'self' …`, `connect-src 'self' …`) is unchanged.
- Kept: worker mode, the verified download (`'no-cache'`, size and SHA-256 before use), `DETECTION_MAX_SIDE = 1920` (a 2560 px cap and `unclipRatio` 1.2 were measured; neither read better), the one-at-a-time read queue, and `dispose()` with its 3-second guard.

### Screen (U11, U12)

- Each "Draw a box to re-read" button has `aria-label` `copy.fields.drawBoxLabel(title)` ("Draw a box to re-read: Full name"); while drawing, `copy.fields.cancelDrawingLabel(title)` ("Cancel drawing: Full name"). The accessible name starts with the visible text, so speech users can still say what they see (WCAG 2.5.3). The visible text is unchanged.
- `copy.progress.reading` is "Reading the certificate… This takes about half a minute."
- The sample buttons keep the order of `public/samples/samples.json` (Kane 1912 first), as before.

### Contract issues found (05b; rules kept as literally written)

Each choice below follows the contract's wording where it has one. "Same on the fixtures" means the other reading gives identical `text` and `lineIndexes` on all 20 real fixtures (checked by switching the code to the other reading and comparing).

- **C4 Rule 7.4 has no tie-break between two lines B under the same A** with the same phrase and `s`. Such candidates share A's tokens, so the first accepted wins. We break the tie by B's `orderLines` position, the natural continuation of "position of A, then s". Same on the fixtures.
- **C5 Rule 9.3 can tie after "smallest x difference"** (two labels above at the same `ocy` and the same distance). We take the one first in reading order. Same on the fixtures.
- **C6 Rule 8, lone item number: "a line … whose text is 1–2 digits with an optional `.`"** is read as the line's text exactly (`/^\d{1,2}\.?$/`, no trimming). A line " 17." with a leading space is therefore not a lone item number. No fixture line has padding around a lone number, so the token-text reading is the same on the fixtures.
- **C7 "Within" in rule 13.4** ("start within 10h of leftEnd", "within 4h of the previous kept token's x1") is read as a gap: `x0 − ref ≤ k·h`. A word that overlaps the previous one passes. Same on the fixtures as `|x0 − ref| ≤ k·h`.
- **C8 Rule 13.2 "after its last label token"** is read as after this label's last token on that line (Step 05's wording). Reading it as the line's last *label token* in the rule 10.2 sense would put every beside word behind `stopX`.
- **C9 Rule 2 "ignored completely"** also leaves sideways lines out of the `orderLines` positions used for tie-breaks (rules 7.4, 9, 10.1). Otherwise a 1400 px sideways line could regroup the rows and change a tie-break, and P8 would fail. Same on the fixtures.
- **C10 Rule 3.3 "a piece that is 1–2 digits directly followed by a capital letter and at least two more characters"** is read as the whole piece (`3SEX.` stays one piece, because `.` is not in the set). Rule 3.2 already splits `3.SEX`. No fixture has such a piece.
- **C11 Rule 2 counts characters in UTF-16 code units** (decision E2), like the token offsets. Same on the fixtures as counting code points.
- **C12 Rule 13.4 "every other token (any kind)"** includes empty tokens such as `*` and `—`. Same on the fixtures.
- **C13 Rule 14.2 "at least one eligible token"** counts empty tokens too, so a line holding only dots inside the column is a candidate line and forms a row that "gives no word". This matters once on the fixtures: on the 1939 Lindauer form the date of death stops at such a row ("AP 12 ,1939 22"); counting only non-empty tokens would run on into the next lines ("… 22. 193/, to 1939. .193 death is said to have occurred …"). We follow the literal wording. Also: the lone-item test `box.x > A.x + A.w − 1` uses a fixed 1 px, the only distance that does not scale with the page; scaling (P2) is exact only while that gap is more than 1 px, which holds in the generator.

"Plain" in rule 15.1 ("not a label, filler or item token") is read as rule 8 uses it: not part of any accepted match (including the field's own label) and not an item marker or item filler.

### Results on the real fixtures

`real-forms.test.ts` reads all 20 fixtures. For 1912 Kane the rules give exactly the contract's values (fullName `Koargane Buske` … causeOfDeath `Canli Candiae dilitatin 2ds`, contributoryCause empty with its label found). The truth labels behind the 106 / 43 figures are Claude's and are not in the repo, so only the invariants and the Kane values are tested here.

### Browser check (05b, 2026-11-20, headless Chrome 157.0.8103.79 via the DevTools protocol; script kept outside the repo)

| Check | Result |
|---|---|
| `npm run build && npm run preview`: isolation and headers | `crossOriginIsolated === true`; COEP `require-corp` and the CSP sent on `/` |
| Sample order | "Margaret W. Kane, 1912", "William Burke, 1919", "Zachariah Walker, Pennsylvania, 1911": the order of `samples.json` |
| Kane read end to end (preview) | Download → "Starting the reader…" → "Reading the certificate… This takes about half a minute." → 12 fields in 42 s on the first visit (including the 12.7 MB model download) and 36 s on the second; 45 boxes on the image |
| Kane values on screen | Exactly the contract's: `Koargane Buske`, `Female`, `March 15th 1832`, `80 2`, `Forland`, `John Kant`, `Jraland`, `Not Knoon`, `Jrrland`, `1912`, `Canli Candiae dilitatin 2ds`, and an empty contributory cause |
| Re-read buttons | All 12 have `aria-label` "Draw a box to re-read: <field title>" (e.g. "…: Full name", "…: Other causes (contributory)"); the visible text is still "Draw a box to re-read" |
| Box re-read (preview) | A box dragged around the full name was read in 2 s on WebAssembly: `(No. 2.FULL NAME Moargane Buske`, note "Re-read from your box" |
| WebAssembly only | No WebGPU device was requested, no WebGPU session was created, and no GPU error appeared (`requestDevice` was wrapped in the page and in every worker: 0 calls). See the note below. |
| Requests | 16 per read, all to the preview origin (`/`, `/assets/*`, `/samples/*`, `/models/*.tar`, `/ort/ort-wasm-simd-threaded.jsep.{mjs,wasm}`) plus local `blob:` and `data:` URLs; no other origin |
| `npm run dev`: a sample end to end | "Zachariah Walker, Pennsylvania, 1911" read in 40 s; `crossOriginIsolated === true`; the worker loaded `/ort/ort-wasm-simd-threaded.jsep.mjs` and `.wasm` through the absolute URL (no `?import` rewrite, no error); all requests same-origin |

**Note on the SDK's WebGPU probe.** The SDK worker (`@paddleocr/paddleocr-js` 0.4.2, `initOrtRuntime`) calls `navigator.gpu.requestAdapter()` once while it starts, to fill in an availability flag, before it looks at `backend`. With `backend: 'wasm'` its provider list is `[["wasm"]]`, so the flag is never used: no device is requested and no WebGPU session is created. Our code makes no WebGPU attempt, and the probe cannot be turned off through the SDK's options; changing it would mean patching the pinned SDK, which is outside the 05b scope.
