# Step 05b — reader tuning on real scans: interface and acceptance criteria

Step 05 met its contract, but on real scans it read poorly. Claude ran the app's own OCR (PaddleOCR.js 0.4.2, `pp-ocrv5-mobile-en`, WebAssembly, detector capped at 1920 px) on all 20 certificates in `eval/certificates/`. The results are saved in `eval/ocr/pp-ocrv5-mobile-en/`. Claude then read every certificate by eye.

With the Step 05 rules, `locateFields` found 40 of the 225 handwritten answers and put text from the wrong place into 77 fields. With the rules below, on the same OCR output, it finds 106 and puts wrong text into 43. In this contract, "found" means the text is at least half the same as the truth.

What went wrong on the real scans:
- **Sideways margin text.** It produced boxes up to 1432 px tall, which broke reading order and label pairing.
- **Glued item numbers.** The OCR glues item numbers to labels: `3SEX`, `7.AGE`, `16.DATE OF DEATH`, `DEATH.AP`.
- **Labels merged with handwriting.** Merged label lines are 110–190 px tall, so every distance based on `h` was too large.
- **Values in other places.** Values sit under-left of the label, and right-column handwriting starts a few pixels left of the printed right column (C3). Causes start further left than their label (C2).
- **Numbered forms disagree.** "13. Birthplace" is the father's on the 1940s forms but "13. BIRTHPLACE OF MOTHER" on the 1910s forms; on the 1939 form the father's is "14. BIRTHPLACE". Fixed numbers are wrong; the label directly above decides.
- **Fuzzy one-word stops.** `COLOR` matched the handwritten "colon" (C1).
- **WebGPU.** It hung on a common Intel GPU (`DXGI_ERROR_DEVICE_HUNG`): 120 s of "Reading…" before the WebAssembly fallback. WebAssembly was faster on every run (25–45 s a page).

Everything in Step 05's contract stays in force unless this file replaces it.

## K — Kiro requirements
| ID | Requirement |
|---|---|
| K1 | Update the existing spec `.kiro/specs/certificate-reader/`: requirements (replace the field-locating and engine criteria), design (a "Revision 05b" section with the new rules and why; close deviation D4; fix the `cache` wording) and tasks (a new "05b" task group, all checked at the end). Keep the Step 05 history readable. |
| K2 | `src/core/certificate` stays pure TypeScript (no React, DOM, `fetch`, SDK). Same public API as Step 05, plus `export const NUMBERED_NAME_LABEL = 'NAME'`. |
| K3 | The property tests P1–P7 still pass with the new rules (extend the generator with the new layouts if needed). Add **P8**: adding any number of sideways lines (box `h > 1.5·w`, text with ≥ 3 visible characters) to a form changes no field's `text`. |
| K4 | Unit tests for every new rule below (one `describe` per rule number). Add `src/core/certificate/real-forms.test.ts`, which reads every file in `eval/ocr/pp-ocrv5-mobile-en/` with `node:fs`. For each one it checks four things: `locateFields` does not throw; every output word is a substring of some input line's text; `lineIndexes` are valid and ascending; shuffling the lines changes no `text`. It also checks the exact values for `1912-margaret-w-kane` listed under "Real fixtures". |
| K5 | No new dependencies. |
| K6 | Only touch: `.kiro/specs/certificate-reader/`, `src/core/certificate/`, `src/ocr/`, `src/ui/`, `src/content/certificate-reader.ts`. Do **not** modify `eval/`, `public/`, `kickoff/`, `.kiro/steering`, other `src/core/*` modules, `package.json`, `package-lock.json`, `vite.config.ts`, `vercel.json`, `scripts/`. Do not commit. |
| K7 | `npm run typecheck`, `npm test -- --run`, `npm run build`, `npm run validate:glossary` pass. Last action: create an empty `STEP05B_DONE` in the repo root. |

## O — OCR engine changes (`src/ocr/engine.ts`)
| ID | Requirement |
|---|---|
| O1' | Replaces O1. `ortOptions.backend: 'wasm'` always. Remove the WebGPU attempt, the fallback, `WEBGPU_STALL_MS` and the stall timeout. Keep worker mode, the verified download, `DETECTION_MAX_SIDE = 1920` (Claude measured `unclipRatio` 1.2 and a 2560 px cap: neither was better), the read queue and `dispose()`. |
| O9 | `ortOptions.wasmPaths` is the absolute same-origin URL `new URL('/ort/', location.origin).href`. With the path `'/ort/'` alone, `npm run dev` fails: Vite rewrites the SDK worker's same-origin dynamic import to `/ort/…jsep.mjs?import`, which it refuses for files in `public/`. Claude checked that the SDK starts in `npm run dev` with the absolute URL. Production stays same-origin, so the CSP is unchanged. |

## U — screen fixes
| ID | Requirement |
|---|---|
| U11 | Each "Draw a box to re-read" button has an accessible name that includes its field, e.g. `aria-label="Draw a box to re-read: Full name"`. The visible text is unchanged. |
| U12 | While reading, the progress text says it takes about half a minute ("Reading the certificate… This takes about half a minute."), in `certificateReaderCopy`. |

(Claude changed the order in `public/samples/samples.json` so that the certificate the reader handles best, Kane 1912, comes first. The screen must keep the file's order.)

## Phrase lists (all already normalized; use exactly these)
| field | `FIELD_LABELS` phrases |
|---|---|
| fullName | `FULL NAME`, `NAME OF DECEASED` |
| sex | `SEX` |
| dateOfBirth | `DATE OF BIRTH`, `BIRTH DATE` |
| age | `AGE` |
| birthplace | `BIRTHPLACE`, `PLACE OF BIRTH` |
| fatherName | `NAME OF FATHER`, `FATHERS NAME`, `FATHER NAME` |
| fatherBirthplace | `BIRTHPLACE OF FATHER`, `FATHERS BIRTHPLACE` |
| motherMaidenName | `MAIDEN NAME OF MOTHER`, `MOTHERS MAIDEN NAME`, `MAIDEN NAME` |
| motherBirthplace | `BIRTHPLACE OF MOTHER`, `MOTHERS BIRTHPLACE` |
| dateOfDeath | `DATE OF DEATH` |
| causeOfDeath | `CAUSE OF DEATH`, `IMMEDIATE CAUSE OF DEATH`, `IMMEDIATE CAUSE`, `DISEASE OR CONDITION DIRECTLY LEADING TO DEATH` |
| contributoryCause | `CONTRIBUTORY`, `OTHER CONDITIONS`, `OTHER SIGNIFICANT CONDITIONS` |

- **Removed** from Step 05: `12 NAME`, `13 BIRTHPLACE`, `15 BIRTHPLACE`. Rules 6 and 9 replace them.
- **`NUMBERED_NAME_LABEL`** = `NAME`. It is an extra fatherName phrase that only counts right after an item number (rule 6).
- **`STOP_LABELS`**, exactly these 66, in this order:
  - `PERSONAL AND STATISTICAL PARTICULARS`, `MEDICAL CERTIFICATE OF DEATH`, `MEDICAL CERTIFICATION`, `PLACE OF DEATH`, `COLOR OR RACE`, `COLOR`, `RACE`, `SINGLE MARRIED WIDOWED OR DIVORCED`, `SINGLE MARRIED`, `SINGLE WIDOWED`, `WIDOWED OR DIVORCED`
  - `IF LESS THAN`, `IF LESS`, `LESS THAN`, `OCCUPATION`, `USUAL OCCUPATION`, `TRADE PROFESSION`, `INDUSTRY OR BUSINESS`, `NAME OF EMPLOYER`
  - `THE ABOVE IS TRUE`, `THE ABOVE STATED`, `INFORMANT`, `ADDRESS`, `FILED`, `REGISTRAR`, `I HEREBY CERTIFY`, `HEREBY CERTIFY`, `DURATION`, `SIGNED`, `SPECIAL INFORMATION`, `MAJOR FINDINGS`, `PLACE OF BURIAL`, `DATE OF BURIAL`, `UNDERTAKER`
  - `LENGTH OF RESIDENCE`, `USUAL RESIDENCE`, `RESIDENCE`, `FULL NAME OF HOSPITAL`, `NAME OF HOSPITAL`, `NAME OF HUSBAND`, `HUSBAND OF`, `WIFE OF`, `SOCIAL SECURITY`, `DATE OF ONSET`, `INTERVAL BETWEEN ONSET AND DEATH`, `NAME OF OPERATION`
  - `AUTOPSY`, `WHERE WAS DISEASE CONTRACTED`, `IN DEATHS OF CHILDREN`, `PHYSICIAN`, `CITIZEN OF WHAT COUNTRY`, `ARMED FORCES`, `KIND OF BUSINESS`, `HOW LONG`, `STATE THE DISEASE CAUSING DEATH`, `HOW MANY`, `VETERAN`, `HOSPITAL OR INSTITUTION`
  - `GIVE ITS NAME INSTEAD`, `IF DEATH OCCURRED`, `NAVY OR ARMY`, `IF NONRESIDENT`, `USUAL PLACE OF ABODE`, `LESS`, `THAN`, `AGE OF HUSBAND`
- **`PRINTED_FILLERS`**, exactly these 23, in this order:
  - `STATE OR COUNTRY`, `STATE OR FOREIGN COUNTRY`, `CITY TOWN OR COUNTY`, `CITY OR TOWN`, `MONTH DAY YEAR`, `MONTH DAY AND YEAR`, `WAS AS FOLLOWS`, `WERE AS FOLLOWS`, `AS FOLLOWS`, `OF DECEASED`, `SECONDARY`, `WRITE THE WORD`, `TYPE OR PRINT`
  - `INCLUDE PREGNANCY WITHIN 3 MONTHS OF DEATH`, `IN YEARS LAST BIRTHDAY`, `ANTECEDENT CAUSES`, `AND RELATED CAUSES OF IMPORTANCE`, `CAUSES OF IMPORTANCE`, `IN ORDER OF ONSET`, `NOT RELATED TO PRINCIPAL CAUSE`, `INCLUDE PREGNANCY`, `PREGNANCY WITHIN`, `MONTHS OF DEATH`
- **`DATE_AGE_WORDS`** ("unit words"), exactly: `YEAR`, `YEARS`, `YRS`, `MONTH`, `MONTHS`, `MOS`, `DAY`, `DAYS`, `DS`, `HOUR`, `HOURS`, `HRS`, `HR`, `MINUTE`, `MINUTES`, `MIN`, `MINS`.
- **`MULTILINE_FIELDS`** (unchanged): `dateOfBirth`, `dateOfDeath`, `causeOfDeath`, `contributoryCause`.
- **`RIGHT_COLUMN_MARKERS`**: the phrases of `dateOfDeath`, `causeOfDeath` and `contributoryCause`, in that order, then `MEDICAL CERTIFICATE OF DEATH`, `MEDICAL CERTIFICATION`, `HEREBY CERTIFY`, `I HEREBY CERTIFY`.
- **Phrase list order**, used for tie-breaks: `FIELD_LABELS` in `FIELD_KEYS` order, then `NUMBERED_NAME_LABEL`, then `STOP_LABELS`, then `PRINTED_FILLERS`.

## Field locating (`locateFields`) — exact rules (replace Step 05 rules 1–12)

`orderLines`, `applyBoxReading`, `applyTypedText`, `boxFromDrag`, `cropRect`, `parseCertificateDate` and `parseAge` do not change.

### Preparing the lines

1. **Boxes.** `polyToBox` gives the axis-aligned box. For a line, `cy = y + h/2`.

2. **Sideways lines.** A line is ignored completely when its box has `h > 1.5·w` and its text has at least 3 non-whitespace characters. It gives no tokens, is never a label or a value, never appears in `lineIndexes` and is not counted in rule 4.

3. **Tokens.**
   1. Split each line's text on whitespace into words.
   2. Split each word after every run of `.` and `,` that has a letter or digit (`A–Z a–z 0–9`) directly before it and directly after it. Examples: `7.AGE` → `7.` `AGE`; `Oct.12,1855` → `Oct.` `12,` `1855`; `DEATH.AP` → `DEATH.` `AP`; `..190..` stays one piece.
   3. Split a piece that is 1–2 digits directly followed by a capital letter and at least two more characters from `A–Z a–z ' ’` (`3SEX` → `3` `SEX`).
   4. Every resulting token covers characters `[a, b)` of the line text of length `L`. Its box is `x0 = box.x + box.w·a/L`, `x1 = box.x + box.w·b/L`, with the line's `y` and `h`.
   5. `normalizeLabelToken` is unchanged. A token is *non-empty* when its normalized form is not `""`.

4. **Page line height.** `medianH` is the lower median (sorted ascending, element `⌊(n−1)/2⌋`) of the box heights `h > 0` of the lines that are not sideways and have at least one token. It is `+∞` if there are none.

### Finding labels

5. **Word matching.** A phrase word `W` matches a token `T` when `T === W`. It also matches when `W` has at least 5 letters (at least **6** letters for a one-word `STOP_LABELS` phrase) and the Levenshtein distance is ≤ 1. So `COLOR` never matches "colon", but `ADDRESS` matches `ADDBESS`.

6. **One-line matches.**
   1. On each line's non-empty tokens, find every place where a phrase matches.
   2. `NUMBERED_NAME_LABEL` (`NAME`, a fatherName label) counts only when the non-empty token directly before it on the line normalizes to 1–2 digits ("13. NAME", "12. Name").
   3. Accept candidates **longest first** (most words). Ties go field > stop > filler, then `FIELD_KEYS` order (non-field phrases last), then phrase list order, then leftmost start.
   4. Skip a candidate that shares a token with one already accepted.

7. **Two-line field labels.**
   1. Line B is *under* line A when `cy(B) > cy(A) + 0.5·h(A)` and `B.y − (A.y + A.h) ≤ h(A)`.
   2. A `FIELD_LABELS` phrase of `n ≥ 2` words may start at A's non-empty token `s` and run to A's last non-empty token (`m` words on A, `1 ≤ m < n`). It continues with B's first `n − m` non-empty tokens.
   3. It must also satisfy `|B.x − x0(token s)| ≤ 1.5·h(A)`. This alignment is to the phrase's first token, not to A's line start, because numbered forms indent the second line ("10. NAME OF" / "FATHER").
   4. Collect the candidates of **all** line pairs. Accept them longest first; ties go `FIELD_KEYS` order, phrase list order, `orderLines` position of A, then `s`.
   5. Skip a candidate if it shares a token with an already accepted two-line match. Also skip it if any one-line match it shares a token with has as many words or more. Otherwise, remove those one-line matches and accept it.

8. **Item markers.** Take a plain non-empty token that is either a number marker or a letter marker:
   - number marker: normalizes to 1–2 digits, or its text matches `/^\d{1,2}[a-z][.)]?$/i` (e.g. `5a.`);
   - letter marker: its text matches `/^\(?[a-hA-H][.)]$/` or `/^\([a-hA-H]\)$/` (e.g. `a.`, `(b)`, `c)`).

   The token's next non-empty token on the line must exist, and its previous non-empty token (if any) must not belong to a field match. Then:
   - if the next token belongs to a field or stop match, the token is an **item marker**: a label token that ends values but is never part of a `labelBox`;
   - if the next token belongs to a filler match, the token is treated as a filler.

   **Lone item number.** Also, take a line whose only non-empty token is plain and whose text is 1–2 digits with an optional `.`. Find the nearest other line to its right in the same row: `box.x > A.x + A.w − 1`, `|cy − cy(A)| ≤ 0.5·h(A)`, with at least one non-empty token. "Nearest" means smallest `box.x`; ties go to the lower line index. If that line's first non-empty token belongs to a field or stop match, the token is an item marker. Example: "17." beside "I HEREBY CERTIFY".

9. **Bare `BIRTHPLACE`.** Each one-line match of the one-word phrase `BIRTHPLACE` may be reassigned:
   1. Let `cy` and `h` be those of its token's line (raw height).
   2. Among all other field matches `o`, let `ocy` be the `cy` of the line of `o`'s last token. Consider only matches with `ocy < cy − 0.5h`, `cy − ocy ≤ 6h` and `|x0(o's first token) − x0(the BIRTHPLACE token)| ≤ 3h`.
   3. Take the one with the largest `ocy`; ties go to the smallest x difference.
   4. If it is a fatherName label (including `NAME`), the match becomes a **fatherBirthplace** label. If it is a motherMaidenName label, it becomes a **motherBirthplace** label. Otherwise it stays birthplace.

10. **Which label.**
    1. For each field, among its matches (after rule 9), the label is the one with the most words. Ties go to the first in reading order: the `orderLines` position of its first token's line, then token position.
    2. Every other field match, every stop match and every item marker is a *label token*.
    3. `labelBox` is the union of the label's token boxes.
    4. **`h = min(height of the label's first line, 1.5·medianH)`**.
    5. `R` is the right edge of `labelBox`; `T` and `B` are its top and bottom; `LC = T + labelBox.h/2`.

### Reading the value

11. **Right-column markers.** Markers are the accepted field and stop matches whose phrase is in `RIGHT_COLUMN_MARKERS`. `topMarkerCy` is the smallest `cy` of the line of a marker's first token (`+∞` if none).

12. **`stopX`** is the smallest of:
    - (a) the `x0` of every label token with `x0 > R` on a line whose `cy` lies in `[T, B]`;
    - (b) only when the label's phrase is not a marker and `LC > topMarkerCy`: for each marker whose first token has `x0 > R`, that `x0 − 2h`. This is the medical-column edge, with a tolerance for handwriting that starts a little left of the printed column (C3).

    If none applies, `stopX` is `+∞`.

13. **Beside words.**
    1. Look at lines with `cy ∈ [LC − 0.6h, LC + 0.6h]`.
    2. Take their tokens with `x0 ≥ R − h` and `x0 < stopX`. Skip label tokens. On a line that holds this label's tokens, take only tokens after its last label token.
    3. Sort by `x0`; ties go line top, line index, token position.
    4. Walk the tokens that pass the keep test (rule 15), in that order:
       - The first one must start within **10h** of `leftEnd`. `leftEnd` is the largest of `R` and the `x1` of every other token (any kind) with `x1 ≤ its x0`, on its own line or on one of the label's lines.
       - Each next one must start within **4h** of the previous kept token's `x1`.
       - Stop at the first that fails.

14. **Below words.** These are used when the field is in `MULTILINE_FIELDS`, or when no beside word was kept.
    1. **Left edge.** `leftX = min(segX, x0 of the label's first token) − 2h`. Here `segX` is the `x1` of the last label token, not of this label, that comes before the label's first token on the label's first line. If there is none, `segX` is that line's `box.x`.
    2. **Eligible tokens and candidate lines.** A token is eligible when `x0 ∈ [leftX, stopX)`. On the label's lines, only tokens after the label count. Candidate lines have `cy ∈ (LC + 0.6h, B + 12h]` and at least one eligible token.
    3. **Rows.** Group candidate lines into rows. Sort by `cy`, then `box.x`, then index. A line joins the current row when its `cy ≤ cy(row's first line) + 0.5·min(h(row's first line), h)`.
    4. **Walk.** Walk the rows top-down with `prevCy = max(B, LC + 0.6h)` and `colStop = stopX`:
       - Stop when a row's `cy` (of its first line) is greater than `prevCy + 4h`. Otherwise set `prevCy` to the row's `cy`.
       - The row's tokens are its eligible tokens with `x0 < colStop`, sorted as in rule 13.
       - Read them in order. A label token with `x0 ≤ R + 4h` ends the whole walk; what was taken before stays. A label token further right sets `colStop` to its `x0` and ends only this row: printed text to the right, such as "If LESS than 1 day", narrows the column.
       - Tokens that pass the keep test are taken.
    5. **When to stop.**
       - A field not in `MULTILINE_FIELDS` stops after the first row that gave a word.
       - `dateOfBirth`, `dateOfDeath` and `age` stop at the first row that gives no word, once any word (beside or below) has been taken.

15. **Keep test and cleaning.**
    1. A token is kept when all of these hold:
       - it is plain (not a label, filler or item token);
       - it is non-empty;
       - in `dateOfBirth`, `dateOfDeath`, `age`, `causeOfDeath` and `contributoryCause`, it is not a unit word. A unit word normalizes to an entry of `DATE_AGE_WORDS`, or is within Levenshtein 1 of an entry of at least 5 letters (`MOTH` → `MONTH`);
       - for `age`, its original text contains a digit.
    2. For `sex`, only the first taken word is used.
    3. `text` is the taken tokens (beside, then below) joined by one space, with leading and trailing spaces and characters from `.,:;*()[]-_'"` stripped.
    4. `score`, `box`, `lineIndexes`, `needsReview` and `source` follow the Step 05 definitions.
    5. A field whose label is not found gets `{ text: '', score: 0, lineIndexes: [], needsReview: true, source: 'auto' }`, with no `box` and no `labelBox`.

## Real fixtures (`eval/ocr/pp-ocrv5-mobile-en/`, already in the repo — do not edit)

Each file has the form `{ source, engine, captured, width, height, lines: OcrLine[] }`: one per certificate in `eval/certificates/`, read in the browser by the app's own engine.

Exact values `real-forms.test.ts` must check for `1912-margaret-w-kane.json`. These are OCR spellings, kept as read; they are what the rules produce:

| field | `text` |
|---|---|
| fullName | `Koargane Buske` |
| sex | `Female` |
| dateOfBirth | `March 15th 1832` |
| age | `80 2` |
| birthplace | `Forland` |
| fatherName | `John Kant` |
| fatherBirthplace | `Jraland` |
| motherMaidenName | `Not Knoon` |
| motherBirthplace | `Jrrland` |
| dateOfDeath | `1912` |
| causeOfDeath | `Canli Candiae dilitatin 2ds` |
| contributoryCause | `''` (label found, nothing written) |

## Acceptance (Claude)
1. The spec files are updated as described in K1.
2. All K7 commands pass.
3. Claude's hidden suites pass:
   - the Step 05 suite, updated for the new lists and rules;
   - new tests for each rule above;
   - an exact comparison of every field's `text` and `lineIndexes` on all 20 real fixtures with Claude's reference implementation;
   - a comparison with that reference on thousands of random forms.
4. In a real browser:
   - `npm run preview`: a sample is read on WebAssembly with no WebGPU attempt; the Kane sample shows the values above; the re-read buttons have their field names.
   - `npm run dev`: a sample is read end to end.
5. The diff only touches the K6 paths.
