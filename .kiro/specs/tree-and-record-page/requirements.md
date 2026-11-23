# Requirements Document

## Introduction

Step 07 shows the family the user has built. A new "Family tree" view draws everyone connected to the user, generation by generation, with our own pure layout (no chart library). From "Questions for your doctor", the user can mark in the tree the relatives behind a question. A printable "Family Record Page" imitates a 19th-century family register: one section per generation, each person on ruled lines, and a footer "Questions for our doctor" with full citations. A clearly labelled fictional example family (the Ashdowns, four generations) can be loaded on request for the demo. The certificate reader is loaded on demand so the main bundle stays under Vite's 500 kB warning.

The layout is pure TypeScript in `src/core/tree/`, built only on `src/core/graph`. The example family is plain data in `src/demo/fictional-family.ts`. Screens live in `src/ui/`, and all new user-facing text in `src/content/family-tree.ts`. The graph, rules and record cores are used through their public APIs and are not changed; storage and the saved record format do not change.

Sources of truth:
- Exact API, rules T0–T6, the example family, screens U1–U8: #[[file:kickoff/acceptance/07-tree-and-record-page.md]]
- Language and safety: #[[file:.kiro/steering/medical-safety.md]]
- Privacy: #[[file:.kiro/steering/privacy.md]]
- Visual style: #[[file:.kiro/steering/visual-style.md]]

## Glossary

- **THE SYSTEM**: the tree-and-record-page feature: the core module `src/core/tree/` (used through its `index.ts`), the example family `src/demo/fictional-family.ts`, and the screens in `src/ui/`.
- **Me**: the person `family.meId` points to.
- **Placeholder**: a person with `placeholder === true` (such as "Unknown father").
- **Plain string order**: comparing with `<` and `>` (UTF-16 code units), never `localeCompare`.
- **Sorted**: sorted with `comparePeople` (T0) on the people with those ids.
- **C**: me plus everyone reachable from me by following parent links in either direction, again and again.
- **Others**: every person not in C.
- **top(p)**: 0 when p has no parents, otherwise `1 + max(top(parent))`.
- **row(p)**: `top(p)` when p has no children, otherwise `min(row(child)) − 1`.
- **Partners(p)**: the other parents of p's children, without duplicates, sorted.
- **Union**: a group of tree people with exactly the same set of parents, with those parents.
- **Register generations**: the output of `registerGenerations`, one entry per generation of the Family Record Page.
- **Ask-doctor finding**: a `Finding` of `evaluateRules` with `kind === 'ask-doctor'`; an **R0 finding** has `kind === 'reassurance'`.
- **Example family**: the record returned by `createFictionalFamily()`.
- **Copy**: `familyTreeCopy`, the plain object in `src/content/family-tree.ts` whose values are strings, string-returning functions, or nested objects of those.
- **Banned phrase**: one of the rules module's `BANNED_PHRASES`.

## Requirements

### Requirement 1: Comparing people (T0)

**User Story:** As a user, I want people in the same generation shown oldest first, so that the tree and the register read like a family record.

#### Acceptance Criteria

1. WHEN `comparePeople(a, b)` is called and both have a `birthYear`, THE SYSTEM SHALL order them by `birthYear` ascending.
2. WHEN exactly one of them has a `birthYear`, THE SYSTEM SHALL order the one with a `birthYear` first.
3. WHEN the birth years do not decide, THE SYSTEM SHALL order by `name` in plain string order, then by `id` in plain string order.
4. THE SYSTEM SHALL return a negative number, 0 or a positive number, and 0 only when birth year, name and id are all equal.

### Requirement 2: Who is in the tree (T1)

**User Story:** As a user, I want the tree to show everyone connected to me, including people who married into the family, so that I see my whole family at once.

#### Acceptance Criteria

1. IF `family.meId` is `null`, THEN THE SYSTEM SHALL return `{ rows: [], position: {}, unions: [], others }` from `layoutTree`, where `others` is every person, sorted.
2. WHEN `family.meId` names a person, THE SYSTEM SHALL put in the tree exactly C: me plus everyone reachable from me by following parent links up and down, again and again.
3. THE SYSTEM SHALL list every person not in C in `others`, sorted.

### Requirement 3: Rows (T2)

**User Story:** As a user, I want each generation on its own row, with a spouse next to their partner rather than at the top, so that the tree is easy to follow.

#### Acceptance Criteria

1. THE SYSTEM SHALL compute `top(p)` for each person in C: 0 with no parents, otherwise `1 + max(top(parent))`.
2. THE SYSTEM SHALL go through the people of C in decreasing `top` and set `row(p) = top(p)` when p has no children, otherwise `row(p) = min(row(child)) − 1`.
3. THE SYSTEM SHALL number rows from 0 (the top row), with no empty row between 0 and the last row.
4. FOR every parent link between two people of C, THE SYSTEM SHALL place the parent in a smaller row than the child.

### Requirement 4: Order within a row (T3)

**User Story:** As a user, I want partners side by side and children under their parents, so that each family group stays together.

#### Acceptance Criteria

1. THE SYSTEM SHALL start with empty rows and nobody placed or visited, and SHALL call `visit(person, false)` for each person of C by row ascending and then sorted.
2. WHEN `visit(p, partnersFirst)` is called for a person already visited, THE SYSTEM SHALL do nothing.
3. WHEN `visit(p, partnersFirst)` is called for a person not yet visited, THE SYSTEM SHALL mark p visited and compute `same` = the partners of p whose row equals `row(p)`, in sorted order.
4. WHEN `partnersFirst` is true, THE SYSTEM SHALL place each person of `same` in order and then place p; otherwise it SHALL place p and then each person of `same` in order.
5. WHEN a person is placed who is not placed yet, THE SYSTEM SHALL append them to `rows[row(p)]` and mark them placed; placing an already placed person SHALL do nothing.
6. AFTER placing, THE SYSTEM SHALL visit p's children, sorted, the child at index i with `partnersFirst = (i === 0 && number of children ≥ 2)`, and then visit each partner of p with `partnersFirst = false`.
7. THE SYSTEM SHALL produce exactly the order of this recursive procedure for any depth of family, without overflowing the call stack.

### Requirement 5: Positions (T4)

**User Story:** As a user, I want each generation centred, so that the tree is balanced.

#### Acceptance Criteria

1. FOR every person at index `i` of `rows[r]` with `n = rows[r].length`, THE SYSTEM SHALL set `position[p] = { row: r, x: i − (n − 1) / 2 }`.
2. THE SYSTEM SHALL store every id as an own key of `position`, including `"__proto__"`, and SHALL have one entry per person in `rows` and no other.

### Requirement 6: Unions (T5)

**User Story:** As a user, I want lines from parents to their children, so that I can see who belongs to whom.

#### Acceptance Criteria

1. THE SYSTEM SHALL group every person of C with at least one parent by their exact set of parents, one union per group.
2. THE SYSTEM SHALL sort each union's `parentIds` and `childIds` by row, then by `x`.
3. THE SYSTEM SHALL sort the unions by their parent ids: each union's parent ids sorted in plain string order, compared element by element in plain string order, a list that is a prefix of the other first.

### Requirement 7: Register generations (T6)

**User Story:** As a user, I want the Family Record Page to list my family generation by generation, so that it reads like an old family register.

#### Acceptance Criteria

1. IF `family.meId` is `null` or me has no position in the layout, THEN THE SYSTEM SHALL return `[]` from `registerGenerations`.
2. WHEN me has a position, THE SYSTEM SHALL take each row from top to bottom, in its order, without placeholders that have no conditions.
3. THE SYSTEM SHALL return each such row as `{ offset: row(me) − r, ids }`, leaving out rows that end up empty.

### Requirement 8: Purity of the tree core

**User Story:** As a developer, I want the layout to be pure and deterministic, so that it can be tested in Node and gives the same tree on every device.

#### Acceptance Criteria

1. THE SYSTEM SHALL keep `src/core/tree/` free of React, DOM, `window`, `document`, storage and `crypto`, importing only from `src/core/graph`.
2. THE SYSTEM SHALL never mutate the inputs of `comparePeople`, `layoutTree` and `registerGenerations`.
3. THE SYSTEM SHALL return the same layout whatever order the people and parent links were added in.
4. THE SYSTEM SHALL export `MODULE_NAME = 'core/tree'` from `src/core/tree/index.ts`.

### Requirement 9: The fictional example family

**User Story:** As a presenter, I want a clearly invented four-generation family, so that I can show every feature without using real people's records.

#### Acceptance Criteria

1. WHEN `createFictionalFamily()` is called, THE SYSTEM SHALL return a new `{ version: 1, family, sources: {} }` object on every call, with `family.meId === 'fictional-alex'`.
2. THE SYSTEM SHALL contain exactly the ten people of the contract's table, each with id `fictional-<key>`, `sourceIds: []`, no `placeholder` key, no `deathYear` key for living people, and a `birthplace` only where the table gives one.
3. THE SYSTEM SHALL give each person at most one condition, with id `fictional-<key>-1` and exactly the contract's values, leaving out every key the contract marks with a dash.
4. THE SYSTEM SHALL contain exactly the contract's twelve parent links, in the contract's order.
5. WHEN `isFictionalFamily(record)` is called, THE SYSTEM SHALL return `record.family.meId === FICTIONAL_ME_ID`.
6. WHEN the rules run on the example family, THE SYSTEM SHALL produce R0 (Hannah), R1 (Arthur, "age 39"), R2 (Arthur, Edna, Walter), R5 (Thomas) and R6 (Margaret), and the layout SHALL have the rows `[josiah, hannah]`, `[ruth, walter, edna]`, `[margaret, arthur, thomas]`, `[alex, lily]`.
7. THE SYSTEM SHALL contain only invented people, names, dates and illnesses, and no certificate.

### Requirement 10: Navigation

**User Story:** As a user, I want a "Family tree" section next to the others, so that I can move between my family, the tree, the reader and the questions.

#### Acceptance Criteria

1. THE SYSTEM SHALL show four navigation buttons in this order: "My family", "Family tree", "Read a certificate", "Questions for your doctor".
2. THE SYSTEM SHALL mark the current view's button with `aria-current="page"`.
3. WHEN the app opens, THE SYSTEM SHALL show "My family".

### Requirement 11: Family tree view

**User Story:** As a user, I want to see my family as a tree and open any person's details, so that I understand who is who.

#### Acceptance Criteria

1. IF there is no me, THEN THE SYSTEM SHALL ask the user to start on "My family", with a button that goes there.
2. THE SYSTEM SHALL draw every person in `rows` as a `<button>` placed by its row and `x`, showing the name, the kinship label, the years as in the people list, and the original text of up to two conditions followed by "and N more" when there are more.
3. THE SYSTEM SHALL give each person button an accessible name that includes the name and the kinship label.
4. THE SYSTEM SHALL make me stand out, give people who have died the "ghost" accent, and draw placeholders dashed with the text "Not recorded yet".
5. THE SYSTEM SHALL draw the connectors of each union in an `aria-hidden` SVG behind the buttons: a horizontal line between two parents in the same row; a line from the middle of the parents (or the only parent) down to a bar above the children, then down to each child; and for parents in different rows, a line from each parent to each child.
6. THE SYSTEM SHALL put the person buttons in DOM order row by row, left to right.
7. THE SYSTEM SHALL put the tree in a scrolling region with `role="region"`, an accessible name and `tabindex="0"`, so that a wide tree scrolls inside it and the page never scrolls sideways at 375 px.
8. WHEN the user clicks a person, THE SYSTEM SHALL show a details panel under the tree with the name, kinship label, years, birthplace and every condition (original text, modern term, ages and certainty in plain words).
9. THE SYSTEM SHALL list `others` under the tree with the Step 06 not-connected sentence.

### Requirement 12: Showing the relatives behind a question

**User Story:** As a user, I want to see in the tree which relatives a question comes from, so that I can explain it to my doctor.

#### Acceptance Criteria

1. THE SYSTEM SHALL give each ask-doctor finding on "Questions for your doctor" a button "Show these relatives in the tree".
2. WHEN that button is used, THE SYSTEM SHALL open "Family tree" with exactly that finding's `relatives` highlighted by a warning-coloured outline and the visible text "Behind this question".
3. WHILE relatives are highlighted, THE SYSTEM SHALL show a banner above the tree that names the question and has a "Stop highlighting" button.
4. WHEN the user picks a view from the navigation or uses "Stop highlighting", THE SYSTEM SHALL end the highlight.

### Requirement 13: Family Record Page

**User Story:** As a user, I want a printable family register with our questions for the doctor, so that I can keep it, share it on paper, and take it to an appointment.

#### Acceptance Criteria

1. THE SYSTEM SHALL open the Family Record Page from a button "Open the Family Record Page" on the tree view and on the questions page; the page SHALL NOT be in the navigation.
2. THE SYSTEM SHALL give the page a "Print this page" button that calls `window.print()` and a "Back" button.
3. THE SYSTEM SHALL title the page "Family Record", with me's name under it.
4. WHILE the record is the example family, THE SYSTEM SHALL show a "FICTIONAL EXAMPLE" mark and the fictional banner sentence on the page, both also printed.
5. THE SYSTEM SHALL show one section per register generation, top to bottom, headed `familyTreeCopy.generationHeading(offset)`, with the people in the given order, each on ruled lines with name, kinship label, years, birthplace, and each condition as its original text, "today:" with the modern term, and the ages.
6. THE SYSTEM SHALL end the page with "Questions for our doctor": every ask-doctor finding with its question, the relatives (name, kinship label, original text) and the citation (title, organization, year and the full URL as text); then the reassurance sentence when there is at least one ask-doctor finding; then any R0 findings under "Not a family risk"; then the not-advice sentence.
7. IF there are no ask-doctor findings, THEN THE SYSTEM SHALL show the questions page's "no questions yet" text instead of the findings.
8. WHEN the page is printed, THE SYSTEM SHALL print only the record page (no header, navigation, buttons, status line or other banners), inside an ornamental border made with CSS only (no images or web fonts), with no person entry or question split across pages, in dark ink on white.
9. THE SYSTEM SHALL style the page on screen like a 19th-century family register.

### Requirement 14: The example family on screen

**User Story:** As a presenter, I want to load and clear the example family in one click, so that a demo never mixes with a real family.

#### Acceptance Criteria

1. WHEN the record has no people at all, THE SYSTEM SHALL offer "Show a fictional example family" on the start form, which stores `createFictionalFamily()`.
2. WHILE `isFictionalFamily(record)` is true, THE SYSTEM SHALL show on every view a banner with the fictional banner sentence and a "Clear the example" button.
3. WHEN "Clear the example" is used, THE SYSTEM SHALL ask with the Step 06 delete sentence exactly as "Delete everything" does, and after confirmation delete the record and return to the start form.
4. THE SYSTEM SHALL never load the example family unless the user asks for it.

### Requirement 15: Copy

**User Story:** As a reviewer, I want all new text in one file with the exact required sentences, so that it can be checked against the medical-safety rules.

#### Acceptance Criteria

1. THE SYSTEM SHALL keep all new user-facing text in `familyTreeCopy`, a plain object of strings, string-returning functions and nested objects of those.
2. THE SYSTEM SHALL contain, word for word as string values: "This is a fictional example family. None of these people are real.", "Family Record", "Questions for our doctor" and "Show a fictional example family", and "Family tree" in `familyTreeCopy` or `familyRecordCopy.nav`.
3. WHEN `familyTreeCopy.generationHeading(offset)` is called, THE SYSTEM SHALL return: for `offset ≥ 2`, `G(offset − 2) + "grandparents' generation"` with the first letter capitalised; for 1 "Parents' generation"; for 0 "Your generation"; for −1 "Children's generation"; for `offset ≤ −2`, `G(−offset − 2) + "grandchildren's generation"` capitalised the same way; where `G(n)` is `'great-'` repeated n times and apostrophes are ASCII.
4. THE SYSTEM SHALL not contain any banned phrase in any string of `familyTreeCopy`, including function results.
5. THE SYSTEM SHALL keep the Step 06 sentences and `kinshipLabel` of `familyRecordCopy` exactly as they are.

### Requirement 16: Smaller bundle

**User Story:** As a user on a slow connection, I want the first page to load quickly, so that I can start without waiting for the certificate reader.

#### Acceptance Criteria

1. THE SYSTEM SHALL load the "Read a certificate" view on demand with `React.lazy`, showing a short loading line while it loads.
2. WHEN `npm run build` runs, THE SYSTEM SHALL not print the "chunks are larger than 500 kB" warning, without changing `vite.config.ts`.
3. THE SYSTEM SHALL keep the reader working exactly as before, including keeping a read when the user switches views and comes back.

### Requirement 17: Same standards

**User Story:** As a user, I want the new screens to be as private, accessible and careful as the rest, so that I can trust them.

#### Acceptance Criteria

1. THE SYSTEM SHALL make no new network requests.
2. THE SYSTEM SHALL work at 375 px wide with 44 px touch targets, a label for every input, and full keyboard use.
3. THE SYSTEM SHALL follow the visual-style and medical-safety steering.
4. WHEN a record saved by Step 06 is loaded, THE SYSTEM SHALL read it unchanged (no storage or schema change).
5. THE SYSTEM SHALL add no dependency, and SHALL draw the tree with HTML and SVG.
