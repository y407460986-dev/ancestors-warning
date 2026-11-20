# Implementation Plan

Only the paths in K6 may change. Field locating is pure TypeScript in `src/core/certificate/`; OCR in `src/ocr/`; screens in `src/ui/`; copy in `src/content/certificate-reader.ts`.

- [x] 1. Set up the certificate core: types, phrase lists, geometry, tokens
  - [x] 1.1 Create `types.ts` and `phrases.ts` with the exact contract types and lists (frozen), and export them from `index.ts`, keeping `MODULE_NAME`
    - _Requirements: 1.2, 1.3, 1.4_
  - [x] 1.2 Implement `polyToBox`, `orderLines` (with the shared row rule), `boxFromDrag`, `cropRect` in `geometry.ts`
    - _Requirements: 2.1, 5.1, 5.4–5.6_
  - [x] 1.3 Implement `normalizeLabelToken`, tokenizing with proportional boxes and the bounded Levenshtein in `tokens.ts`
    - _Requirements: 2.2, 2.3_
  - [x] 1.4 Write `geometry.test.ts` and `tokens.test.ts`
    - _Requirements: 2.1–2.3, 5.1, 5.4–5.6_

- [x] 2. Implement label finding
  - [x] 2.1 Implement one-line matching, two-line labels, item numbers, right-column markers and label choice in `labels.ts`
    - _Requirements: 3.1–3.8_
  - [x] 2.2 Write `labels.test.ts` (fuzzy limit, longest-first and tie order, two-line labels, item numbers, label choice)
    - _Requirements: 3.1–3.8_

- [x] 3. Implement field values
  - [x] 3.1 Implement `locateFields` in `locate.ts` (row band, stopX, same-row words, below rows, cleaning, missing labels)
    - _Requirements: 4.1–4.13, 1.5_
  - [x] 3.2 Write `locate.test.ts` with layouts copied from the 1910s US standard, 1911 Pennsylvania and 1947 Pennsylvania forms, one test per rule
    - _Requirements: 4.1–4.13_

- [x] 4. Implement edits and parsers
  - [x] 4.1 Implement `applyBoxReading` and `applyTypedText` in `edit.ts`, and `parseCertificateDate` and `parseAge` in `parse.ts`
    - _Requirements: 5.2, 5.3, 6.1–6.7_
  - [x] 4.2 Write `edit.test.ts` and `parse.test.ts`
    - _Requirements: 5.2, 5.3, 6.1–6.7_

- [x] 5. Write property-based tests in `certificate.property.test.ts`
  - [x] 5.1 Write the form generator
    - _Requirements: 1.5_
  - [x] 5.2 Write property test for shuffle invariance
    - **Property 1: Shuffling the lines changes nothing (P1)**
    - **Validates: Requirements 1.5, 3.3, 3.7, 4.3**
  - [x] 5.3 Write property test for translation and scale invariance
    - **Property 2: Translating or scaling the page changes nothing (P2)**
    - **Validates: Requirements 3.4, 4.1–4.5**
  - [x] 5.4 Write property test for never inventing text
    - **Property 3: The locator never invents text (P3)**
    - **Validates: Requirements 4.10, 4.13**
  - [x] 5.5 Write property test for the review flag
    - **Property 4: Review flag follows text and score (P4)**
    - **Validates: Requirements 4.11, 4.12**
  - [x] 5.6 Write property test for `orderLines`
    - **Property 5: `orderLines` is a permutation (P5)**
    - **Validates: Requirement 5.1**
  - [x] 5.7 Write property test for the parsers
    - **Property 6: Parsers never throw and stay in range (P6)**
    - **Validates: Requirements 6.2, 6.6, 6.7**
  - [x] 5.8 Write property test for edits and crops
    - **Property 7: Edits are well-formed (P7)**
    - **Validates: Requirements 5.2–5.6**

- [x] 6. Implement the OCR layer
  - [x] 6.1 Write `src/ocr/models.ts` (registry with the measured bytes and SHA-256) and `src/ocr/adapter.ts` (`toOcrLines`), with `models.test.ts` and `adapter.test.ts`
    - _Requirements: 7.6, 7.7_
  - [x] 6.2 Implement `src/ocr/download.ts` (verified download with progress) and `src/ocr/engine.ts` (`createOcrEngine`, worker mode, `/ort/`, blob URLs of verified archives), and the main-thread stand-ins
    - _Requirements: 7.1–7.5, 7.8, 9.1_

- [x] 7. Prepare model and runtime files, headers and build
  - [x] 7.1 Write `scripts/fetch-models.mjs` and `scripts/copy-ort-assets.mjs`; add `predev`/`prebuild`; update `.gitignore`
    - _Requirements: 8.1–8.5_
  - [x] 7.2 Update `vite.config.ts` (dev/preview headers, CSP on preview, SDK worker bundling, main-thread stand-ins) and `vercel.json` (CSP, COOP/COEP)
    - _Requirements: 9.1–9.3_

- [x] 8. Build the reader screen
  - [x] 8.1 Write `src/content/certificate-reader.ts` (`certificateReaderCopy`) and `src/ui/copy.test.ts` (no banned phrases, required sentences)
    - _Requirements: 9.4, 10.9, 10.10_
  - [x] 8.2 Build `src/ui/` components (picker with samples, progress, image with boxes and drawing, field cards with glossary notes) and mount the reader in `App.tsx`; theme tokens in `index.css`
    - _Requirements: 10.1–10.11, 7.8_

- [x] 9. Final checkpoint
  - Run `npm run typecheck`, `npm test -- --run`, `npm run build`, `npm run validate:glossary`, and fix any failure
  - Run the scripted browser check against `npm run preview` (isolation, CSP, same-origin requests, a sample read end to end, box re-read, typing, 375 px) and record the results in design.md
  - Confirm the diff only touches the K6 paths
  - _Requirements: 7.1–7.5, 9.1–9.3, 10.1–10.11_

## 05b — reader tuning on real scans

Contract: `kickoff/acceptance/05b-reader-tuning.md`. Only these paths may change: `.kiro/specs/certificate-reader/`, `src/core/certificate/`, `src/ocr/`, `src/ui/`, `src/content/certificate-reader.ts`. The real OCR fixtures in `eval/ocr/pp-ocrv5-mobile-en/` are read-only. No new dependencies; no commit.

- [x] 10. Update the spec for Revision 05b
  - [x] 10.1 requirements.md: replace the field-locating criteria (Requirements 2–4) and the engine criterion 7.1; add 1.6, 10.12–10.14 and Requirement 11; keep the replaced Step 05 criteria in a history section
    - _Requirements: 2.1–2.7, 3.1–3.12, 4.1–4.13, 7.1, 11.1–11.4_
  - [x] 10.2 design.md: add the "Revision 05b" section (why, phrase lists, rules 1–15, engine, screen, contract issues C4–C13), close deviation D4, fix the `cache` wording, mark the Step 05 algorithm sections as replaced, add P8
    - _Requirements: 2–4, 7.1_

- [x] 11. Phrase lists and tokens (rules 1–5)
  - [x] 11.1 Replace the phrase lists in `phrases.ts` with the 05b lists (66 stop labels, 23 fillers, 17 unit words), add `NUMBERED_NAME_LABEL` and export it from `index.ts`
    - _Requirements: 1.4, 1.6_
  - [x] 11.2 In `tokens.ts`: sideways lines (rule 2), the `.`/`,` and glued-digit splits (rule 3), the page line height (rule 4), the 6-letter fuzzy limit for one-word stop labels (rule 5)
    - _Requirements: 2.1–2.7, 3.1_
  - [x] 11.3 Rewrite `tokens.test.ts` with one `describe` per rule (1–5)
    - _Requirements: 2.1–2.7, 3.1_

- [x] 12. Label finding (rules 6–11)
  - [x] 12.1 In `labels.ts`: `NUMBERED_NAME_LABEL`, the new tie order and phrase list order (rule 6), two-line labels aligned to the phrase's first token (rule 7), item markers, item fillers and lone item numbers (rule 8), bare BIRTHPLACE (rule 9), label choice (rule 10), markers (rule 11)
    - _Requirements: 3.2–3.12_
  - [x] 12.2 Rewrite `labels.test.ts` with one `describe` per rule (6–11)
    - _Requirements: 3.2–3.12_

- [x] 13. Reading values (rules 12–15)
  - [x] 13.1 In `locate.ts`: `h` capped at `1.5·medianH`, `stopX` (rule 12), the beside walk (rule 13), the below walk with `leftX`, rows, `colStop` and stop conditions (rule 14), the keep test with unit words and cleaning (rule 15)
    - _Requirements: 3.11, 4.1–4.13_
  - [x] 13.2 Rewrite `locate.test.ts` with one `describe` per rule (12–15); update `forms.test.ts` and `test-fixtures.ts` for the new rules
    - _Requirements: 4.1–4.13_

- [x] 14. Tests on real OCR output and properties
  - [x] 14.1 Add `real-forms.test.ts`: every fixture in `eval/ocr/pp-ocrv5-mobile-en/` read with `node:fs` (no throw, no invented words, valid ascending `lineIndexes`, same texts after shuffles) and the exact 1912 Kane values
    - _Requirements: 11.1–11.4_
  - [x] 14.2 Extend the form generator with the 05b layouts (glued and indented item numbers, letter markers, lone item numbers, `NAME OF DECEASED`) and keep P1–P7 passing
    - **Property 1–7 (P1–P7)**
    - _Requirements: 1.5, 2.7, 3.4–3.11, 4.1–4.13, 5.1–5.6, 6.2–6.7_
  - [x] 14.3 Write property test for sideways lines
    - **Property 8: Sideways lines change nothing (P8)**
    - **Validates: Requirement 2.2**

- [x] 15. Engine and screen
  - [x] 15.1 In `src/ocr/engine.ts`: `backend: 'wasm'` always, remove the WebGPU attempt, the fallback, `WEBGPU_STALL_MS` and the stall timeout; `wasmPaths = new URL('/ort/', location.origin).href`; keep worker mode, the verified download, `DETECTION_MAX_SIDE`, the read queue and `dispose()`
    - _Requirements: 7.1_
  - [x] 15.2 U11: accessible names with the field on every draw button; U12: the reading message in `certificateReaderCopy`; update `copy.test.ts`
    - _Requirements: 10.12, 10.13, 10.14_

- [x] 16. 05b checkpoint
  - Run `npm run typecheck`, `npm test -- --run`, `npm run build`, `npm run validate:glossary`, and fix any failure
  - Browser check: `npm run preview` reads the Kane sample on WebAssembly with no WebGPU attempt, shows the contract's Kane values, and the re-read buttons carry their field names; `npm run dev` reads a sample end to end. Record the results in design.md
  - Confirm the diff only touches the K6 paths of the 05b contract
  - _Requirements: 7.1, 10.12–10.14, 11.4_
