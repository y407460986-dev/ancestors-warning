# Implementation Plan

Core code lives in `src/core/tree/` (pure TypeScript, only `src/core/graph`; no React, DOM, `window`, `document`, storage or `crypto`). The example family is plain data in `src/demo/fictional-family.ts`. Screens are in `src/ui/`, new copy in `src/content/family-tree.ts`. No new dependencies. Only the K6 paths change.

- [x] 1. Set up the tree core
  - [x] 1.1 Create `types.ts` (the contract's four interfaces) and `compare.ts` (`compareStrings`, T0 `comparePeople`)
    - _Requirements: 1.1–1.4_
  - [x] 1.2 Create `index.ts` exporting the contract's API and `MODULE_NAME = 'core/tree'`
    - _Requirements: 8.1, 8.4_

- [x] 2. Implement the layout
  - [x] 2.1 Implement `layout.ts`: T1 members (breadth-first from me), T2 `top` with Kahn's algorithm and rows in decreasing `top`
    - _Requirements: 2.1–2.3, 3.1–3.4_
  - [x] 2.2 Implement T3 with an explicit stack in the recursive visit order, T4 positions with `Object.fromEntries`, T5 unions
    - _Requirements: 4.1–4.7, 5.1, 5.2, 6.1–6.3_
  - [x] 2.3 Implement `register.ts`: T6 `registerGenerations`
    - _Requirements: 7.1–7.3_
  - [x] 2.4 Write `tree.test.ts`: one `describe` per rule T0–T6, the 5,000-generation family, `MODULE_NAME`
    - _Requirements: 1–8_

- [x] 3. Write property-based tests in `tree.property.test.ts` (P1–P8)
  - [x] 3.1 Write generators: random valid families (ids with `"__proto__"`, shared names and years, placeholders, conditions) and deep families
    - _Requirements: 8.2, 8.3_
  - [x] 3.2 Write property test for tree members and others
    - **Property 1: Tree members and others (P1)**
    - **Validates: Requirements 2.1, 2.2, 2.3, 5.2**
  - [x] 3.3 Write property test for rows
    - **Property 2: Parents above children, no empty row (P2)**
    - **Validates: Requirements 3.3, 3.4**
  - [x] 3.4 Write property test for positions
    - **Property 3: Centred rows (P3)**
    - **Validates: Requirements 5.1**
  - [x] 3.5 Write property test for unions
    - **Property 4: One union per parent set (P4)**
    - **Validates: Requirements 6.1, 6.2, 6.3**
  - [x] 3.6 Write property test for order independence and purity
    - **Property 5: Order-independent and pure (P5)**
    - **Validates: Requirements 8.2, 8.3**
  - [x] 3.7 Write property test for register generations
    - **Property 6: Register generations (P6)**
    - **Validates: Requirements 7.1, 7.2, 7.3**
  - [x] 3.8 Write property test for comparePeople
    - **Property 7: comparePeople is a total order (P7)**
    - **Validates: Requirements 1.1–1.4**
  - [x] 3.9 Write property test against a literal recursive reading of T1–T5
    - **Property 8: Same layout as the literal recursive rules (P8)**
    - **Validates: Requirements 2.1–2.3, 3.1–3.4, 4.1–4.7, 5.1, 6.1–6.3**

- [x] 4. Create the fictional example family
  - [x] 4.1 Create `src/demo/fictional-family.ts`: `FICTIONAL_ME_ID`, `createFictionalFamily` (exactly the contract's tables), `isFictionalFamily`
    - _Requirements: 9.1–9.5, 9.7_
  - [x] 4.2 Write `src/demo/fictional-family.test.ts`: exact data, new object per call, round trip, rules, kinship labels, rows, register generations
    - _Requirements: 9.1–9.6_

- [x] 5. Write the copy
  - [x] 5.1 Create `src/content/family-tree.ts` (`familyTreeCopy`): the required sentences, "Family tree", `generationHeading`, the tree, details, record page and example texts
    - _Requirements: 15.1–15.3, 15.5_
  - [x] 5.2 Write `src/ui/family-tree-copy.test.ts`: required sentences, the whole `generationHeading` table, no banned phrase
    - _Requirements: 15.2–15.4_

- [x] 6. Implement the screens
  - [x] 6.1 Create `tree-geometry.ts` (boxes and connector segments) and `tree-geometry.test.ts`
    - _Requirements: 11.2, 11.5_
  - [x] 6.2 Create `TreePersonButton.tsx`, `PersonDetails.tsx` and `FamilyTreeView.tsx` (region, SVG connectors, details, not connected, highlight banner)
    - _Requirements: 11.1–11.9, 12.2, 12.3_
  - [x] 6.3 Create `FamilyRecordPage.tsx` (register, generations, footer with citations, print and back)
    - _Requirements: 13.1–13.7, 13.9_
  - [x] 6.4 Add the register and `@media print` styles to `src/index.css`
    - _Requirements: 13.8, 13.9_
  - [x] 6.5 Update `QuestionsPage.tsx` ("Show these relatives in the tree", "Open the Family Record Page")
    - _Requirements: 12.1, 13.1_
  - [x] 6.6 Create `FictionalBanner.tsx`; add the example offer to `StartForm.tsx` and `FamilyPage.tsx`
    - _Requirements: 14.1–14.4_
  - [x] 6.7 Create `ReaderView.tsx` and update `App.tsx`: four-button nav, tree and record views, highlight, fictional banner, lazy reader (and lazy tree and record views, D6) with a loading line
    - _Requirements: 10.1–10.3, 12.4, 16.1, 16.3_

- [x] 7. Update the steering
  - [x] 7.1 Replace the family-tree line in `.kiro/steering/tech.md`; add `src/core/tree/` and `src/demo/` to the tree in `.kiro/steering/structure.md`
    - _Requirements: 17.5_

- [x] 8. Final checkpoint
  - Run `npm run typecheck`, `npm test -- --run`, `npm run build` (no 500 kB warning) and `npm run validate:glossary`, and fix any failure
  - Confirm `src/core/tree/` imports only `src/core/graph`, and that only K6 paths changed
  - Check in Chrome with `npm run preview`: show the example family, open the tree, click Edna, "Show these relatives in the tree" on R2, open the Family Record Page and emulate print, reload, clear the example and start your own family with a parent, read the Kane sample and switch views, network and 375 px
  - _Requirements: 10–17_
