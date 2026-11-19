# Implementation Plan

All code lives in `src/core/graph/` (pure TypeScript, no React or browser APIs, no new dependencies). Tests import the public API from `src/core/graph/index.ts`.

- [x] 1. Set up types, result helpers and shared graph utilities
  - [x] 1.1 Create `types.ts` with every public type exactly as in the contract
    - `PersonId`, `Sex`, `Certainty`, `Heritability`, `Condition`, `Person`, `ParentLink`, `Family`, `GraphErrorCode`, `GraphError`, `Result`, `PersonInput`, `Degree`
    - _Requirements: 1.1, 3.1, 5.1, 8.1_
  - [x] 1.2 Create `result.ts` (`ok`, `fail`) and `graph-utils.ts`
    - Own-property lookups (`hasPerson`, `getPerson`), `linkKey`, `parentMap`, `childMap`, `uniqueLinks`, `unique`, `isAcyclic` (iterative Kahn), `quoteId`
    - _Requirements: 1.14, 3.13, 9.1, 9.3_
  - [x] 1.3 Re-export the types from `index.ts`, keeping the `MODULE_NAME` placeholder used by `src/core/sanity.test.ts`
    - _Requirements: 9.1_

- [x] 2. Implement the shared validator in `validate.ts`
  - `checkCondition`, `checkPerson` and `checkFamily` return canonical copies (schema fields only, no `undefined`) or a path-based message that names ids only
  - Field rules from the design's "Field rules" table; family invariants I1–I6, with no parent-age check
  - _Requirements: 1.4, 1.5, 8.4–8.12, 9.3_

- [x] 3. Implement people operations
  - [x] 3.1 Implement `createFamily`, `addPerson`, `updatePerson`, `removePerson` and `setMe` in `people.ts` and export them
    - `duplicate-id` before `invalid-schema`; default `conditions`/`sourceIds`; `undefined` patch semantics (design D1)
    - _Requirements: 1.1–1.14, 2.1–2.3_
  - [x] 3.2 Write unit tests in `people.test.ts` for G1, including deep-frozen inputs and ids such as `__proto__`
    - _Requirements: 1.1–1.14, 2.1_

- [x] 4. Implement parent links and traversal
  - [x] 4.1 Implement `addParentLink`, `removeParentLink`, `parentsOf`, `childrenOf` and `ancestorsOf` in `links.ts` and export them
    - Checks in contract order: unknown-person, self-link, duplicate-link, too-many-parents, cycle, parent-not-older
    - _Requirements: 3.1–3.13_
  - [x] 4.2 Write unit tests in `links.test.ts`: each error code in isolation, removal of missing links, traversal without duplicates
    - _Requirements: 3.1–3.12_

- [x] 5. Implement the relationship coefficient and degree
  - [x] 5.1 Implement `relationshipCoefficient` (Wright's path method, 12-generation cap, disjoint paths) and `relationshipDegree` with `degreeForCoefficient` (1e-9 tolerance) in `relationship.ts` and export them
    - _Requirements: 4.1–4.6, 5.1–5.10_
  - [x] 5.2 Write unit tests in `relationship.test.ts` for every G5 example row (both directions), `r(a, a)`, unknown ids, the 12-generation boundary, the tolerance, and the one-recorded-parent limitation
    - _Requirements: 4.1–4.5, 5.1–5.10_

- [x] 6. Implement possible-duplicate detection
  - [x] 6.1 Implement `normalizeForMatch` and `findPossibleDuplicates` in `duplicates.ts` and export `findPossibleDuplicates`
    - _Requirements: 6.1–6.6_
  - [x] 6.2 Write unit tests in `duplicates.test.ts`: normalization (case, diacritics, punctuation, spacing), birth-year window, birthplace rule, pair order and sorting
    - _Requirements: 6.1–6.5_

- [x] 7. Implement merging
  - [x] 7.1 Implement `mergePeople` in `merge.ts` and export it
    - Rewire and de-duplicate links; `too-many-parents` then `cycle`; field fill; combined conditions and sources; `meId` move
    - _Requirements: 7.1–7.8_
  - [x] 7.2 Write unit tests in `merge.test.ts` for every G7 rule, including failures that leave the input unchanged
    - _Requirements: 7.1–7.8, 2.3_

- [x] 8. Implement export and import
  - [x] 8.1 Implement `exportFamily` and `importFamily` in `serialize.ts` and export them
    - _Requirements: 8.1–8.12_
  - [x] 8.2 Write unit tests in `serialize.test.ts`: round trip, `invalid-json`, and each `invalid-schema` case from G8
    - _Requirements: 8.1–8.12_

- [x] 9. Write property-based tests in `graph.property.test.ts`
  - [x] 9.1 Write generators: an operation-sequence family generator, an independent invariant checker, a cycle detector and a deep-freeze helper
    - _Requirements: 3.13_
  - [x] 9.2 Write property test for degree symmetry
    - **Property 1: Degree symmetry (P1)**
    - **Validates: Requirements 4.6, 5.9**
  - [x] 9.3 Write property test for invariants under random operation sequences
    - **Property 2: No operation sequence can break the invariants (P2)**
    - **Validates: Requirements 3.1–3.7, 3.13, 7.8**
  - [x] 9.4 Write property test for the export → import round trip
    - **Property 3: Export → import round trip (P3)**
    - **Validates: Requirements 8.1, 8.2, 1.5**
  - [x] 9.5 Write property test for removal leaving no dangling links
    - **Property 4: Removing a person leaves no dangling links (P4)**
    - **Validates: Requirements 1.9, 1.10, 1.11**
  - [x] 9.6 Write property test for input immutability
    - **Property 5: Inputs are never mutated (P5)**
    - **Validates: Requirements 2.1, 2.3, 6.6**
  - [x] 9.7 Write property test for duplicate pairs
    - **Property 6: Duplicate pairs are canonical, sound and order-independent (P6)**
    - **Validates: Requirements 6.1–6.5**
  - [x] 9.8 Write property test for degree/coefficient consistency
    - **Property 7: Degrees follow the coefficient, and recorded parent/child pairs are first degree (P7)**
    - **Validates: Requirements 4.2, 5.2–5.7**

- [x] 10. Final checkpoint
  - Run `npm run typecheck`, `npm test -- --run` and `npm run build`, and fix any failure
  - Confirm that `src/core/graph/` imports nothing outside itself except `vitest` and `fast-check` in tests, and that no file outside `.kiro/specs/family-graph/` and `src/core/graph/` changed
  - _Requirements: 9.1, 9.2_
