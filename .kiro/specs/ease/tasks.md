# Implementation Plan

Order (from the contract): G, P, R, D, B, N, H, S, C, W, M. Only the K6 paths, no new dependency, no copy change outside W, no commit. `STEP12_DONE` is created last.

- [x] 1. G: what can go wrong
  - [x] 1.1 `src/ui/flow/index.ts`: `createLedger` (the rest of R follows in task 3); `App` owns one ledger; `use-family-record.ts` gets `persist` / `show`; forms hand over changes (`onApply`, `onApplyRecord`, `replaceRecord`); errors stay in the form
    - _Requirements: 1.1–1.6_
  - [x] 1.2 New React keys for every panel form on each open; submit guards; no `Add to my family` after adding
    - _Requirements: 2.1–2.3_
  - [x] 1.3 `ViewBoundary` + `ViewFailed`; `lazyView` retries after a rejection; Your data in its own boundary
    - _Requirements: 3.1–3.4_
  - [x] 1.4 `Disclosure` forgets its content; `flashElement` returns a cancel and cancels a repeat; scroll timers cancelled; "When to ask" keeps modified clicks
    - _Requirements: 4.1–4.3_
  - [x] 1.5 Tests: the ledger always uses the latest record; the boundary markup; `lazyView` retry
    - **Property 8: A saved change is always based on the latest record**
    - **Property 9: Contained failures**
    - **Validates: Requirements 1.1–1.5, 3.1–3.3**

- [x] 2. P: what Step 11 left
  - [x] 2.1 P2: `.site-header { display: flow-root }` only on screen; print hides it again; `print-css.test.ts`
    - **Property 10: Nothing hidden in print shows in print**
    - _Requirements: 5.1, 5.2_
  - [x] 2.2 P3: renderer `pending` → start after the first paint; `KHR_parallel_shader_compile` with `COMPLETION_STATUS_KHR` once per frame; no drawing until ready
    - _Requirements: 5.3–5.5_
  - [x] 2.3 P4: hidden flame at opacity `0.01`, off screen
    - _Requirements: 5.6_
  - [x] 2.4 P5: `watchersOf` skips R0 (+ test); P6: the paper amount from `stillToCheck`
    - **Property 11: Reassurance does not stare**
    - _Requirements: 5.7, 5.8_

- [x] 3. R: the pure flow module
  - [x] 3.1 Relation words, `canAddParent`, `relationChoices`, `defaultRelation`, `wordsForSex`, `connectPerson`
  - [x] 3.2 `lifeFromYears`, undo, addresses, `navViews`, `reachable`, `stillToCheck`, `nextToCheck`, `elderAction`
  - [x] 3.3 Unit and property tests for every function
    - **Property 1–7**
    - **Validates: Requirements 6.1–6.14**

- [x] 4. D: the system decides
  - [x] 4.1 "Add a relative": one word question, *of* only with more than one person, sex from the word, next default after adding
  - [x] 4.2 `PersonFields` / `person-form.ts`: `Living` / `Has died` with `lifeFromYears`, `lifeRequired`, death year only with `Has died`, me always living, placeholders untouched
  - [x] 4.3 Review: word select (`wordsForSex`, nothing preselected, `Not sure yet` last, required); unread parents behind `Add the father` / `Add the mother`
  - [x] 4.4 D4 your name in place; D5 no age at death for the living; D6 the living reminder in the illness form only
    - _Requirements: 7.1–7.9_

- [x] 5. B: undo and answers
  - [x] 5.1 Undo / Redo in the header, Ctrl/⌘+Z, no undo for Delete everything and Start over
  - [x] 5.2 Confirmations only for B2's three cases; delete and remove at once; `deletedLinks`
  - [x] 5.3 Chevron + open style; Escape closes the focused panel
  - [x] 5.4 Tree: press again to close; `Show everyone` first and pressed
  - [x] 5.5 `Looks right`, next to check, the count as a button
  - [x] 5.6 `Copied` / `Saved` on the button for two seconds
    - _Requirements: 8.1–8.9_

- [x] 6. N: never interrupt
  - [x] 6.1 Addresses, push, popstate with transitions and scroll, reload, unreachable → My family
  - [x] 6.2 Reading goes on: `goOn`, `Cancel` (`engine.cancel()`), nav mark and dot, `progress.ready`, preload unless save-data
  - [x] 6.3 My family always mounted; `beforeunload` with unsaved work
  - [x] 6.4 Review folds the details; `Read another certificate` after adding; `Back to the last certificate`
  - [x] 6.5 No red while typing; errors go on change; first invalid field focused
  - [x] 6.6 Drawing brings the image into view; the instruction's own `Cancel`
    - _Requirements: 9.1–9.9_

- [x] 7. H: only what is of use
  - [x] 7.1 Nav from `navViews` with counts; Your data at the bottom; empty pages without useless buttons; the reader's compact picker; draw button only where it helps; the tree hint only when needed
    - _Requirements: 10.1–10.5_

- [x] 8. S: often used is easy
  - [x] 8.1 My family's two buttons; the person card of S2; `editHere`; `backToQuestions`; colour vs highlight; `writeAnswer`; `connect`; the example opens the tree; sample buttons show the title
    - _Requirements: 11.1–11.7_

- [x] 9. C: the same everywhere
  - [x] 9.1 `Keep` in destructive dialogs; ways back name their place; one illness summary on cards, details and register
    - _Requirements: 12.1–12.4_

- [x] 10. W: words
  - [x] 10.1 Exactly the W keys in `src/content/`; update the copy tests that pin them
    - _Requirements: 13.1–13.3_

- [x] 11. M: motion polish
  - [x] 11.1 Nav pill; `tab` for whole-record changes; the banner still in push/pop; status never blank; press scales; scroll before the entrance; glow, count colour and tick, leaving labels fade; progress text cross-fade in one bar, soft sweep
    - _Requirements: 14.1–14.8_

- [x] 12. K: finish
  - [x] 12.1 `product.md` `## Ease` (eight rules); `structure.md` `src/ui/flow/`
  - [x] 12.2 Static source checks (`ease-sources.test.ts`)
  - [x] 12.3 Browser measurements of P2, P3, P4 and the Step 11 frames; "Verification" and "Where the work moved" in design.md
  - [x] 12.4 The six commands pass; then `STEP12_DONE`
    - _Requirements: 15.1–15.3_

## Step 12b

Order (K1): R1–R6, then Q1–Q4, then R7–R8. Only the K2 paths, no new dependency, no copy change except Q4's key and R5's two keys, no commit. `STEP12B_DONE` is created last.

- [x] 13. R1: a form saves only what the person changed
  - [x] 13.1 `personChanges` in `person-form.ts`; `EditPersonForm` hands over only the changed fields
  - [x] 13.2 `conditionChanges` / `patchCondition` in `condition-form.ts`; `ConditionForm` passes the changes; `PersonCard` patches the latest illness and refuses one that is gone
  - [x] 13.3 Tests with the ledger (person and illness) and Property 12
    - _Requirements: 16.1–16.6_

- [x] 14. R2: the highlighted question always matches the family
  - [x] 14.1 `highlight.ts` (`highlightFor`, `TreeHighlight`); `App` keeps only the rule id and rebuilds the highlight from the shown family; it goes when the rule no longer applies
  - [x] 14.2 Tests (Property 13)
    - _Requirements: 17.1–17.4_

- [x] 15. R3: connecting takes the sex from the word
  - [x] 15.1 `connectPerson` gives an unknown sex the word's sex first
  - [x] 15.2 Tests: the placeholder case; Property 3 updated, Property 14
    - _Requirements: 18.1–18.3_

- [x] 16. R4: a filled "Add a relative" form never changes its word by itself
  - [x] 16.1 `relation-word.ts` (`wordShown`); `AddRelativeForm` with `touched` and the `chooseWord` error
  - [x] 16.2 Tests (Property 15)
    - _Requirements: 19.1–19.4_

- [x] 17. R5: the example is the example only while nobody was added to it
  - [x] 17.1 `example.ts` (`addedToExample`, `holdsSomeoneReal`); `clearTitle`, `clearText` in `familyTreeCopy.example`
  - [x] 17.2 `FictionalBanner` asks with `Keep` / `Clear the example`; `DataPanel` decides on the latest record after reading the file
  - [x] 17.3 Tests
    - _Requirements: 20.1–20.5_

- [x] 18. R6: Delete everything is final
  - [x] 18.1 `save-queue.ts`; `useFamilyRecord` uses it and exposes `deleting()`; `App.canChange()` guards every change
  - [x] 18.2 Tests (Property 16)
    - _Requirements: 21.1–21.3_

- [x] 19. Q1: the certificate review asks "of" from the start
  - [x] 19.1 `DeceasedPart` shows *of* whenever more than one person is recorded; `withAnchor` keeps a word only while it is offered
  - [x] 19.2 Tests: markup and `withAnchor`
    - _Requirements: 22.1–22.4_

- [x] 20. Q2: Back after saving a certificate shows the tree
  - [x] 20.1 `address.ts` (`createAddressBook`); every history write in `App` goes through it
  - [x] 20.2 Tests with a fake history (Property 17); source test that only `write` calls `pushState` / `replaceState`
    - _Requirements: 23.1–23.5_

- [x] 21. Q3: the first paint comes with Step 10's
  - [x] 21.1 Measure Step 12 and Step 10 in the same session; find where the time goes
  - [x] 21.2 `header-hint.ts`; the header waits only when people may be recorded; the other causes found
  - [x] 21.3 Measure again: 6 fresh-profile runs, no task over 100 ms, layout shift 0 on a first and a returning visit; the Step 12 results the change could touch
    - _Requirements: 24.1–24.4_

- [x] 22. Q4: details, never answers
  - [x] 22.1 `fields.rereadFailed`; the copy test pins it
    - _Requirements: 25.1_

- [x] 23. R7: Cancel keeps the last read
  - [x] 23.1 `reader-slots.ts`; `CertificateReader` makes room before the image is prepared
  - [x] 23.2 Tests
    - _Requirements: 26.1–26.3_

- [x] 24. R8: every field of the illness form counts as unsaved work
  - [x] 24.1 `conditionFormChanged`; `ConditionForm` uses it; test
    - _Requirements: 27.1_

- [x] 25. K: finish
  - [x] 25.1 Source checks in `ease-sources.test.ts`; "Verification" in design.md
  - [x] 25.2 The six commands pass; then `STEP12B_DONE`
    - _Requirements: 28.1–28.3_
