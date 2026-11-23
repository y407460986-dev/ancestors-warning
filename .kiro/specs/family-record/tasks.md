# Implementation Plan

Core code lives in `src/core/record/` (pure TypeScript, only the public APIs of `src/core/graph`, `glossary` and `certificate`; no React, DOM, `window`, `document`, `indexedDB`, `crypto` or Dexie). Storage is in `src/storage/`, screens in `src/ui/`, new copy in `src/content/family-record.ts`. No new dependencies. Only the K6 paths change.

- [x] 1. Set up the core module
  - [x] 1.1 Create `types.ts` (all public types, exactly as in the contract), `result.ts` (`ok`, `fail`) and `text.ts` (`clean`, `normalizeName`, `lettersOnly`, `levenshtein`, `compareIds`)
    - _Requirements: 6.1, 6.4, 6.10, 8.1, 8.4_
  - [x] 1.2 Create `index.ts` exporting the contract's API and `MODULE_NAME = 'core/record'`
    - _Requirements: 8.5_

- [x] 2. Implement export and import
  - [x] 2.1 Implement `serialize.ts`: `createRecord`, `exportRecord`, `importRecord` with every R2 check in order
    - _Requirements: 1.1–1.12_
  - [x] 2.2 Write `serialize.test.ts` (describe R1, describe R2): round trip, each invalid case, unused source, `"__proto__"` ids
    - _Requirements: 1.1–1.12_

- [x] 3. Implement parents and relatives
  - [x] 3.1 Implement `relatives.ts`: `PLACEHOLDER_NAMES`, `attachParent` (R3), `addRelative` (R4)
    - _Requirements: 2.1–2.9, 3.1–3.10_
  - [x] 3.2 Write `relatives.test.ts` (describe R3, describe R4): every rank and tie-break, placeholder restore, pass-through errors, sibling with 0/1/2 parents, placeholder id checks
    - _Requirements: 2.1–2.9, 3.1–3.10_

- [x] 4. Implement kinship
  - [x] 4.1 Implement `kinship.ts`: `A(X)` with the 12-generation limit, `kinshipOf` with keys and sides
    - _Requirements: 4.1–4.7_
  - [x] 4.2 Write `kinship.test.ts` (describe R5): every key, sibling vs half-sibling, great-grand levels, sides, the generation limit
    - _Requirements: 4.1–4.7_

- [x] 5. Implement conditions and certificate people
  - [x] 5.1 Implement `conditions.ts`: `draftConditions` (R6), `conditionFromDraft` (R7)
    - _Requirements: 5.1–5.6_
  - [x] 5.2 Implement `certificate-people.ts`: `parseSex` (R8), `certificatePeople` (R9), `proposeFromCertificate` (R10)
    - _Requirements: 6.1–6.10_
  - [x] 5.3 Write `conditions.test.ts` (describe R6, describe R7) and `certificate-people.test.ts` (describe R8, R9, R10, with the Kane 1912 fields)
    - _Requirements: 5.1–5.6, 6.1–6.10_

- [x] 6. Implement applying a certificate
  - [x] 6.1 Implement `apply.ts`: `applyCertificate` (R11), all or nothing
    - _Requirements: 7.1–7.10_
  - [x] 6.2 Write `apply.test.ts` (describe R11): every step and error, placeholder replacement through a sibling link, no effect on failure
    - _Requirements: 7.1–7.10_

- [x] 7. Write property-based tests in `record.property.test.ts`
  - [x] 7.1 Write generators: person inputs, field texts, random operation sequences over a record, small random families, glossary-flavoured texts
    - _Requirements: 8.2_
  - [x] 7.2 Write property test for the export → import round trip
    - **Property 1: Export → import round trip (P1)**
    - **Validates: Requirements 1.2, 1.3, 1.12, 7.9**
  - [x] 7.3 Write property test for purity and failures without effect
    - **Property 2: Pure, and failures have no effect (P2)**
    - **Validates: Requirements 7.10, 8.2, 8.3**
  - [x] 7.4 Write property test for valid families and grounded sources
    - **Property 3: Valid family and grounded sources (P3)**
    - **Validates: Requirements 2.4, 2.9, 3.10, 7.2, 7.6, 7.8, 7.9**
  - [x] 7.5 Write property test for kinship and the coefficient
    - **Property 4: Kinship agrees with the coefficient (P4)**
    - **Validates: Requirements 4.1–4.5**
  - [x] 7.6 Write property test for drafts
    - **Property 5: Drafts come from the glossary (P5)**
    - **Validates: Requirements 5.1–5.4**
  - [x] 7.7 Write property test for conditions from drafts
    - **Property 6: Conditions only carry glossary data for exact matches (P6)**
    - **Validates: Requirements 5.5, 5.6, 8.4**

- [x] 8. Write the copy
  - [x] 8.1 Create `src/content/family-record.ts` (`familyRecordCopy`): navigation, forms, errors for every `GraphErrorCode`, category and certainty labels, heritability words, `kinshipLabel`, the six required sentences
    - _Requirements: 4.8, 11.3, 12.2, 12.3, 12.6, 16.1–16.3_
  - [x] 8.2 Write `src/ui/family-record-copy.test.ts`: the whole kinship table, the required sentences, every error code, no banned phrase
    - _Requirements: 4.8, 16.2, 16.3_

- [x] 9. Implement storage
  - [x] 9.1 Create `src/storage/record-store.ts` (Dexie `ancestors-warning`, table `records`, row `family`): load, store, delete
    - _Requirements: 15.1, 15.2, 15.4, 15.7_

- [x] 10. Implement the screens
  - [x] 10.1 Create screen helpers `person-form.ts`, `condition-form.ts`, `review-state.ts`, `family-view.ts`, `download.ts`, `ui-classes.ts`, and tests for the U3 order and the U6 save rule (`family-view.test.ts`, `condition-form.test.ts`)
    - _Requirements: 10.2, 12.4, 12.5, 15.5_
  - [x] 10.2 Create `use-family-record.ts` (load, commit with queued saves, start over, replace, delete everything)
    - _Requirements: 15.2–15.4, 15.7_
  - [x] 10.3 Update `App.tsx`: navigation with `aria-current`, status line, the three views, reader kept mounted (the title and tagline in `src/content/app-shell.ts` stay as they are; the new copy is in `family-record.ts`)
    - _Requirements: 9.1–9.3_
  - [x] 10.4 Create `FamilyPage.tsx`, `StartForm.tsx`, `PersonFields.tsx`, `AddRelativeForm.tsx`, `PersonCard.tsx`, `ConfirmDialog.tsx`, `DataPanel.tsx`, `BrokenRecordPanel.tsx`
    - _Requirements: 9.4, 9.5, 10.1–10.4, 11.1–11.5, 15.5–15.8_
  - [x] 10.5 Create `ConditionForm.tsx`, `DraftNotes.tsx`, `CategorySelect.tsx`
    - _Requirements: 12.1–12.7_
  - [x] 10.6 Add the optional `renderActions` prop to `CertificateReader.tsx`; create `AddToFamily.tsx`, `CertificateReview.tsx` and `ReviewParts.tsx`
    - _Requirements: 9.3, 13.1–13.8_
  - [x] 10.7 Create `QuestionsPage.tsx`
    - _Requirements: 9.6, 14.1–14.5_
  - [x] 10.8 Add the fade-in and focus styles to `src/index.css` (respecting reduced motion)
    - _Requirements: 16.5_

- [x] 11. Final checkpoint
  - Run `npm run typecheck`, `npm test -- --run`, `npm run build` and `npm run validate:glossary`, and fix any failure
  - Confirm `src/core/record/` imports only the four cores, and that only K6 paths changed
  - Check in Chrome with `npm run preview`: start with yourself; add parents, a grandparent and a sibling; add conditions by hand including a glossary term; read the Kane sample and add her as a great-grandmother with her parents; see the questions with citations and relatives; reload; export, delete everything, import; only same-origin requests; 375 px wide
  - _Requirements: 8.1, 9–16_
