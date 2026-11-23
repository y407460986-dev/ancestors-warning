# Design Document: tree-and-record-page

## Overview

Step 07 shows the family that Steps 02–06 built:

```mermaid
flowchart LR
  record[(FamilyRecord<br/>Step 06)] --> layout[layoutTree<br/>src/core/tree]
  layout --> tree[Family tree view<br/>HTML buttons + SVG lines]
  layout --> register[registerGenerations]
  register --> page[Family Record Page<br/>printable register]
  record --> rules[evaluateRules<br/>Step 03]
  rules --> questions[Questions for your doctor]
  questions -- Show these relatives --> tree
  rules --> page
  demo[createFictionalFamily<br/>src/demo] -- only when asked --> record
```

The exact API, rules T0–T6, the example family and screens U1–U8 come from #[[file:kickoff/acceptance/07-tree-and-record-page.md]]. Language follows #[[file:.kiro/steering/medical-safety.md]], data handling #[[file:.kiro/steering/privacy.md]], and the look #[[file:.kiro/steering/visual-style.md]].

Design goals, in priority order:

1. **Exactly the contract.** Each rule T0–T6 is one small pure function whose steps follow the contract's wording and order, including every tie-break and the T3 visit order. Where the wording leaves a choice, the literal reading wins and is listed under "Contract issues found". No rule of our own is added.
2. **Deterministic and deep-safe.** The layout depends only on the family's content, never on insertion order. Every walk is iterative (the T3 recursion runs on an explicit stack in the same order), so a family of thousands of generations cannot overflow the call stack.
3. **Reuse, don't fork.** The graph, rules and record cores are used only through their public `index.ts`, and are not changed. Storage and the saved record format do not change.
4. **Thin screens, no new dependencies.** The tree is absolutely positioned HTML buttons over one `aria-hidden` SVG. The geometry is a small pure helper. All new text is in `src/content/family-tree.ts`.

## Architecture

### Core: `src/core/tree/` (pure TypeScript)

| File | Contents |
|---|---|
| `types.ts` | `TreePosition`, `TreeUnion`, `TreeLayout`, `RegisterGeneration`, exactly as in the contract. |
| `compare.ts` | `compareStrings` (plain string order) and T0 `comparePeople`. |
| `layout.ts` | `layoutTree`: T1 tree members, T2 rows, T3 order, T4 positions, T5 unions. |
| `register.ts` | T6 `registerGenerations`. |
| `index.ts` | The contract's public API and `MODULE_NAME = 'core/tree'`. |

Imports: only types from `../graph` (its public `index.ts`). The parent and child maps are built inside `layout.ts` from `family.parentLinks`, because the graph's own helpers (`graph-utils.ts`) are not public. No React, DOM, `window`, `document`, storage or `crypto`.

### Example family: `src/demo/fictional-family.ts`

Plain data built by a factory, so every call returns new objects. It imports only the `FamilyRecord` and graph types. Exports `FICTIONAL_ME_ID`, `createFictionalFamily`, `isFictionalFamily`.

### Screens: `src/ui/`

| File | Role |
|---|---|
| `App.tsx` (root) | Five views (`family`, `tree`, `reader`, `questions`, `record`); the four-button navigation; the highlight state; the fictional banner; the lazy reader, tree view and record page. |
| `ReaderView.tsx` | Default export loaded with `React.lazy`: the Step 05 `CertificateReader` with the Step 06 `AddToFamily` actions, exactly as `App.tsx` rendered them before. |
| `FamilyTreeView.tsx` | U2 and U3: the tree region, highlight banner, details panel, people not connected. |
| `TreePersonButton.tsx` | One person in the tree. |
| `PersonDetails.tsx` | The details panel under the tree. |
| `tree-geometry.ts` | Pure: card boxes and connector segments from a `TreeLayout`. |
| `FamilyRecordPage.tsx` | U4 printable register. |
| `FictionalBanner.tsx` | U5 banner with "Clear the example" and its confirmation. |
| `QuestionsPage.tsx` | Gains "Show these relatives in the tree" per ask-doctor finding and "Open the Family Record Page". |
| `FamilyPage.tsx`, `StartForm.tsx` | The start form gains "Show a fictional example family" when the record has no people. |

`src/index.css` gains the register styles and the `@media print` rules. `src/content/family-tree.ts` holds `familyTreeCopy`. `src/content/family-record.ts` is not changed: the nav label "Family tree" lives in `familyTreeCopy.nav`.

## Components and Interfaces

The public API is the contract's, unchanged:

```ts
// src/core/tree/index.ts
export interface TreePosition { row: number; x: number }
export interface TreeUnion { parentIds: PersonId[]; childIds: PersonId[] }
export interface TreeLayout { rows: PersonId[][]; position: Record<PersonId, TreePosition>; unions: TreeUnion[]; others: PersonId[] }
export interface RegisterGeneration { offset: number; ids: PersonId[] }
export function comparePeople(a: Person, b: Person): number;
export function layoutTree(family: Family): TreeLayout;
export function registerGenerations(family: Family, layout: TreeLayout): RegisterGeneration[];
export const MODULE_NAME = 'core/tree';

// src/demo/fictional-family.ts
export const FICTIONAL_ME_ID = 'fictional-alex';
export function createFictionalFamily(): FamilyRecord;
export function isFictionalFamily(record: FamilyRecord): boolean;
```

Screen helper (not part of the contract):

```ts
// src/ui/tree-geometry.ts
export const CARD = { width: 192, height: 196, gapX: 24, gapY: 56, pad: 12 };
export interface TreeBox { left: number; top: number; centerX: number; bottom: number }
export interface Segment { x1: number; y1: number; x2: number; y2: number }
export function treeGeometry(layout: TreeLayout): { width: number; height: number; boxes: Map<PersonId, TreeBox>; segments: Segment[] };
```

## Data Models

No new stored data. The layout is computed on every render from `record.family`. The example family is an ordinary `FamilyRecord` (`sources: {}`), saved like any other; it is recognised only by `meId === 'fictional-alex'`. A record saved by Step 06 loads unchanged.

## Algorithms

All functions copy, never mutate. Ids are kept in `Map`s and `Set`s inside the core, and `position` is built with `Object.fromEntries`, so an id such as `"__proto__"` is an ordinary own key.

### T0 `comparePeople(a, b)`

1. Both have `birthYear`: the smaller first. Exactly one has it: that one first. Neither: go on.
2. `compareStrings(a.name, b.name)`, then `compareStrings(a.id, b.id)`, with `compareStrings(x, y) = x < y ? -1 : x > y ? 1 : 0`.

The result is always −1, 0 or 1.

### T1 Tree members

- `meId === null` → `{ rows: [], position: {}, unions: [], others: every id, sorted }`.
- Otherwise `parents` and `children` maps are built from `family.parentLinks` (each list without duplicates). C is a breadth-first search from me over parents and children together. `others` is every other id, sorted.

### T2 Rows

1. `top`: Kahn's algorithm over C. Each person starts with as many unprocessed parents as they have; a person is processed when all of them are, and each child's `top` is raised to `top(parent) + 1`. People with no parents start at 0. This gives `1 + max(top(parent))` without recursion.
2. C is sorted by `top` descending. In that order, `row(p) = top(p)` without children, otherwise `min(row(child)) − 1`. A child's `top` is larger than each parent's, so every child already has its row.

Why the rows start at 0 and none is empty (P2): for every person `row(p) ≥ top(p)`, because a child's row is at least its top, which is at least `top(p) + 1`. Take any person at row r and follow children with the smallest row down to a person without children, at row `R = top`. Its parent with the largest top has `top = R − 1` and a row between `R − 1` and `R − 1`; repeating this up the chain fills every row from `R − 1` down to 0. So every row from 0 to r is used.

### T3 Order within a row

The contract's pseudocode, run on an explicit stack:

```
call(p, partnersFirst):
  if visited(p): return
  mark p visited
  same = partners(p).filter(q => row(q) === row(p))
  partnersFirst ? (place each of same; place p) : (place p; place each of same)
  kids = children(p) sorted
  push frame [ (kids[i], i === 0 && kids.length >= 2) for each i ] ++ [ (q, false) for q in partners(p) ]

run(start): call(start, false); while the stack is not empty:
  top frame finished → pop; otherwise take its next task (k, flag) and call(k, flag)

for each person in C, by row ascending then sorted: run(person)
```

Each frame is processed to its end before the frame below it continues, which is exactly the order of the recursive version: a child's whole subtree is visited before the next child, and the `visited` check happens at the moment of the call. `partners(p)` is the other parents of p's children, without duplicates, sorted.

### T4 Positions

For each row r and index i: `position[id] = { row: r, x: i − (n − 1) / 2 }`, with `n = rows[r].length`.

### T5 Unions

- For each person of C with at least one parent: the key is `JSON.stringify` of the parent ids in plain string order. People with the same key form one union.
- `parentIds` and `childIds` are sorted by `position.row`, then `position.x`.
- Unions are sorted by their parent ids in plain string order, compared element by element; a prefix comes first.

### T6 `registerGenerations(family, layout)`

- `meId === null` or `!Object.hasOwn(layout.position, meId)` → `[]`.
- For each `r`, `ids = rows[r]` without people whose `placeholder === true` and whose `conditions` is empty. Non-empty rows become `{ offset: position[meId].row − r, ids }`.

## Screens

### Navigation (U1)

`App.tsx` keeps the view in state. The four nav buttons are "My family", "Family tree", "Read a certificate", "Questions for your doctor"; the current one has `aria-current="page"`. The Family Record Page is a fifth view without a nav button; while it is open no nav button is current. Picking any nav button clears the message and the highlight. The app still opens on "My family".

### Family tree view (U2, U3)

- No me → the "start on My family" text and a button that goes there.
- Otherwise: heading, a short intro, "Open the Family Record Page", the highlight banner (when highlighting), the tree region, the details panel, then the people not connected.
- **Tree region:** `<div role="region" aria-label tabindex="0" class="overflow-x-auto">` holding a `relative` box of the computed width and height (centred with `mx-auto` when narrower than the page). The box holds one `<svg aria-hidden="true">` at the back and the person buttons, absolutely placed, in `rows` order (row by row, left to right). `max-w-full` on the region keeps the page itself from scrolling sideways at 375 px.
- **Person button:** a fixed-size card (192 × 196 px) with the name, the kinship label, `yearsText`, the original text of up to two conditions, then "and N more". The button's content is its accessible name, so the name includes the name and kinship label (and "Behind this question" when it is highlighted). Me has a thick ink border and a filled name band; a person who has died has the ghost left border (as on "My family"); a placeholder is dashed and says "Not recorded yet". A highlighted person has a 4 px warning outline and the visible text "Behind this question". The selected person has `aria-pressed="true"`.
- **Geometry:** with W = the longest row, a person at `(row, x)` has `left = pad + ((W − 1) / 2 + x) × (width + gapX)` and `top = pad + row × (height + gapY)`. For each union:
  - all parents in one row: two parents get a horizontal line between their facing edges at mid-height; the drop starts at the middle of the parents (mid-height) or under the only parent; it runs down to a bar at `top(first child row) − gapY / 2`, which spans the drop and every child; a short line runs from the bar down to each child;
  - parents in different rows: a straight line from the bottom of each parent to the top of each child.
- **Details:** clicking a person selects it and moves focus to the details heading. The panel shows the name, kinship label, years, birthplace, and each condition with its original text, "today:" with the modern term, the ages and "How sure:" with the Step 06 certainty words. "Close details" returns focus to the person's button.
- **Not connected:** when `others` is not empty, a heading, the Step 06 not-connected sentence and a list of their names with years.
- **Highlight:** the banner says "Showing the relatives behind this question:", the question, the not-advice and reassurance sentences, and "Stop highlighting".

### Questions page (U3, U4)

Each ask-doctor `FindingCard` gains "Show these relatives in the tree" (described by the question heading). It passes the finding's question and the ids of its `relatives` to `App`, which opens the tree with that highlight. "Open the Family Record Page" sits under the page heading when there is a me.

### Family Record Page (U4)

- A toolbar (hidden in print): "Back" (to the view that opened the page) and "Print this page" (`window.print()`).
- The register: an outer frame with a double ink border and corner diamonds, an inner frame with a thin rule, both with `box-decoration-break: clone` so each printed page gets the full frame where the browser supports it.
- Inside: for the example family, "FICTIONAL EXAMPLE" and the banner sentence; "Family Record"; me's name; an ornamental rule; one section per `registerGenerations` entry headed `generationHeading(offset)`; each person is an entry of ruled lines (name, kinship label, years, birthplace, each condition).
- Footer "Questions for our doctor": every ask-doctor finding (question, "Because of" with name, kinship label and original text, citation title, organization and year, and the full URL as the link text), the reassurance when there is at least one, then the R0 findings under "Not a family risk", then the not-advice sentence. With no ask-doctor findings, the "no questions yet" text takes the place of the findings.
- **Print CSS:** in `@media print` the colour variables become dark ink on white; the header, nav, status line, fictional banner and toolbar have `print:hidden`; `@page` has a margin; entries and questions have `break-inside: avoid`; headings have `break-after: avoid`; `print-color-adjust: exact` keeps the ornaments.

### Example family (U5)

- `FamilyPage` passes `onShowExample` to `StartForm` only when `Object.keys(family.people).length === 0`; the start form then shows a short line and "Show a fictional example family", which commits `createFictionalFamily()`.
- `App` renders `FictionalBanner` under the header on every view while `isFictionalFamily(store.record)`. "Clear the example" opens the same confirmation as "Delete everything" (its title, the Step 06 delete sentence, its buttons) and then calls `deleteEverything`, switches to "My family" (the start form) and shows "Your family record was deleted from this browser."

### Smaller bundle (U7)

`App.tsx` loads `ReaderView` with `React.lazy(() => import('./ui/ReaderView'))` inside `<Suspense>` with a one-line loading status ("Opening the certificate reader…"). The reader is still mounted on its first visit and then only hidden, so a read survives switching views. The review code (`AddToFamily`, `CertificateReview`, `ReviewParts`, `review-state`) moves into the same chunk. The tree view and the Family Record Page are also `React.lazy` views (D6), with `src/core/tree` in a chunk of its own. `vite.config.ts` is unchanged.

## Error Handling

- The core never throws for families that satisfy the graph's invariants. A `meId` that names nobody is treated like `null` (C1). A family whose links contain a cycle cannot be built by the graph API or imported; `layoutTree` throws a plain `Error` for one rather than loop (C2).
- `generationHeading` returns `''` for an offset that is not an integer (C13).
- Clearing the example uses the same failure path as "Delete everything": on failure the dialog closes and the banner shows "Your family record could not be deleted from this browser. Please try again."

## Correctness Properties

*A property is a characteristic or behaviour that should hold true across all valid executions of a system: a formal statement about what the system should do. Properties are the bridge between human-readable requirements and machine-verifiable correctness guarantees.*

Random families for these properties: 0–14 people with ids from a pool that includes `"__proto__"`, names from a small list (so ties on name happen), birth years that are often missing or equal, random sex, living and placeholder flags, and 0–2 conditions. People are put in a random order; each person may get up to two parents among the people before it in that order, so the links form a valid acyclic family with at most two parents each. `meId` is a random person or `null`. A second generator builds deep families (long chains with a partner at each level).

### Property 1: Tree members and others (P1)

*For any* family, every person in C (computed independently by a breadth-first search from me) appears exactly once in `rows`, with `position[id]` equal to its row and index; `position` has no other own keys; and every person not in C appears exactly once in `others`, which is sorted. With `meId === null`, C is empty.

**Validates: Requirements 2.1, 2.2, 2.3, 5.2**

### Property 2: Parents above children, no empty row (P2)

*For any* family and any parent link whose two people are in the tree, `position[parent].row < position[child].row`; and no row of `rows` is empty.

**Validates: Requirements 3.3, 3.4**

### Property 3: Centred rows (P3)

*For any* family, every id at index i of a row of length n has `position[id].x === i − (n − 1) / 2`.

**Validates: Requirements 5.1**

### Property 4: One union per parent set (P4)

*For any* family, every tree person with at least one parent is in the `childIds` of exactly one union, whose `parentIds` are exactly that person's parents (as a set); every child of a union has that same parent set; `parentIds` and `childIds` are sorted by row, then `x`; and the unions are sorted by their parent ids as T5 says.

**Validates: Requirements 6.1, 6.2, 6.3**

### Property 5: Order-independent and pure (P5)

*For any* family, rebuilding it with the people and the parent links in another random order gives a deep-equal layout and deep-equal register generations; and calling `layoutTree`, `registerGenerations` and `comparePeople` on deep-frozen inputs neither throws nor changes them.

**Validates: Requirements 8.2, 8.3**

### Property 6: Register generations (P6)

*For any* family, `registerGenerations(family, layoutTree(family))` equals the rows from top to bottom, each as `{ offset: row(me) − r, ids }` with the placeholders that have no conditions removed, leaving out empty rows; it is `[]` when `meId` is `null`.

**Validates: Requirements 7.1, 7.2, 7.3**

### Property 7: comparePeople is a total order (P7)

*For any* people a, b and c, `comparePeople` returns −1, 0 or 1; `comparePeople(a, b) === −comparePeople(b, a)`; it is 0 exactly when birth year, name and id are all equal; and it is transitive.

**Validates: Requirements 1.1–1.4**

### Property 8: Same layout as the literal recursive rules (P8)

*For any* family (random or deep), `layoutTree` deep-equals a second implementation written in the test straight from the contract's wording: recursive `top`, `row` and `visit`, members by a fixpoint over the links, and no code shared with `layout.ts`. This checks that the explicit-stack version of T3 visits in exactly the recursive order.

**Validates: Requirements 2.1–2.3, 3.1–3.4, 4.1–4.7, 5.1, 6.1–6.3**

## Testing Strategy

- **Framework:** Vitest and fast-check (existing dev dependencies; nothing new). Core tests run in Node.
- **Unit tests (`src/core/tree/tree.test.ts`), one `describe` per rule:** T0 (birth years, missing years last, plain string order of names and ids, 0 only for equal people); T1 (no me, spouse through a shared child, people not connected, links among others); T2 (married-in person one row above their child, a person whose row is below their top); T3 (the example family, partner outside the first of two children, partner after the person with one child, a person with two partners, partners in different rows, start order); T4 (centred `x`, `"__proto__"` as an own key); T5 (grouping, single parent, parents in different rows sorted by row, union order with a prefix and with ids whose string order differs from their row order); T6 (offsets, placeholders with and without conditions, an empty row left out, no me, me without a position). Plus a 5,000-generation family that must not overflow the stack, and `MODULE_NAME`.
- **Property tests (`src/core/tree/tree.property.test.ts`):** P1–P8, each tagged with the requirements it validates; 300 runs each for random families, plus 50 deep families for P2, P6 and P8. A seeded check confirms the generators reach two-parent unions with several children, four or more rows, people not connected, `"__proto__"` as a tree member, and lines of 100 generations or more.
- **Example family (`src/demo/fictional-family.test.ts`):** the exact data (every person, condition and link of the contract's tables, a new object per call, absent keys), import round trip through `importRecord(exportRecord(...))`, `isFictionalFamily`, the rules (R0, R1 with "age 39", R2 with Arthur, Edna and Walter, R5, R6, and nothing else), the kinship labels, the rows and the register generations with their headings.
- **Copy (`src/ui/family-tree-copy.test.ts`):** the four required sentences and "Family tree", the whole `generationHeading` table from −6 to 7 (plus odd arguments), and no banned phrase in any string of `familyTreeCopy`, calling each function with typical and odd arguments.
- **Geometry (`src/ui/tree-geometry.test.ts`):** boxes from row and `x`, the bar and drops for parents in one row, and straight lines for parents in different rows.
- **Browser check (`npm run preview`, Chrome over the DevTools protocol from a script outside the repo):** the contract's acceptance path 4.1–4.8, print media emulation, the network log, and a 375 px viewport. Results under "Verification".

## Contract issues found (rules kept exactly as written)

Each item says what the wording leaves open and what the code does. Nothing here adds a rule; the choices only matter for inputs where two readings would differ.

- **C1 T1 a `meId` that names nobody.** The graph's invariants (I6) never allow it, and T1 only covers `null`. The code treats it like `null` (empty tree, everyone in `others`) instead of putting an unknown id in the tree. T6 then returns `[]` because me has no position.
- **C2 Inputs outside the graph's invariants.** Links naming unknown people, duplicate links and self-links are ignored, as the graph's own `parentsOf` ignores duplicates. A cycle cannot be built or imported; if one is passed anyway, `layoutTree` throws an `Error` instead of looping forever.
- **C3 T2 "ties in any order".** The rows do not depend on the tie order: `row(p)` depends only on p's children, and every child has a larger `top`. The code sorts by `top` descending and keeps that literal order. The claim "every row from 0 to the last is used" holds for every family (proof under T2), and P2 tests it.
- **C4 T3 recursion depth.** `visit` is written recursively in the contract. A deep family would overflow the JavaScript call stack, so the code runs the same visits on an explicit stack in the same order (each frame finished before the one below continues, and the `visited` check made at call time). The 5,000-generation test covers it.
- **C5 T3 partners in another row.** `same` only holds partners in p's row; a partner in another row is placed when it is visited, through `partners(p)` or the start loop. Kept as written.
- **C6 T3 a partner placed before it is visited.** A partner in `same` is placed next to p before its own visit. Its later visit places its own same-row partners (for example a second spouse) after the people already in that row, possibly far from it. Kept as written.
- **C7 T3 `partnersFirst` belongs to the child.** `visit(k, i === 0 && kids.length >= 2)` puts the partners of the *child* k before k. With one child the flag is false, so that child's partner stands right after it. Kept as written.
- **C8 T3 start order.** "by row ascending and then sorted" is read as: row ascending, ties by `comparePeople`.
- **C9 T5 children in different rows.** Siblings can end up in different rows (when one has a partner with a longer ancestry). `childIds` is sorted by row, then `x`, as written. The drawing puts the union's bar above the highest of the children's rows (C21).
- **C10 T5 two orders.** `parentIds` inside a union is in row/x order, while the unions are ordered by their parent ids in plain string order. Both are kept as written, so a union's first parent id is not always its smallest id.
- **C11 T6 people the family does not know.** A layout made from another family may name ids that are not in `family.people`. They are not placeholders, so they are kept. `row(me)` is read from `layout.position`.
- **C12 T0 result values.** The contract asks for an order, not values; the code returns exactly −1, 0 or 1.
- **C13 U6 `generationHeading` outside the integers.** The table covers every integer offset. For a value that is not an integer number the function returns `''`, and for an integer so large that the text cannot be built it also returns `''` instead of throwing. `G(n)` is not capped otherwise. `registerGenerations` only gives integer offsets.
- **C14 U4 "the 'no questions yet' text instead".** Read as replacing the list of ask-doctor findings (and so the reassurance, which needs one). The R0 findings and the not-advice sentence still follow, so every results screen keeps the not-advice note (medical-safety.md).
- **C15 U4 birthplace line.** An entry shows the birthplace line only when a birthplace is recorded, as the people list does.
- **C16 U2 accessible name.** The button has no `aria-label`; its visible content is its name, so it includes the name and kinship label and also the years, conditions and "Behind this question" (label in name, WCAG 2.5.3).
- **C17 U3 "relatives" may include me.** R2 counts me when I am affected, so the highlight then marks me too: exactly the finding's `relatives`.
- **C18 U5 "no people at all".** A record with people but no me (for example after deleting yourself) shows the start form without the example offer. Storing the example replaces the record as it is, including any unused sources.
- **C19 U5 "exactly like Delete everything".** The banner opens the same dialog (title "Delete everything?", the Step 06 delete sentence, "Delete everything" and "Cancel"), so it also deletes anything the user added to the example.
- **C20 U1 and the record page.** The Family Record Page is a view with no nav button, so while it is open no nav button has `aria-current`. "Back" returns to the view that opened it, and the highlight is kept across that trip because no nav view was picked.
- **C21 U2 connectors for children in different rows.** The bar sits half a gap above the highest child row and a line drops to each child, crossing behind any rows in between.
- **C22 U4 a border on every printed page.** CSS cannot draw a frame on each page from one element except with `box-decoration-break: clone`. Where a browser does not support it for page breaks, the frame is open at the page breaks.
- **C23 U7 what moves to the lazy chunks.** `src/core/certificate` stays in the main bundle because `src/core/record` imports it. The reader screens and the Step 06 review screens move into the reader's chunk. Loading the reader on demand was not enough on its own (503 kB), so "anything else needed" is read as the two new views as well (D6).

## Decisions

- **D1 No change to `familyRecordCopy`.** The nav label is `familyTreeCopy.nav`, which K2 allows, so the Step 06 copy file stays byte for byte as it was.
- **D2 Details panel focus.** Clicking a person moves focus to the panel heading (so keyboard and screen-reader users land on the details), and "Close details" returns focus to the person.
- **D3 Banner text.** The highlight banner repeats the not-advice and reassurance sentences, because it shows a question outside the questions page (medical-safety.md).
- **D4 Fixed card size.** Cards have a fixed size, with long text clamped, so that connector lines meet the cards exactly. The full text is in the details panel and the button's accessible name.
- **D5 Ghost accent only for people who died.** A placeholder has `living: false` only because nothing is known about it, so in the tree it is dashed and says "Not recorded yet" without the ghost accent.
- **D6 What else is loaded on demand.** Lazy-loading the reader alone left the main chunk at 503 kB once the new screens were added, so the tree view and the Family Record Page are also `React.lazy` views (each with a one-line "Opening…" status). The main chunk is then 487 kB.
- **D7 Relatives in the register footer** read "Name, kinship label: original text" (for example "Edna Ashdown, great-aunt (father's side): Carcinoma of corpus uteri"), which avoids nested brackets.

## Verification (2026-11-23)

- `npm run typecheck`, `npm run build` and `npm run validate:glossary` (135 entries) pass. `npm test -- --run`: 50 files, 804 tests (749 before this step).
- `npm run build` prints no 500 kB warning. Main chunk 487 kB (142.7 kB gzipped), down from 506 kB; `ReaderView` 30 kB, `FamilyTreeView` 8 kB, `FamilyRecordPage` 5 kB and `tree` 3 kB load on demand. `vite.config.ts` is unchanged.
- `src/core/tree/` imports only types from `../graph`. Only K6 paths changed; `package*.json` are unchanged.
- Browser, `npm run preview` in headless Chrome at 1280 px with a fresh profile (the page is cross-origin isolated):
  1. The start form offered "Show a fictional example family". It showed the banner with the fictional sentence and "Clear the example", and "10 people" under "My family". The nav had the four buttons in order, with "My family" current.
  2. "Family tree": rows Josiah, Hannah / Ruth, Walter, Edna / Margaret, Arthur, Thomas / Alex, Lily, in that DOM order, with 15 connector lines in an `aria-hidden` SVG. The region is named "Family tree drawing" with `tabindex="0"`. Clicking Edna showed her details (great-aunt (father's side), born 1924 · died 1971, "Carcinoma of corpus uteri", "today: cancer of the womb lining (endometrial cancer)", "Age at death: 47", "How sure: On a record …"), with focus on the details heading.
  3. "Questions for your doctor": R1, R2, R5 and R6 each have "Show these relatives in the tree"; R0 is under "Not a family risk". On R2 it opened the tree with the banner naming the Lynch question; exactly Walter, Edna and Arthur had the warning ring and "Behind this question". "Back" from the record page kept the highlight; "Stop highlighting" and the nav ended it.
  4. "Open the Family Record Page": "FICTIONAL EXAMPLE" with the banner sentence, "Family Record", "Alex Ashdown", the headings "Great-grandparents' generation", "Grandparents' generation", "Parents' generation", "Your generation", then "Questions for our doctor" with the five full URLs as text, the reassurance, "Not a family risk" and the not-advice sentence. No nav button is current. "Print this page" called `window.print()` once. With print media emulated, the header, nav, status line, banner and every button are hidden, the register is white with dark ink (`rgb(28, 20, 12)`) and a 6 px double border, and the fictional mark is still shown. `Page.printToPDF` gave 4 Letter pages, each with the full frame; every page starts at a whole entry or question (Edna, "Questions for our doctor", question 3).
  5. After a reload the example family and its banner were back.
  6. "Clear the example" opened the "Delete everything?" dialog with the Step 06 delete sentence. Confirming returned to the start form with "Your family record was deleted from this browser." and the example offer. Starting as "Sam Fictional" and adding a parent gave a tree of two rows with a connector.
  7. "Read a certificate" loaded its chunk only when first opened. The Kane sample read in about 60 s with exactly the Step 05b values ("Koargane Buske", "Female", "March 15th 1832", "80 2", …, "Canli Candiae dilitatin 2ds"), and the fields were unchanged after switching to "My family" and "Family tree" and back.
  8. Every request went to the preview origin (11 for the main path, plus `blob:` for the reader). No console errors or exceptions.
- A seeded record with placeholder parents, a brother with three conditions and a person not connected showed dashed "Not recorded yet" cards, "and 1 more", the not-connected list with the Step 06 sentence, and a register with only "Your generation" (the empty placeholders left out). Keyboard: Tab from the region reaches the first person, Enter opens the details with focus on the heading, and "Close details" returns focus to the person.
- At 375 px, "My family", "Family tree", "Questions for your doctor" and the Family Record Page have no horizontal page scroll (`scrollWidth` 375); the tree scrolls inside its region (648 of 341 px); no visible button, link, select or text input is under 44 px.
