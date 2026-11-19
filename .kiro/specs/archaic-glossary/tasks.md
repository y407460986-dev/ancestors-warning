# Implementation Plan

Code in `src/core/glossary/` (pure TypeScript, only the `src/core/graph` and `src/core/rules` public APIs, no new dependencies). Data in `src/data/archaic-terms.json`. Command in `scripts/validate-glossary.mjs`.

- [x] 1. Set up types, sources and normalization
  - [x] 1.1 Create `types.ts` (contract types) and `sources.ts` (`ALLOWED_SOURCES`, frozen `ALLOWED_SOURCE_URLS`)
    - _Requirements: 8.1, 1.4_
  - [x] 1.2 Implement `normalizeTerm` and `tokensOf` in `normalize.ts`
    - _Requirements: 2.1–2.4_
  - [x] 1.3 Write `normalize.test.ts`: the contract examples and each step in order
    - _Requirements: 2.1, 2.2_

- [x] 2. Implement the validator
  - [x] 2.1 Implement `validateGlossary` in `validate.ts` (all checks, one readable message per problem, duplicate keys across entries; never throws)
    - _Requirements: 6.1–6.9_
  - [x] 2.2 Write `validate.test.ts`: a minimal valid glossary and every negative case from the contract
    - _Requirements: 6.1–6.9_

- [x] 3. Write the glossary data
  - [x] 3.1 Write `src/data/archaic-terms.json` with every must-have row and at least 80 entries in total, citing only allowed sources
    - _Requirements: 1.1–1.9_
  - [x] 3.2 Check with a one-off script that every Dunglison-cited entry's term or a variant appears in the 1903 full text; re-source or drop entries that fail
    - _Requirements: 1.5_

- [x] 4. Implement data access and lookups
  - [x] 4.1 Implement `data.ts` (`getGlossary`, deep-frozen JSON), and `levenshtein.ts` and `lookup.ts` (`lookupTerm` with exact and fuzzy matching, `findTermsInText` with longest match)
    - _Requirements: 3.1–3.3, 4.1–4.6, 5.1–5.6, 8.2_
  - [x] 4.2 Export the public API from `index.ts`, keeping `MODULE_NAME`
    - _Requirements: 8.1–8.3_
  - [x] 4.3 Write `lookup.test.ts`: exact lookups, every must-have row and variant, fuzzy boundaries and ambiguity, the scanner example and longest match
    - _Requirements: 1.2, 3.1–3.3, 4.1–4.5, 5.1–5.5_
  - [x] 4.4 Write `data.test.ts`: ≥ 80 entries, frozen data, a clean validator run, sources consistent with their urls, no banned phrases, the "cancer of uterus" note, ICD-10 codes in notes
    - _Requirements: 1.1, 1.3, 1.4, 1.6–1.8, 6.10, 8.2_

- [x] 5. Implement the `validate:glossary` command
  - [x] 5.1 Write `scripts/validate-glossary.mjs` (Node 24 type stripping plus an extensionless-import resolve hook) and point the `validate:glossary` line in `package.json` at it
    - _Requirements: 7.1–7.5_
  - [x] 5.2 Run it on the real data (exit 0) and on a deliberately broken temporary copy (non-zero exit, readable messages)
    - _Requirements: 7.2–7.4_

- [x] 6. Soften the risk-rules reassurance
  - [x] 6.1 Change `REASSURANCE` in `src/core/rules/copy.ts` to the "Many people …" sentence, and assert the exact sentence in `shared.test.ts`
    - _Requirements: 9.1, 9.2_

- [x] 7. Write property-based tests in `glossary.property.test.ts`
  - [x] 7.1 Write property test for idempotent normalization
    - **Property 1: Normalization is idempotent (P1)**
    - **Validates: Requirements 2.1, 2.3**
  - [x] 7.2 Write property test for exact lookups of every term and variant
    - **Property 2: Every term and variant looks up exactly to its own entry (P2)**
    - **Validates: Requirements 3.2, 3.3, 1.9**
  - [x] 7.3 Write property test for non-keys
    - **Property 3: Non-keys never return exact (P3)**
    - **Validates: Requirements 4.5**
  - [x] 7.4 Write property test for text scanning
    - **Property 4: Text matches never overlap and appear in text order (P4)**
    - **Validates: Requirements 5.1–5.4**
  - [x] 7.5 Write property test for lookups never throwing
    - **Property 5: Lookups never throw (P5)**
    - **Validates: Requirements 2.4, 4.6, 5.6**
  - [x] 7.6 Write property test for fuzzy limits
    - **Property 6: Fuzzy matches stay within the contract's limits (P6)**
    - **Validates: Requirements 4.1–4.4**
  - [x] 7.7 Write property test for the validator
    - **Property 7: The validator finds every injected problem (P7)**
    - **Validates: Requirements 6.1–6.10**

- [x] 8. Final checkpoint
  - Run `npm run typecheck`, `npm test -- --run`, `npm run build` and `npm run validate:glossary`, and fix any failure
  - Confirm that only the paths allowed by K6 changed, and that `src/core/glossary/` imports only `../graph`, `../rules` and the data file (plus `vitest`/`fast-check` in tests)
  - _Requirements: 10.1, 10.2_
