# Implementation Plan

Core code lives in `src/core/insights/` (pure TypeScript; only `src/core/graph`, `src/core/rules`, `src/core/glossary` and `src/core/tree` through their `index.ts`; no React, DOM, `window`, `document`, `Date`, storage or `crypto`). Screens are in `src/ui/`, new copy in `src/content/family-insights.ts`. No new dependencies. Only the K6 paths change.

- [x] 1. Set up the insights core
  - [x] 1.1 Create `types.ts` (the contract's types) and `shared.ts` (`compareStrings`, `meOf`, `degreesFrom`)
    - _Requirements: 9.1_
  - [x] 1.2 Create `index.ts` exporting the contract's API and `MODULE_NAME = 'core/insights'`
    - _Requirements: 9.1, 9.4_

- [x] 2. Implement the rules
  - [x] 2.1 Implement `elder-questions.ts`: `ELDER_QUESTION_KINDS`, I1 missing parents, people, conditions, glossary note and sort
    - _Requirements: 1.1–1.4, 2.1–2.4, 3.1–3.5, 4.1, 4.2_
  - [x] 2.2 Implement `letters.ts`: I2 eligibility, the recipient's own findings, skip and sort
    - _Requirements: 5.1–5.6_
  - [x] 2.3 Implement `timeline.ts`: I3 R1 ages, `fromYear`, `due` and order
    - _Requirements: 6.1–6.7, 7.1–7.3_
  - [x] 2.4 Implement `groups.ts`: `CONDITION_GROUPS`, I4 `conditionGroup` and `personGroups`
    - _Requirements: 8.1–8.7_
  - [x] 2.5 Write `insights.test.ts`: one `describe` per rule I1–I4, the example family's exact results, `MODULE_NAME`
    - _Requirements: 1–9_

- [x] 3. Write property-based tests in `insights.property.test.ts`
  - [x] 3.1 Write generators: random valid families (ids with `"__proto__"`, glossary terms, odd categories, boundary and fractional ages, placeholders, missing me) and a seeded coverage check
    - _Requirements: 9.2, 9.3_
  - [x] 3.2 Write property test for elder questions
    - **Property 1: Elder questions are about the right people, in order, without repeats (Q1)**
    - **Validates: Requirements 1.1–1.4, 2.1–2.4, 3.1–3.5, 4.2**
  - [x] 3.3 Write property test for letters
    - **Property 2: Letters go to living blood relatives with their own findings (Q2)**
    - **Validates: Requirements 5.1–5.6**
  - [x] 3.4 Write property test for the timeline
    - **Property 3: The timeline holds the ask-doctor findings, due first (Q3)**
    - **Validates: Requirements 6.1–6.7, 7.1–7.3**
  - [x] 3.5 Write property test for person groups
    - **Property 4: Person groups are distinct and in order (Q4)**
    - **Validates: Requirements 8.1–8.7**
  - [x] 3.6 Write property test for purity
    - **Property 5: Pure and deterministic (Q5)**
    - **Validates: Requirements 9.2, 9.3**
  - [x] 3.7 Write property test against a literal reading of I1–I4
    - **Property 6: Same results as a literal reading of I1–I4 (Q6)**
    - **Validates: Requirements 1–8**

- [x] 4. Write the copy
  - [x] 4.1 Create `src/content/family-insights.ts` (`familyInsightsCopy`): the U6 shape and strings word for word, plus the extra keys of D1
    - _Requirements: 17.1, 17.2, 17.4_
  - [x] 4.2 Write `src/ui/family-insights-copy.test.ts`: the U6 tables, the exact strings and quotes, no banned phrase
    - _Requirements: 17.1–17.3_

- [x] 5. Implement the screens
  - [x] 5.1 Create `elder-question-text.ts` and `ElderQuestionsView.tsx` (cards, no me, none, print button) with `elder-question-text.test.ts`
    - _Requirements: 11.1–11.6, 12.1_
  - [x] 5.2 Create `letter-text.ts` and `LettersView.tsx` (letters, print one, print all, copy, privacy) with `letter-text.test.ts`
    - _Requirements: 13.2–13.6, 14.1–14.5_
  - [x] 5.3 Update `QuestionsPage.tsx`: "Write to your relatives" and the "When to ask" section with links to the question cards
    - _Requirements: 13.1, 15.1–15.4_
  - [x] 5.4 Create `GroupChip.tsx`; update `tree-geometry.ts` (card height parameter, with a test), `TreePersonButton.tsx` (chips, chosen and faded) and `FamilyTreeView.tsx` (legend, status line, measured card height)
    - _Requirements: 16.1–16.4, 16.6_
  - [x] 5.5 Add the group colours, the letter paper and the print rules (answer lines, one letter, one letter a page) to `src/index.css`
    - _Requirements: 12.2–12.4, 14.1, 14.2, 16.5_
  - [x] 5.6 Update `App.tsx`: five-button nav, the elders and letters views as `React.lazy` views, the group filter cleared by a nav pick
    - _Requirements: 10.1–10.3, 13.1, 18.1, 18.2_

- [x] 6. Update the steering
  - [x] 6.1 Add `insights/` to the `src/core/` tree in `.kiro/steering/structure.md`; change the OCR backend line in `.kiro/steering/tech.md` to WASM only
    - _Requirements: 19.2_

- [x] 7. Final checkpoint
  - Run `npm run typecheck`, `npm test -- --run`, `npm run build` (no 500 kB warning) and `npm run validate:glossary`, and fix any failure
  - Confirm `src/core/insights/` imports only the four allowed cores, and that only K6 paths changed
  - Check in Chrome with `npm run preview`: show the example family, "Ask your elders" and its print sheet, "When to ask", "Write to your relatives" (labels from Arthur, copy, print one letter), the tree's colour groups, your own record, reload, network and 375 px
  - _Requirements: 10–19_
