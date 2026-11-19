# Implementation Plan

All code lives in `src/core/rules/` (pure TypeScript, only the `src/core/graph` public API, no React or browser APIs, no new dependencies). Tests call the public API in `src/core/rules/index.ts`.

- [x] 1. Set up types, constants and shared helpers
  - [x] 1.1 Create `types.ts`, `categories.ts` (`CONDITION_CATEGORIES`, `hasCategory`) and `banned-phrases.ts` (`BANNED_PHRASES`, `findBannedPhrases`)
    - Types exactly as in the contract; constants frozen; 18 categories in contract order
    - _Requirements: 10.2, 11.4, 1.11_
  - [x] 1.2 Create `age.ts` (`effectiveAgeBelow`) and `context.ts` (`createRuleContext`: me, cached degrees, sorted blood relatives)
    - _Requirements: 1.1, 1.9, 1.10, 2.1, 2.2, 2.3_
  - [x] 1.3 Create `copy.ts` (all wording) and `finding.ts` (`buildFinding`, certainty and reason, sorted unique relatives, citation copy)
    - _Requirements: 1.4, 1.5, 1.8, 2.4–2.8, 10.3–10.6_
  - [x] 1.4 Create `evaluate.ts` (`evaluateRules`, `CITATIONS`) and export the public API from `index.ts`, keeping `MODULE_NAME`
    - _Requirements: 1.1, 1.2, 1.3, 11.1, 11.2_
  - [x] 1.5 Create `test-fixtures.ts` (standard family, `cond`, finding helpers) and write `shared.test.ts` for ages, certainty (including 1949/1950), ordering, me `null`, the exact constants and citations, and the fixture's degrees
    - _Requirements: 1.1–1.5, 2.1–2.8, 10.2, 11.1, 11.4_

- [x] 2. Implement R1 colorectal
  - [x] 2.1 Implement `r1-colorectal.ts` with `citation`, thresholds and `evaluateR1`, and register it
    - _Requirements: 3.1–3.6, 11.3, 11.5_
  - [x] 2.2 Write `r1-colorectal.test.ts`: (a) and (b) questions, 59/60 boundary, age-at-death fallback, youngest age in the text, two FDRs, advanced adenoma, non-FDRs, me and spouse ignored
    - _Requirements: 3.1–3.6_

- [x] 3. Implement R2 Lynch pattern
  - [x] 3.1 Implement `r2-lynch.ts` with `citation`, thresholds and `evaluateR2`, and register it
    - _Requirements: 4.1–4.5, 11.3, 11.5_
  - [x] 3.2 Write `r2-lynch.test.ts`: trigger, 49/50 boundary, fewer than 3, no degree-1 hub, no successive generations, me counted as `'self'`, non-Lynch cancers and spouses ignored
    - _Requirements: 4.1–4.4_

- [x] 4. Implement R3 breast/ovarian
  - [x] 4.1 Implement `r3-breast-ovarian.ts` with `citation`, points, sides and `evaluateR3`, and register it
    - _Requirements: 5.1–5.7, 11.3, 11.5_
  - [x] 4.2 Write `r3-breast-ovarian.test.ts`: score 8 boundary, 49/50 points boundary, male breast cancer, sides scored separately, siblings on both sides, highest-side contributors, no recorded parents, `'distant'`, me and spouse ignored
    - _Requirements: 5.1–5.6_

- [x] 5. Implement R4 early heart disease
  - [x] 5.1 Implement `r4-early-heart-disease.ts` with `citation`, thresholds and `evaluateR4`, and register it
    - _Requirements: 6.1–6.5, 11.3, 11.5_
  - [x] 5.2 Write `r4-early-heart-disease.test.ts`: male 54/55, female 64/65, unknown sex uses 55, age-at-death fallback, degree 2 ignored
    - _Requirements: 6.1–6.5_

- [x] 6. Implement R5 young sudden death
  - [x] 6.1 Implement `r5-sudden-death.ts` with `citation`, threshold and `evaluateR5`, and register it
    - _Requirements: 7.1–7.3, 11.3, 11.5_
  - [x] 6.2 Write `r5-sudden-death.test.ts`: 49/50 boundary, degree 1 and 2 count, degree 3 does not, no age at death
    - _Requirements: 7.1–7.3_

- [x] 7. Implement R6 diabetes
  - [x] 7.1 Implement `r6-diabetes.ts` with `citation` and `evaluateR6`, and register it
    - _Requirements: 8.1, 8.2, 11.3_
  - [x] 7.2 Write `r6-diabetes.test.ts`: FDR triggers; degree 2, me and spouse do not
    - _Requirements: 8.1, 8.2_

- [x] 8. Implement R0 reassurance
  - [x] 8.1 Implement `r0-reassurance.ts` with `citation` and `evaluateR0`, and register it
    - _Requirements: 9.1–9.3, 11.3_
  - [x] 8.2 Write `r0-reassurance.test.ts`: infection, injury, `not_a_family_risk`, distant relatives count, me and spouse do not, wording
    - _Requirements: 9.1–9.3_

- [x] 9. Write property-based tests in `rules.property.test.ts`
  - [x] 9.1 Write generators: a random acyclic family with a random me, an affected-person generator, and an independent certainty recomputation
    - _Requirements: 1.12_
  - [x] 9.2 Write property test for monotonicity
    - **Property 1: Monotonicity (P1)**
    - **Validates: Requirements 1.2, 3.2, 3.4, 4.2, 5.5, 6.1, 6.2, 7.1, 8.1, 9.1**
  - [x] 9.3 Write property test for grounded and cited findings
    - **Property 2: Every finding is grounded and cited (P2)**
    - **Validates: Requirements 1.5, 1.6, 11.1, 11.2**
  - [x] 9.4 Write property test for banned phrases
    - **Property 3: No banned phrase in any text (P3)**
    - **Validates: Requirements 10.1, 10.3, 10.6**
  - [x] 9.5 Write property test for spouses and in-laws
    - **Property 4: Spouses and in-laws never trigger anything (P4)**
    - **Validates: Requirements 1.9**
  - [x] 9.6 Write property test for determinism and immutability
    - **Property 5: Deterministic and non-mutating (P5)**
    - **Validates: Requirements 1.12, 12.1**
  - [x] 9.7 Write property test for output shape and certainty
    - **Property 6: Output shape and certainty (P6)**
    - **Validates: Requirements 1.3, 1.4, 1.7, 1.8, 2.4–2.8**
  - [x] 9.8 Write property test for the age boundary
    - **Property 7: Age boundary (P7)**
    - **Validates: Requirements 2.1–2.3**

- [x] 10. Final checkpoint
  - Compare `CITATIONS` character by character with the contract's citation table (one-off script, not committed)
  - Run `npm run typecheck`, `npm test -- --run` and `npm run build`, and fix any failure
  - Confirm that `src/core/rules/` imports only `../graph` (plus `vitest`/`fast-check` in tests), and that nothing outside `.kiro/specs/risk-rules/` and `src/core/rules/` changed
  - _Requirements: 11.1, 12.1, 12.2_
