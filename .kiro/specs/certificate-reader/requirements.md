# Requirements Document

## Introduction

The certificate reader is Step 05 of Ancestors' Warning. The user picks a photo or scan of an old US death certificate. PaddleOCR reads it **inside the browser** (the image never leaves the device). Our own pure TypeScript then finds 12 fields by looking for the labels printed on the form ("FULL NAME", "NAME OF / FATHER", "12. Name", "CAUSE OF DEATH" …) and taking the handwriting beside or under each label. The screen shows the image with a box around each field, marks fields that need checking, lets the user draw a box to re-read one field, or type the value. Under the two cause fields, the archaic-terms glossary (Step 04) explains old disease names. Nothing is saved to the family tree yet (Step 06).

Sources of truth:
- Exact API, phrase lists, thresholds, allowed files and commands: #[[file:kickoff/acceptance/05-certificate-reader.md]]
- Revision 05b (reader tuning on real scans), which replaces parts of the above: #[[file:kickoff/acceptance/05b-reader-tuning.md]]
- Steering: product, tech, structure, privacy, medical-safety, visual-style.

**Revision 05b.** On the 20 real certificates in `eval/certificates/`, the Step 05 rules found 40 of 225 handwritten answers and put wrong text into 77 fields. Revision 05b keeps the public API and replaces:
- the field-locating criteria (Requirements 2, 3 and 4 below are the 05b versions);
- the engine backend (7.1: WebAssembly only, absolute `/ort/` URL).

It adds criteria 1.6, 10.12, 10.13 and Requirement 11 (real OCR fixtures). The Step 05 wording of every replaced criterion is kept at the end, under "Step 05 criteria replaced in Revision 05b".

## Glossary

- **THE SYSTEM**: the certificate reader: `src/core/certificate/` (field locating), `src/ocr/` (OCR engine and model registry), `src/ui/` (screens), `src/content/certificate-reader.ts` (copy), and the scripts `scripts/fetch-models.mjs` and `scripts/copy-ort-assets.mjs`.
- **OCR line**: `{ poly, text, score }` in image pixels, as produced by PaddleOCR and converted by `toOcrLines`.
- **Box**: `{ x, y, w, h }`, axis-aligned, in image pixels; `cy = y + h/2`.
- **Sideways line**: a line whose box has `h > 1.5·w` and whose text has at least 3 non-whitespace characters (margin text printed sideways, such as FATHER / MOTHER on the 1939+ forms). Field locating ignores it completely.
- **Token**: a piece of a line's text after splitting on whitespace, after `.`/`,` runs between letters or digits (`7.AGE` → `7.` `AGE`) and after 1–2 glued item digits (`3SEX` → `3` `SEX`), with a box proportional to its character position.
- **Normalized token**: the output of `normalizeLabelToken` (NFD, no diacritics, upper-case, only `A–Z` and `0–9`). A token is *non-empty* when its normalized form is not `""`.
- **Phrase**: one entry of `FIELD_LABELS`, `NUMBERED_NAME_LABEL`, `STOP_LABELS` or `PRINTED_FILLERS` (already normalized, words separated by spaces). *Phrase list order* is that order.
- **Item marker**: a printed item number or letter ("10.", "5a.", "(a)") in front of a field or stop label, or a lone "17." just left of one.
- **Label token**: for a given field, a token of another field match, of a stop match, or an item marker. Label tokens end values.
- **Filler token**: a token of a `PRINTED_FILLERS` match, or an item token in front of one. Fillers are dropped from values but do not end them.
- **Plain token**: a token that is not part of any match and is not an item token.
- **Unit word**: a token whose normalized form is in `DATE_AGE_WORDS`, or is one edit away from an entry of 5 or more letters.
- **medianH**: the lower median of the line heights on the page (rule 4).
- **h**: `min(height of the first line of a field's label, 1.5·medianH)`.
- **R, T, B, LC**: the right edge, top, bottom and vertical centre of a field's `labelBox`.
- **Beside band**: the lines whose `cy` lies within `0.6h` of `LC`.
- **Medical half**: the right column of the form, recognised by `RIGHT_COLUMN_MARKERS`.
- **Variant**: one of the four OCR model pairs in `OCR_VARIANTS`.
- **Same origin**: the site that serves the app (`/models/`, `/ort/`, `/samples/` and the app's assets).

## Requirements

### Requirement 1: Pure field-locating module

**User Story:** As a developer, I want field locating to be pure TypeScript, so that it can be tested in Node and reused by the evaluation harness.

#### Acceptance Criteria

1. THE SYSTEM SHALL implement field locating in `src/core/certificate/` without importing React, the DOM, `fetch`, `window`, `document` or the OCR SDK.
2. THE SYSTEM SHALL export from `src/core/certificate/index.ts` exactly the types, constants and functions of the contract, and keep `MODULE_NAME = 'core/certificate'`.
3. THE SYSTEM SHALL export `FIELD_KEYS` in the order `fullName, sex, dateOfBirth, age, birthplace, fatherName, fatherBirthplace, motherMaidenName, motherBirthplace, dateOfDeath, causeOfDeath, contributoryCause`.
4. THE SYSTEM SHALL export `REVIEW_THRESHOLD` = 0.85 and the phrase lists `FIELD_LABELS`, `STOP_LABELS` (66), `PRINTED_FILLERS` (23), `RIGHT_COLUMN_MARKERS`, `DATE_AGE_WORDS` (17) and `MULTILINE_FIELDS` exactly as listed, in the listed order, in the 05b contract.
5. THE SYSTEM SHALL never mutate its inputs and SHALL return the same output for the same input.
6. *(05b)* THE SYSTEM SHALL export `NUMBERED_NAME_LABEL = 'NAME'`, an extra fatherName phrase that is not part of `FIELD_LABELS`.

### Requirement 2: Boxes, sideways lines, tokens and page line height *(replaced in 05b; contract rules 1–4)*

**User Story:** As the field locator, I need word positions and comparable label words, so that printed labels can be found on damaged scans, even when OCR glued item numbers to labels or read margin text sideways.

#### Acceptance Criteria

1. WHEN `polyToBox` is called, THE SYSTEM SHALL return the axis-aligned bounding box of the points, and SHALL use `cy = y + h/2` for a line.
2. IF a line's box has `h > 1.5·w` and its text has at least 3 non-whitespace characters, THEN THE SYSTEM SHALL ignore the line completely: it gives no tokens, is never a label or a value, never appears in `lineIndexes`, does not count for the page line height, and takes no part in reading order.
3. THE SYSTEM SHALL split each line's text on whitespace into words, then split each word after every run of `.` and `,` that has a letter or digit (`A–Z a–z 0–9`) directly before and after it (`7.AGE` → `7.` `AGE`; `Oct.12,1855` → `Oct.` `12,` `1855`; `..190..` stays one piece).
4. WHEN a piece is 1–2 digits directly followed by a capital letter and at least two more characters from `A–Z a–z ' ’`, THE SYSTEM SHALL split it after the digits (`3SEX` → `3` `SEX`).
5. THE SYSTEM SHALL give a token covering characters `[a, b)` of a line text of length `L` the box `x0 = box.x + box.w·a/L`, `x1 = box.x + box.w·b/L`, with the line's `y` and `h`.
6. WHEN `normalizeLabelToken` is called, THE SYSTEM SHALL apply Unicode NFD, drop diacritics, upper-case, and delete every character that is not `A–Z` or `0–9` (`"FATHER'S"` → `"FATHERS"`, `"(State"` → `"STATE"`, `"*"` → `""`).
7. THE SYSTEM SHALL set `medianH` to the lower median (sorted ascending, element `⌊(n−1)/2⌋`) of the heights `h > 0` of the lines that are not sideways and have at least one token, or `+∞` if there are none.

### Requirement 3: Finding printed labels *(replaced in 05b; contract rules 5–11)*

**User Story:** As a user with a scan of an old form, I want the printed labels found even when OCR damaged a letter, the label is printed on two lines, or the form numbers its items differently, without handwriting being mistaken for a label.

#### Acceptance Criteria

1. THE SYSTEM SHALL let a phrase word `W` match a token `T` when `T === W`, or when `W` has at least 5 letters (at least 6 letters for a one-word `STOP_LABELS` phrase) and their Levenshtein distance is at most 1, so that `COLOR` never matches "colon" but `ADDRESS` matches `ADDBESS`.
2. THE SYSTEM SHALL find every place on a line's non-empty tokens where a phrase matches, skipping empty tokens without breaking a match.
3. THE SYSTEM SHALL count `NUMBERED_NAME_LABEL` only when the non-empty token directly before it on the line normalizes to 1–2 digits ("13. NAME").
4. WHEN several one-line candidates compete, THE SYSTEM SHALL accept them longest first (most words), breaking ties by field > stop > filler, then `FIELD_KEYS` order (non-field phrases last), then phrase list order, then leftmost start, and SHALL skip a candidate that shares a token with one already accepted.
5. WHEN line B is under line A (`cy(B) > cy(A) + 0.5·h(A)` and `B.y − (A.y + A.h) ≤ h(A)`), THE SYSTEM SHALL also match a `FIELD_LABELS` phrase of `n ≥ 2` words that starts at A's non-empty token `s`, runs to A's last non-empty token (`m` words, `1 ≤ m < n`) and continues with B's first `n − m` non-empty tokens, provided `|B.x − x0(token s)| ≤ 1.5·h(A)`.
6. THE SYSTEM SHALL collect the two-line candidates of all line pairs and accept them longest first, breaking ties by `FIELD_KEYS` order, phrase list order, the `orderLines` position of A, then `s`; it SHALL skip a candidate that shares a token with an accepted two-line match or with a one-line match of as many words or more, and otherwise SHALL remove the one-line matches it shares tokens with.
7. WHEN a plain non-empty token is a number marker (normalizes to 1–2 digits, or matches `/^\d{1,2}[a-z][.)]?$/i`) or a letter marker (`/^\(?[a-hA-H][.)]$/` or `/^\([a-hA-H]\)$/`), its next non-empty token on the line exists, and its previous non-empty token (if any) is not part of a field match, THE SYSTEM SHALL make it an item marker when the next token belongs to a field or stop match, and a filler when the next token belongs to a filler match.
8. WHEN a line's only non-empty token is plain and its text is 1–2 digits with an optional `.`, THE SYSTEM SHALL make that token an item marker if the nearest other line to its right in the same row (`box.x > A.x + A.w − 1`, `|cy − cy(A)| ≤ 0.5·h(A)`, at least one non-empty token; smallest `box.x`, ties to the lower index) starts with a token of a field or stop match.
9. WHEN a one-line match of `BIRTHPLACE` has, among the other field matches whose last token's line has `ocy < cy − 0.5h`, `cy − ocy ≤ 6h` and first token within `3h` in x (`h` = the BIRTHPLACE line's height), a nearest one (largest `ocy`, then smallest x difference) that is a fatherName label, THE SYSTEM SHALL make it a fatherBirthplace label; WHEN that one is a motherMaidenName label, a motherBirthplace label; otherwise it stays a birthplace label.
10. THE SYSTEM SHALL choose as each field's label its match with the most words, breaking ties by reading order (the `orderLines` position of its first token's line, then token position), and SHALL treat every other field match, every stop match and every item marker as a label token.
11. THE SYSTEM SHALL set `labelBox` to the union of the label's token boxes (both lines for a two-line label, never an item marker), and `h = min(height of the label's first line, 1.5·medianH)`.
12. THE SYSTEM SHALL treat the accepted field and stop matches whose phrase is in `RIGHT_COLUMN_MARKERS` as markers, with `topMarkerCy` the smallest `cy` of the line of a marker's first token (`+∞` if none).

### Requirement 4: Reading the value of a field *(replaced in 05b; contract rules 12–15)*

**User Story:** As a user, I want the handwriting beside or under each label read into that field, even when it starts a little left of the printed text, and nothing from the next field or the medical column.

#### Acceptance Criteria

1. THE SYSTEM SHALL set `stopX` to the smallest of: (a) the `x0` of every label token with `x0 > R` on a line whose `cy` lies in `[T, B]`; (b) only when the label's phrase is not a marker and `LC > topMarkerCy`, `x0 − 2h` for each marker whose first token has `x0 > R`; or `+∞` if none.
2. THE SYSTEM SHALL take as beside candidates the tokens of lines with `cy ∈ [LC − 0.6h, LC + 0.6h]` that have `x0 ≥ R − h` and `x0 < stopX`, are not label tokens and, on a line that holds the label's tokens, come after the label's last token on that line, sorted by `x0` (ties: line top, line index, token position).
3. WHEN walking the beside candidates that pass the keep test, THE SYSTEM SHALL take the first one only if it starts within `10h` of `leftEnd` (the largest of `R` and the `x1` of every other token with `x1 ≤ its x0` on its own line or on the label's lines), take each next one only if it starts within `4h` of the previous kept token's `x1`, and SHALL stop at the first that fails.
4. WHEN a field is one of the `MULTILINE_FIELDS`, or no beside word was kept, THE SYSTEM SHALL read below words from the tokens with `x0 ∈ [leftX, stopX)` (on the label's lines only those after the label), where `leftX = min(segX, x0 of the label's first token) − 2h` and `segX` is the `x1` of the last label token before the label on its first line, or that line's `box.x`.
5. THE SYSTEM SHALL take as below candidates the lines with `cy ∈ (LC + 0.6h, B + 12h]` and at least one eligible token, grouped into rows (sorted by `cy`, `box.x`, index; a line joins when its `cy ≤ cy(row's first line) + 0.5·min(h(row's first line), h)`).
6. WHEN walking the rows top-down from `prevCy = max(B, LC + 0.6h)`, THE SYSTEM SHALL stop at a row whose `cy` is greater than `prevCy + 4h`, and otherwise set `prevCy` to the row's `cy` and read its eligible tokens with `x0 < colStop` (starting at `stopX`) in `x0` order.
7. WHEN a below row reaches a label token with `x0 ≤ R + 4h`, THE SYSTEM SHALL end the whole walk, keeping what was taken; WHEN the label token lies further right, THE SYSTEM SHALL set `colStop` to its `x0` and end only that row.
8. WHEN a field is not one of the `MULTILINE_FIELDS`, THE SYSTEM SHALL stop after the first row that gave a word; WHEN the field is `dateOfBirth`, `dateOfDeath` or `age` and a word was already taken, THE SYSTEM SHALL stop at the first row that gives no word.
9. THE SYSTEM SHALL keep a token only when it is plain and non-empty, is not a unit word in `dateOfBirth`, `dateOfDeath`, `age`, `causeOfDeath` and `contributoryCause`, and, for `age`, its original text contains a digit; for `sex` it SHALL use only the first taken word.
10. THE SYSTEM SHALL set `text` to the taken tokens (beside, then below) joined by one space, with leading and trailing spaces and characters from `.,:;*()[]-_'"` stripped.
11. THE SYSTEM SHALL set `score` to the lowest score of the lines that gave a word (0 if none), `box` to the union of the used token boxes (absent if none), `lineIndexes` to those lines in ascending order, `needsReview` to `text === '' || score < 0.85`, and `source` to `'auto'`.
12. IF a field's label is not found, THEN THE SYSTEM SHALL return `{ text: '', score: 0, lineIndexes: [], needsReview: true, source: 'auto' }` without `box` or `labelBox`.
13. THE SYSTEM SHALL never put text into a field that is not made of words from the input lines.

### Requirement 5: Reading order, re-reading and typing

**User Story:** As a user, I want to fix any field myself, by drawing a box to re-read it or by typing, so that every value is one I have checked.

#### Acceptance Criteria

1. WHEN `orderLines` is called, THE SYSTEM SHALL sort line indexes by `cy`, then `box.x`, then index; group a line into the current row when its `cy ≤ cy(first line of the row) + 0.5·h(first line of the row)`; and return the rows top to bottom, each ordered by `box.x`, then index.
2. WHEN `applyBoxReading` is called, THE SYSTEM SHALL join the trimmed, non-empty texts of the crop's lines in `orderLines` order with one space (whitespace collapsed), set `score` to the lowest score of those lines (0 if none), `box` to the given box, keep `labelBox`, set `lineIndexes: []`, `source: 'user-box'` and `needsReview = text === '' || score < 0.85`.
3. WHEN `applyTypedText` is called, THE SYSTEM SHALL trim the text, set `score: 1`, `source: 'typed'`, `needsReview: text === ''`, `lineIndexes: []`, and keep `box` and `labelBox`.
4. WHEN `boxFromDrag` is called with two corners in any order, THE SYSTEM SHALL return the rectangle between them with `w, h ≥ 0`.
5. WHEN `cropRect` is called, THE SYSTEM SHALL grow the box by `pad` (default 8) on every side, clamp it to the image, round outward (`floor` for x/y, `ceil` for the far edges), and return a box with `w, h ≥ 1`.
6. IF the box does not overlap the image, THEN `cropRect` SHALL return `null`.

### Requirement 6: Parsing dates and ages

**User Story:** As the family-tree step, I want dates and ages turned into numbers only when they are clear, so that nothing is guessed.

#### Acceptance Criteria

1. WHEN `parseCertificateDate` is called, THE SYSTEM SHALL accept month names and abbreviations (`Jan`…`Dec`, `Sept`, with or without a period) in the forms `Nov. 3, 1911`, `November 3rd 1911` and `3 Nov 1911`, and US numeric dates `11/3/1911` and `11-3-1911`.
2. THE SYSTEM SHALL only return a year of 4 digits in 1700–2100, a month in 1–12 and a day in 1–31.
3. WHEN only a year is present, THE SYSTEM SHALL return `{ year }`; WHEN nothing valid is present, it SHALL return `{}`.
4. THE SYSTEM SHALL never guess: `l9l1` gives `{}`, and a 2-digit year gives no year.
5. WHEN `parseAge` is called, THE SYSTEM SHALL read numbers with the units `y|yr|yrs|year|years`, `m|mo|mos|month|months` and `d|ds|da|das|day|days` (any case, optional period), and SHALL treat a first number with no unit as years.
6. THE SYSTEM SHALL keep only years 0–130, months 0–12 and days 0–31, drop parts outside these ranges, and return `{}` when nothing is found.
7. THE SYSTEM SHALL never throw from `parseCertificateDate` or `parseAge`.

### Requirement 7: OCR engine in the browser

**User Story:** As a user, I want the certificate read on my own device, with clear progress, so that I can trust that nothing is uploaded.

#### Acceptance Criteria

1. *(replaced in 05b, O1' and O9)* THE SYSTEM SHALL use `@paddleocr/paddleocr-js` (exactly version 0.4.2) in worker mode (`worker: true`) with `ortOptions.backend: 'wasm'` always (no WebGPU attempt, no fallback, no stall timeout) and `ortOptions.wasmPaths` set to the absolute same-origin URL `new URL('/ort/', location.origin).href`, keeping the verified download, the 1920 px detector cap, the one-at-a-time read queue and `dispose()`.
2. THE SYSTEM SHALL load model archives from `/models/<file>` and ONNX Runtime files from `/ort/`, and SHALL never contact a CDN at runtime.
3. WHEN the engine starts, THE SYSTEM SHALL download the variant's two archives from our origin, report progress as bytes loaded of the total, and check each archive's byte size and SHA-256 with `crypto.subtle` before handing it to the SDK.
4. IF an archive's size or SHA-256 does not match the registry, THEN THE SYSTEM SHALL stop with an error explained in plain words and SHALL NOT fall back to any other file.
5. THE SYSTEM SHALL report the stages `download`, `starting`, `reading` and `ready` to the UI.
6. WHEN `toOcrLines` is called, THE SYSTEM SHALL drop items whose text is empty or only spaces, keep the text otherwise unchanged, turn a missing or NaN score into 0, clamp scores to 0..1, and copy the polygon as `[x, y]` pairs.
7. THE SYSTEM SHALL keep the model registry in `src/ocr/models.ts` as pure data (no SDK import) with the four variants of the contract, default `pp-ocrv5-mobile-en`, and the upstream URL, file name, byte size and SHA-256 of every archive.
8. WHEN a user re-reads a box, THE SYSTEM SHALL crop the original image with `cropRect` and read the crop with the same engine.

### Requirement 8: Model and runtime files

**User Story:** As a maintainer, I want the model and runtime files fetched and checked automatically, so that the site always serves the exact files the code expects.

#### Acceptance Criteria

1. WHEN `scripts/fetch-models.mjs` runs, THE SYSTEM SHALL download the default variant's archives (or those of `--variant <id>`, or all with `--all`) from the upstream URL into `public/models/`.
2. THE SYSTEM SHALL check each archive's byte size and SHA-256, skip files that are already present and valid, and exit with a non-zero code and a plain-words message on any mismatch or unknown variant.
3. WHEN `scripts/copy-ort-assets.mjs` runs, THE SYSTEM SHALL copy the ONNX Runtime Web `.wasm`/`.mjs` files the SDK needs from `node_modules/onnxruntime-web/dist/` into `public/ort/`.
4. THE SYSTEM SHALL run both scripts automatically before `npm run dev` and `npm run build`.
5. THE SYSTEM SHALL keep `public/models/*.tar` and `public/ort/` out of git, while keeping `public/models/.gitkeep`.

### Requirement 9: Nothing leaves the device

**User Story:** As a user, I want a guarantee that my relative's certificate is never sent anywhere.

#### Acceptance Criteria

1. THE SYSTEM SHALL only make same-origin GET requests for `/models/`, `/ort/`, `/samples/` and the app's own assets.
2. THE SYSTEM SHALL send the Content-Security-Policy of the contract from `vercel.json` and from `vite preview` (not `vite dev`), with `connect-src 'self' blob: data:` exactly, and keep the COOP/COEP headers.
3. IF the SDK cannot run without `'unsafe-eval'`, THEN THE SYSTEM SHALL add only that source to `script-src`, and the design SHALL explain why.
4. THE SYSTEM SHALL show the line "Your certificate is read on this device. It is never uploaded."

### Requirement 10: Reader screen

**User Story:** As a user reading an ancestor's certificate, I want to see the image next to the fields, see which ones to check, and fix them easily, on a phone or a computer.

#### Acceptance Criteria

1. THE SYSTEM SHALL show the reader as the app's main screen, under the existing title and tagline.
2. THE SYSTEM SHALL let the user pick a JPEG, PNG or WebP image with a file picker or by drag and drop, or choose one of the samples in `/samples/samples.json`, each shown with its source link and licence.
3. WHILE the models download on first use, THE SYSTEM SHALL show the progress in percent and MB; WHILE OCR runs, it SHALL show "Reading the certificate…" (05b: with the time it takes, see 10.13).
4. IF anything fails, THEN THE SYSTEM SHALL explain the problem in plain words and offer a "Try again" button.
5. THE SYSTEM SHALL show the image and the fields side by side, stacked below 768 px wide, with each found field's box outlined on the image.
6. THE SYSTEM SHALL draw a dashed outline for the boxes of fields that need review and for OCR lines with a score below 0.85, and SHALL highlight the selected field's box.
7. THE SYSTEM SHALL show each of the 12 fields with a plain-English title, an editable text box (typing uses `applyTypedText`), a "Please check" badge when `needsReview`, and a note saying where the text came from (read automatically / re-read from your box / typed by you).
8. WHEN the user chooses "Draw a box to re-read" for a field and drags on the image (mouse or touch), THE SYSTEM SHALL re-read that box on release; WHEN the user presses Esc, it SHALL cancel the drawing.
9. WHEN a cause field has text, THE SYSTEM SHALL show the glossary matches from `findTermsInText` (old term, first modern meaning, source title and year), or, if nothing matches, "We don't know this term. We never guess — check it with a doctor or a genealogy guide."
10. THE SYSTEM SHALL keep all user-facing text in `src/content/certificate-reader.ts` as `certificateReaderCopy`, and no string in it SHALL contain any of the risk rules' `BANNED_PHRASES`.
11. THE SYSTEM SHALL work at 375 px wide, use touch targets of at least 44 px, be usable with the keyboard alone, give the image alt text, respect `prefers-reduced-motion`, and follow the visual-style steering.
12. *(05b, U11)* THE SYSTEM SHALL give each "Draw a box to re-read" button an accessible name that includes its field (`aria-label="Draw a box to re-read: Full name"`; while drawing, "Cancel drawing: Full name"), with the visible text unchanged.
13. *(05b, U12)* WHILE OCR reads a page, THE SYSTEM SHALL say that it takes about half a minute: "Reading the certificate… This takes about half a minute." (in `certificateReaderCopy`).
14. *(05b)* THE SYSTEM SHALL show the sample certificates in the order of `/samples/samples.json`.

### Requirement 11: Behaviour on real scans *(05b)*

**User Story:** As a developer tuning the reader, I want the field locator checked on the real OCR output of the 20 test certificates, so that changes to the rules are measured on real geometry and not only on synthetic layouts.

#### Acceptance Criteria

1. THE SYSTEM SHALL keep the real OCR fixtures in `eval/ocr/pp-ocrv5-mobile-en/` unchanged (read-only test data).
2. WHEN `locateFields` reads any of these fixtures, THE SYSTEM SHALL not throw, SHALL output only words that are substrings of some input line's text, and SHALL give valid, ascending `lineIndexes`.
3. WHEN the lines of a fixture are shuffled, THE SYSTEM SHALL give the same `text` for every field.
4. WHEN `locateFields` reads `1912-margaret-w-kane.json`, THE SYSTEM SHALL give exactly the values in the 05b contract (fullName `Koargane Buske`, sex `Female`, dateOfBirth `March 15th 1832`, age `80 2`, birthplace `Forland`, fatherName `John Kant`, fatherBirthplace `Jraland`, motherMaidenName `Not Knoon`, motherBirthplace `Jrrland`, dateOfDeath `1912`, causeOfDeath `Canli Candiae dilitatin 2ds`, contributoryCause `''` with its label found).

## Step 05 criteria replaced in Revision 05b

Kept for history; these no longer apply.

- **Old 2.2** Tokens were whitespace-separated pieces only (no `.`/`,` or glued-digit splits); there were no sideways lines and no page line height.
- **Old 3.2** One-word stop labels used the same 5-letter fuzzy limit as every other phrase (contract issue C1: `COLOR` matched "colon").
- **Old 3.4** Line B had to be *directly below* A: `|B.x − A.x| ≤ h(A)`, aligned to A's line start rather than to the phrase's first token.
- **Old 3.6** Item numbers were 1–2 digit tokens only (no `5a.`, no letter markers, no lone "17.", no item fillers).
- **Old phrase lists** `FIELD_LABELS` included `12 NAME`, `13 BIRTHPLACE` and `15 BIRTHPLACE`; `STOP_LABELS` had 29 entries, `PRINTED_FILLERS` 11, `DATE_AGE_WORDS` 10 (dropped from dates and ages only).
- **Old 3.7 / 3.8** `h` was the raw height of the label's first line (no cap at `1.5·medianH`).
- **Old 4.1** The row band was `[labelBox.y − 0.6h, labelBox.y + labelBox.h + 0.6h]`.
- **Old 4.2** `stopX` (a) used label tokens anywhere in the row band; (b) used the `box.x` of every marker line right of `R`, with no tolerance (contract issue C3).
- **Old 4.3** Same-row words had no distance limits (no `10h` / `4h` walk).
- **Old 4.4** Below candidates needed `box.x ≥ (x of the label's first line) − h` (contract issue C2), were grouped with the `orderLines` rule, and the first row had to be within `4h` of the label's bottom.
- **Old 4.6** The first label token in a below row ended the walk, wherever it was.
- **Old 4.7 / 4.8** Multi-line fields read on through every row; dates had no "stop at the first empty row".
- **Old 4.9** Fillers, empty tokens and (for dates and age only) `DATE_AGE_WORDS` by exact match were dropped; `sex` kept every word.
- **Old 7.1** `ortOptions.backend: 'auto'` (WebGPU when available, with a WebAssembly fallback after a failure, an empty result or 120 s; deviation D4) and `ortOptions.wasmPaths: '/ort/'`.
- **Old 10.3** The reading message was "Reading the certificate…" only.
