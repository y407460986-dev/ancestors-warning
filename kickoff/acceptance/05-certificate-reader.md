# Step 05 — certificate-reader: interface & acceptance criteria

> 中文说明：第 5 步"读证书"。用户选一张老死亡证明的照片，PaddleOCR 在浏览器里把字读出来（图片不离开电脑），程序根据表格上印好的标签（FULL NAME、NAME OF FATHER、CAUSE OF DEATH…）自动找出 12 个字段，旁边显示原图和框；没把握的字段标出来让用户核对，用户可以在图上画框重读，或者直接打字改。死因下面顺带用第 4 步的词典解释老病名。还不存进家谱（那是第 6 步）。

## K — How Kiro must do it
| ID | Requirement |
|---|---|
| K1 | Kiro **spec workflow** → `.kiro/specs/certificate-reader/` with `requirements.md` (EARS), `design.md` (with **Correctness Properties**), `tasks.md` (all checked). |
| K2 | Field locating is pure TypeScript in `src/core/certificate/` (no React, DOM, `fetch`, `window`, `document` or SDK imports). OCR code lives in `src/ocr/`; screens in `src/ui/`; all user-facing text in `src/content/certificate-reader.ts`. |
| K3 | fast-check property tests for `src/core/certificate`: P1 `locateFields` gives the same texts/scores/needsReview when the input lines are shuffled (lineIndexes map to the same lines); P2 the same texts when every coordinate is translated, or scaled by 2 or 0.5; P3 it never invents text — every space-separated word of every output text is a substring of some input line's text; P4 `needsReview === (text === '' \|\| score < REVIEW_THRESHOLD)` for every field; P5 `orderLines` returns a permutation of the indexes; P6 `parseCertificateDate` / `parseAge` never throw and only return values inside the ranges below. |
| K4 | Unit tests for every rule in "Field locating" below, the parsers, `toOcrLines`, the model registry, and a test that no string in `certificateReaderCopy` contains any of `BANNED_PHRASES` (from `src/core/rules`; it is a lower-case substring check, so words like "safely" also fail). Keep the existing `export const MODULE_NAME = 'core/certificate'` (the sanity test uses it). |
| K5 | Only one new runtime dependency: `@paddleocr/paddleocr-js` pinned to exactly `0.4.2`. No other new dependencies. |
| K6 | Only touch: `.kiro/specs/certificate-reader/`, `src/core/certificate/`, `src/ocr/`, `src/ui/`, `src/content/certificate-reader.ts`, `src/App.tsx`, `src/main.tsx`, `src/index.css`, `index.html`, `scripts/fetch-models.mjs`, `scripts/copy-ort-assets.mjs`, `package.json`, `package-lock.json`, `vite.config.ts`, `vercel.json`, `.gitignore`. Do **not** modify `.kiro/steering`, `kickoff/`, `src/core/graph`, `src/core/rules`, `src/core/glossary`, `src/data`, `public/samples/`, `eval/`. Do not commit. |
| K7 | `npm run typecheck`, `npm test -- --run`, `npm run build`, `npm run validate:glossary` pass. Last action: create an empty `STEP05_DONE` in the repo root. |

## O — OCR engine (`src/ocr/`)
| ID | Requirement |
|---|---|
| O1 | Use the official SDK `@paddleocr/paddleocr-js` in **worker mode** (`worker: true`), `ortOptions.backend: 'auto'` (WebGPU when available, else WASM). |
| O2 | **Everything is served from our own origin.** Model archives at `/models/<file>`; ONNX Runtime Web's `.wasm`/`.mjs` files at `/ort/` (set `ortOptions.wasmPaths: '/ort/'`). `scripts/copy-ort-assets.mjs` copies them from `node_modules/onnxruntime-web/dist/` into `public/ort/`. No CDN is ever contacted at runtime (the SDK's default jsdelivr path must not be used). |
| O3 | `src/ocr/models.ts` — pure data, must not import the SDK (it is imported by Node tests and scripts). Exact API below. Four variants; default `pp-ocrv5-mobile-en`. Each model file records its upstream URL, file name, byte size and SHA-256 (Kiro downloads each archive once and fills these in). |
| O4 | `scripts/fetch-models.mjs` downloads the default variant's archives (or `--variant <id>`, or `--all`) from the upstream URL into `public/models/`, checks byte size and SHA-256, skips files that are already present and valid, and exits non-zero with a plain-words message on any mismatch. It runs automatically from `predev` and `prebuild` (together with `copy-ort-assets`). `public/models/*.tar` and `public/ort/` are gitignored (`public/models/.gitkeep` stays). |
| O5 | In the browser the engine downloads the archives from our origin **with progress** (bytes loaded / total), checks SHA-256 with `crypto.subtle` before handing them to the SDK, and reports stages to the UI. A wrong hash is an error shown in plain words — never a silent fallback. |
| O6 | `src/ocr/adapter.ts` — pure `toOcrLines(items)` converting SDK result items to our `OcrLine` (drop items whose text is empty or only spaces; keep the text otherwise unchanged; score NaN or missing → 0, clamp to 0..1; poly copied as `[x, y]` pairs). |
| O7 | Re-reading a box: the UI crops the original image (`cropRect` below) to a canvas or blob and calls the same engine. |
| O8 | **Nothing leaves the device.** Network use is limited to same-origin GETs of `/models/`, `/ort/`, `/samples/` and the app's own assets. Add a Content-Security-Policy header in `vercel.json` **and** `vite preview` (not `vite dev`): `default-src 'self'; script-src 'self' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; connect-src 'self' blob: data:; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`. Keep COOP/COEP. If the SDK truly cannot run without `'unsafe-eval'`, add only that to `script-src` and explain why in `design.md` — `connect-src` must stay exactly as written. |

```ts
// src/ocr/models.ts
export type OcrVariantId = 'pp-ocrv5-mobile-en' | 'pp-ocrv5-mobile' | 'pp-ocrv6-tiny' | 'pp-ocrv6-small';
export interface OcrModelFile {
  modelName: string;    // must equal model_name inside the archive's inference.yml
  file: string;         // `${modelName}_onnx_infer.tar`, served at /models/<file>
  upstreamUrl: string;  // `https://paddle-model-ecology.bj.bcebos.com/paddlex/official_inference_model/paddle3.0.0/${file}` — used only by scripts/fetch-models.mjs
  bytes: number;
  sha256: string;       // 64 lower-case hex characters
}
export interface OcrVariant { id: OcrVariantId; label: string; det: OcrModelFile; rec: OcrModelFile }
export const OCR_VARIANTS: readonly OcrVariant[];
export const DEFAULT_OCR_VARIANT: OcrVariantId;          // 'pp-ocrv5-mobile-en'
export function getOcrVariant(id: OcrVariantId): OcrVariant;
```
| variant id | det modelName | rec modelName |
|---|---|---|
| `pp-ocrv5-mobile-en` | `PP-OCRv5_mobile_det` | `en_PP-OCRv5_mobile_rec` |
| `pp-ocrv5-mobile` | `PP-OCRv5_mobile_det` | `PP-OCRv5_mobile_rec` |
| `pp-ocrv6-tiny` | `PP-OCRv6_tiny_det` | `PP-OCRv6_tiny_rec` |
| `pp-ocrv6-small` | `PP-OCRv6_small_det` | `PP-OCRv6_small_rec` |

```ts
// src/ocr/adapter.ts
import type { OcrLine } from '../core/certificate';
export function toOcrLines(items: ReadonlyArray<{ poly?: ReadonlyArray<ReadonlyArray<number>>; text?: string; score?: number }>): OcrLine[];

// src/ocr/engine.ts  (browser only; not imported by Node tests)
export type OcrProgress =
  | { stage: 'download'; loadedBytes: number; totalBytes: number }
  | { stage: 'starting' } | { stage: 'reading' } | { stage: 'ready' };
export interface OcrReadResult { width: number; height: number; lines: OcrLine[] }
export interface OcrEngine {
  readonly variantId: OcrVariantId;
  read(image: Blob | ImageBitmap | HTMLCanvasElement | ImageData): Promise<OcrReadResult>;
  dispose(): Promise<void>;
}
export function createOcrEngine(options?: { variantId?: OcrVariantId; onProgress?: (p: OcrProgress) => void }): Promise<OcrEngine>;
```

## Exact public API — export from `src/core/certificate/index.ts`
```ts
export type Point = readonly [number, number];
export interface OcrLine { poly: readonly Point[]; text: string; score: number }   // image pixels
export interface Box { x: number; y: number; w: number; h: number }
export type FieldKey =
  | 'fullName' | 'sex' | 'dateOfBirth' | 'age' | 'birthplace'
  | 'fatherName' | 'fatherBirthplace' | 'motherMaidenName' | 'motherBirthplace'
  | 'dateOfDeath' | 'causeOfDeath' | 'contributoryCause';
export const FIELD_KEYS: readonly FieldKey[];             // exactly the order above
export type FieldSource = 'auto' | 'user-box' | 'typed';
export interface FieldSuggestion {
  key: FieldKey;
  text: string;            // '' when nothing was found
  score: number;           // lowest OCR score of the lines used; 0 when text is ''
  box?: Box;               // union of the boxes of the words used
  labelBox?: Box;          // where the printed label was found
  lineIndexes: number[];   // input lines that gave at least one word, ascending
  needsReview: boolean;
  source: FieldSource;
}
export type CertificateFields = Record<FieldKey, FieldSuggestion>;
export const REVIEW_THRESHOLD: 0.85;
export const FIELD_LABELS: Readonly<Record<FieldKey, readonly string[]>>;
export const STOP_LABELS: readonly string[];
export const PRINTED_FILLERS: readonly string[];
export const RIGHT_COLUMN_MARKERS: readonly string[];
export const DATE_AGE_WORDS: readonly string[];
export const MULTILINE_FIELDS: readonly FieldKey[];       // ['dateOfBirth', 'dateOfDeath', 'causeOfDeath', 'contributoryCause']

export function normalizeLabelToken(token: string): string;
export function polyToBox(poly: readonly Point[]): Box;
export function orderLines(lines: readonly OcrLine[]): number[];
export function locateFields(lines: readonly OcrLine[]): CertificateFields;
export function applyBoxReading(field: FieldSuggestion, cropLines: readonly OcrLine[], box: Box): FieldSuggestion;
export function applyTypedText(field: FieldSuggestion, text: string): FieldSuggestion;
export function boxFromDrag(a: Point, b: Point): Box;
export function cropRect(box: Box, image: { width: number; height: number }, pad?: number): Box | null;
export function parseCertificateDate(text: string): { year?: number; month?: number; day?: number };
export function parseAge(text: string): { years?: number; months?: number; days?: number };
```

## Phrase lists (all already normalized; use exactly these, more may be added only to `STOP_LABELS`)
These come from the real certificates in `eval/certificates/`: Pennsylvania forms of 1906–1920s, where many values are written **under** their label and labels such as "NAME OF / FATHER" are printed on two lines; and the 1939+ US standard form, which numbers its items and prints FATHER / MOTHER sideways, so "12. Name" is the father's name.

| field | `FIELD_LABELS` phrases |
|---|---|
| fullName | `FULL NAME` |
| sex | `SEX` |
| dateOfBirth | `DATE OF BIRTH`, `BIRTH DATE` |
| age | `AGE` |
| birthplace | `BIRTHPLACE`, `PLACE OF BIRTH` |
| fatherName | `NAME OF FATHER`, `FATHERS NAME`, `FATHER NAME`, `12 NAME` |
| fatherBirthplace | `BIRTHPLACE OF FATHER`, `FATHERS BIRTHPLACE`, `13 BIRTHPLACE` |
| motherMaidenName | `MAIDEN NAME OF MOTHER`, `MOTHERS MAIDEN NAME`, `MAIDEN NAME` |
| motherBirthplace | `BIRTHPLACE OF MOTHER`, `MOTHERS BIRTHPLACE`, `15 BIRTHPLACE` |
| dateOfDeath | `DATE OF DEATH` |
| causeOfDeath | `CAUSE OF DEATH`, `IMMEDIATE CAUSE OF DEATH`, `IMMEDIATE CAUSE` |
| contributoryCause | `CONTRIBUTORY`, `OTHER CONDITIONS`, `OTHER SIGNIFICANT CONDITIONS` |

- `STOP_LABELS` (printed words that end a value; at least): `PERSONAL AND STATISTICAL PARTICULARS`, `MEDICAL CERTIFICATE OF DEATH`, `MEDICAL CERTIFICATION`, `PLACE OF DEATH`, `COLOR OR RACE`, `COLOR`, `SINGLE MARRIED WIDOWED OR DIVORCED`, `SINGLE MARRIED`, `SINGLE WIDOWED`, `WIDOWED OR DIVORCED`, `IF LESS THAN`, `OCCUPATION`, `THE ABOVE IS TRUE`, `THE ABOVE STATED`, `INFORMANT`, `ADDRESS`, `FILED`, `REGISTRAR`, `I HEREBY CERTIFY`, `HEREBY CERTIFY`, `DURATION`, `SIGNED`, `SPECIAL INFORMATION`, `MAJOR FINDINGS`, `PLACE OF BURIAL`, `DATE OF BURIAL`, `UNDERTAKER`, `LENGTH OF RESIDENCE`, `USUAL RESIDENCE`. (Never add place words such as COUNTY or CITY — they appear inside real birthplaces.)
- `PRINTED_FILLERS` (printed hints that are dropped from values, but do not end them): exactly `STATE OR COUNTRY`, `STATE OR FOREIGN COUNTRY`, `CITY TOWN OR COUNTY`, `MONTH DAY YEAR`, `MONTH DAY AND YEAR`, `WAS AS FOLLOWS`, `AS FOLLOWS`, `OF DECEASED`, `SECONDARY`, `WRITE THE WORD`, `INCLUDE PREGNANCY WITHIN 3 MONTHS OF DEATH`.
- `DATE_AGE_WORDS`: exactly `YEAR`, `YEARS`, `MONTH`, `MONTHS`, `DAY`, `DAYS`, `HOUR`, `HOURS`, `MINUTE`, `MINUTES` — printed unit words, dropped (exact normalized match) **only** from `dateOfBirth`, `dateOfDeath` and `age` (a surname such as "Day" must survive in every other field).
- `RIGHT_COLUMN_MARKERS`: the phrases of `dateOfDeath`, `causeOfDeath`, `contributoryCause`, plus `MEDICAL CERTIFICATE OF DEATH`, `MEDICAL CERTIFICATION`, `HEREBY CERTIFY`, `I HEREBY CERTIFY`.
- `MULTILINE_FIELDS`: exactly `dateOfBirth`, `dateOfDeath`, `causeOfDeath`, `contributoryCause`.

## Field locating (`locateFields`) — exact rules
1. **Boxes.** `polyToBox` = axis-aligned bounding box of the points. For a line, `cy = y + h/2`.
2. **Tokens.** Split each line's text on whitespace. A token covering characters `[a, b)` of a text of length `L` gets the box `x0 = box.x + box.w·a/L`, `x1 = box.x + box.w·b/L`, same `y`/`h` as its line. `normalizeLabelToken`: Unicode NFD, drop diacritics, upper-case, then delete every character that is not `A–Z` or `0–9` (`"FATHER'S"` → `"FATHERS"`, `"(State"` → `"STATE"`, `"*"` → `""`).
3. **One-line phrase matching.** Tokens whose normalized form is `""` are skipped and never break a match. A phrase word `W` matches a token `T` when `T === W`, or when `W` has ≥ 5 letters and the Levenshtein distance is ≤ 1. On each line, find every place where any phrase of `FIELD_LABELS`, `STOP_LABELS` or `PRINTED_FILLERS` matches, and accept them **longest first** (most words; ties: field label > stop label > filler, then `FIELD_KEYS` order, then list order, then leftmost), skipping any match that overlaps one already accepted. (So in `"13 BIRTHPLACE OF MOTHER"` the 3-word `BIRTHPLACE OF MOTHER` wins over `13 BIRTHPLACE`.)
4. **Two-line labels.** Line B is *directly below* line A when `cy(B) > cy(A) + 0.5·h(A)`, `|B.x − A.x| ≤ h(A)` and `B.y − (A.y + A.h) ≤ h(A)`. A `FIELD_LABELS` phrase may start at a non-empty token of A, run to A's last non-empty token, and continue with B's first non-empty tokens (at least one word on each line). It is used only if it has more words than every one-line match it overlaps; those one-line matches are then dropped. (`"NAME OF"` + `"FATHER"`, `"MAIDEN NAME"` + `"OF MOTHER"`, `"BIRTHPLACE"` + `"OF MOTHER"`.)
5. **Item numbers.** A token whose normalized form is 1–2 digits, that is directly followed (next non-empty token, same line) by a field-label or stop-label token, and that is **not** directly preceded by a field-label token, is an item number (the printed "10" in "10 NAME OF FATHER"). It counts as a label token (it ends values) but is not part of `labelBox`. (So in `"7 AGE 64 If LESS than 1 day"` the `7` is an item number and `64` is a value.)
6. **Which label.** For each field, its label is the occurrence with the **most words**; ties → the first in reading order (`orderLines` position of its first line, then token position). Every other field-label match, stop-label match and item number is a *label token* that ends values. `labelBox` = union of the label's token boxes (both lines for a two-line label); `h` = height of the label's first line; `R` = right edge of `labelBox`.
7. **Row band** of a label: lines whose `cy` is in `[labelBox.y − 0.6h, labelBox.y + labelBox.h + 0.6h]`.
8. **stopX** = the smallest of: (a) `x0` of any label token in the row band with `x0 > R`; (b) only for labels that are **not** `RIGHT_COLUMN_MARKERS` **and** whose centre (`labelBox.y + labelBox.h/2`) is below the `cy` of the topmost line containing a `RIGHT_COLUMN_MARKERS` match: the `box.x` of every line containing such a match whose `box.x > R` — the left edge of the medical half of the form (a FULL NAME row printed above that half is not cut). `+∞` if none.
9. **Same-row words**: tokens of row-band lines with `x0 ≥ R − h` and `x0 < stopX`, never label tokens; on a line that holds tokens of this label, only tokens after the label's last token on that line. Sorted by `x0` (ties: line top, line index, position).
10. **Below rows.** Candidate lines: `cy > labelBox bottom + 0.6h`, `cy ≤ labelBox bottom + 12h`, `box.x ≥ (x of the label's first line) − h`, `box.x < stopX`; group them into rows with the `orderLines` rule. Walk the rows top to bottom: the first row's `cy` (the `cy` of its first line) must be `≤ labelBox bottom + 4h`, every later row's `cy ≤ previous row's cy + 4h` — otherwise stop. Read each row's tokens by `x0`; at the first label token stop completely, keeping the words before it. Normal fields use below rows **only when their same-row words are empty after cleaning**, and stop after the first row that gives at least one word. `MULTILINE_FIELDS` always continue after their same-row words through all rows.
11. **Cleaning.** Drop filler tokens, tokens whose normalized form is `""`, and — for `dateOfBirth`, `dateOfDeath`, `age` only — tokens whose normalized form is in `DATE_AGE_WORDS`. `text` = the remaining original tokens (same-row words, then below-row words) joined by one space, then strip leading/trailing spaces and characters from `.,:;*()[]-_'"`. `score` = lowest score among lines that gave a word (0 if none). `box` = union of the used token boxes (absent if none). `needsReview = text === '' || score < 0.85`. `source = 'auto'`.
12. A field whose label is not found: `{ text: '', score: 0, lineIndexes: [], needsReview: true, source: 'auto' }` with no `box`/`labelBox`.

**`orderLines`**: sort indexes by `cy`, then `box.x`, then index. Walk in that order; a line joins the current row if its `cy ≤ cy(first line of the row) + 0.5·h(first line of the row)`, otherwise it starts a new row. Rows top to bottom; inside a row by `box.x`, then index.

**`applyBoxReading(field, cropLines, box)`**: lines in `orderLines` order, texts trimmed, empty ones skipped, joined with one space (whitespace collapsed). `score` = lowest score of the used lines (0 if none); `box` = the given box; `labelBox` kept; `lineIndexes: []`; `source: 'user-box'`; `needsReview = text === '' || score < 0.85`.

**`applyTypedText(field, text)`**: `text` trimmed; `score: 1`; `source: 'typed'`; `needsReview: text === ''`; `box`/`labelBox` kept; `lineIndexes: []`.

**`boxFromDrag(a, b)`**: the rectangle between two corners in any order (`w`, `h` ≥ 0). **`cropRect(box, image, pad = 8)`**: grow by `pad` on every side, clamp to the image, round outward to integers (`floor` for x/y, `ceil` for the far edges); `null` when the box does not overlap the image; `w`, `h` ≥ 1.

**`parseCertificateDate`**: years are 4 digits in 1700–2100. Accept month names and abbreviations (`Jan`…`Dec`, `Sept`, with or without a period), `Nov. 3, 1911`, `November 3rd 1911`, `3 Nov 1911`, and US numeric `11/3/1911`, `11-3-1911`. Day 1–31, month 1–12. Only a year present → `{ year }`. Nothing valid → `{}`. Never guess (`l9l1` → `{}`; a 2-digit year → no year).

**`parseAge`**: `64 yrs. 3 mos. 2 ds.` → `{ years: 64, months: 3, days: 2 }`. Units: `y|yr|yrs|year|years`, `m|mo|mos|month|months`, `d|ds|da|das|day|days` (any case, optional period). A first number with no unit means years. Keep only years 0–130, months 0–12, days 0–31; drop parts outside. Nothing → `{}`.

## U — Reader screen (`src/ui/`)
| ID | Requirement |
|---|---|
| U1 | The reader is the app's main screen, under the existing title and tagline. |
| U2 | Pick an image: file picker (JPEG/PNG/WebP), drag and drop, and "Try a sample certificate" buttons built from `/samples/samples.json` (`[{ id, file, title, sourceUrl, license }]`, already in the repo — do not edit), each showing its source link and licence. |
| U3 | Progress: on first use the model download in % and MB, then "Reading the certificate…". Errors in plain words with a "Try again" button. |
| U4 | Side by side (stacked below 768 px): the image with each found field's box outlined; boxes of fields that need review, and OCR lines with score < 0.85, get a dashed outline. Selecting a field highlights its box. |
| U5 | The 12 fields with plain-English titles, an editable text box, a "Please check" badge when `needsReview`, and a short note of where the text came from (read automatically / re-read from your box / typed by you). Typing uses `applyTypedText`. |
| U6 | "Draw a box to re-read" for each field: drag on the image (pointer events, works with mouse and touch), Esc cancels, release → `cropRect` → engine → `applyBoxReading`. Typing is the keyboard alternative. |
| U7 | Under the two cause fields: `findTermsInText` matches from the glossary — the old term, its first modern meaning, and the source title and year; if the text is not empty but nothing matches, say "We don't know this term. We never guess — check it with a doctor or a genealogy guide." |
| U8 | A visible line: "Your certificate is read on this device. It is never uploaded." |
| U9 | All copy in `src/content/certificate-reader.ts`, exported as `certificateReaderCopy` (a plain object whose values are strings, string-returning functions, or nested objects of those). |
| U10 | Works at 375 px wide, 44 px touch targets, keyboard usable, the image has alt text; follow the visual-style steering. |

## Acceptance (Claude runs)
1. Spec files present and shaped as in K1.
2. `npm run typecheck`, `npm test -- --run`, `npm run build`, `npm run validate:glossary` pass.
3. Claude's hidden suite passes (synthetic layouts copied from the real 1910s US standard, 1911 Pennsylvania and 1947 Pennsylvania forms — values beside or under labels, two-line labels, numbered items — merged label+value lines, OCR-damaged labels, blank fields, item numbers, column edge, shuffle/translate/scale invariance, never-invents-text, review flags, box re-read, typing, crop maths, date and age parsing, model registry incl. byte sizes, `toOcrLines`, copy has no banned phrases).
4. Claude re-downloads the default model archives and checks their SHA-256 against `src/ocr/models.ts`.
5. In a real browser (`npm run preview`): `crossOriginIsolated === true`, the CSP header is present, a sample certificate is read end to end, every network request is same-origin, draw-a-box re-read and typing work, and the page works at 375 px.
6. Diff only in the paths listed in K6 (+ done marker).
