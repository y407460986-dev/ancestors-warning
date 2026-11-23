# Step 07 — tree-and-record-page: interface & acceptance criteria

> 中文说明：第 7 步"家族树和家族记录页"。
> - 新增"Family tree"页面：用我们自己的纯 TypeScript 布局算法画家族树（不引入 family-chart 这类新依赖）。点"Show these relatives in the tree"，会把某个问题背后的亲人在树上标出来。
> - 新增可打印的"Family Record Page"：仿 19 世纪的家族登记页，按辈分列出每个人和他们的病，页脚是"Questions for our doctor"和出处。
> - 新增一个明确标注"虚构"的示例家庭（Ashdown 一家，四代人），一键载入，用来做演示视频。它会触发 R0、R1、R2、R5、R6 五条规则。
> - 把读证书页面改成用到时才加载，让主程序包回到 500 kB 以下。

## K — How Kiro must do it
| ID | Requirement |
|---|---|
| K1 | Kiro **spec workflow** → a new spec `.kiro/specs/tree-and-record-page/` with `requirements.md` (EARS), `design.md` (with **Correctness Properties** and a "Contract issues found" section), `tasks.md` (all checked). |
| K2 | The layout is pure TypeScript in a new module `src/core/tree/`. It imports only from `src/core/graph`: no React, DOM, `window`, `document`, storage or `crypto`. The example family lives in `src/demo/fictional-family.ts` (plain data; it may import types and pure functions from `src/core`). Screens go in `src/ui/`. All new user-facing text goes in a new `src/content/family-tree.ts` (`familyTreeCopy`); the nav label may instead be added to `familyRecordCopy.nav`. |
| K3 | fast-check property tests for `src/core/tree` (at least these): **P1** every person in me's part of the family appears exactly once in `rows` with a matching `position`, and everyone else exactly once in `others`. **P2** for every parent link inside the tree, the parent's row is smaller than the child's; no row is empty. **P3** in each row, `x = index − (length − 1) / 2`. **P4** every tree person with at least one parent is in exactly one union, whose `parentIds` are exactly that person's parents. **P5** the result does not depend on the order in which people and links were added, and no input is mutated. **P6** `registerGenerations` is the rows from top to bottom, offset from me's row, without placeholders that have no conditions, and without empty generations. |
| K4 | Unit tests: one `describe` per rule T1–T6; the example family (data, rules, labels, rows); the whole `generationHeading` table; and a test that no string in `familyTreeCopy` (including function results) contains any of `BANNED_PHRASES`. `export const MODULE_NAME = 'core/tree'` in `src/core/tree/index.ts`. |
| K5 | **No new dependencies.** The tree is drawn with HTML and SVG; do not add `family-chart` or any chart library. Update the family-tree line in `.kiro/steering/tech.md` and the tree in `.kiro/steering/structure.md` (add `src/core/tree/` and `src/demo/`) to match. |
| K6 | Only touch: `.kiro/specs/tree-and-record-page/`, `.kiro/steering/tech.md` and `.kiro/steering/structure.md` (only the lines K5 names), `src/core/tree/` (new), `src/demo/` (new), `src/ui/`, `src/content/family-tree.ts` (new), `src/content/family-record.ts` (only to add the nav label; the Step 06 sentences and `kinshipLabel` stay exactly as they are), `src/App.tsx`, `src/index.css`. Do **not** modify any other steering or spec, `kickoff/`, `eval/`, `public/`, `scripts/`, `src/core/graph`, `src/core/rules`, `src/core/glossary`, `src/core/certificate`, `src/core/record`, `src/ocr`, `src/data`, `src/storage`, `src/content/certificate-reader.ts`, `src/content/app-shell.ts`, `package*.json`, `vite.config.ts`, `vercel.json`, `index.html`. Do not read or change `.claude/`. Do not commit. |
| K7 | `npm run typecheck`, `npm test -- --run`, `npm run build` and `npm run validate:glossary` pass. `npm run build` no longer prints the "chunks are larger than 500 kB" warning. Last action: create an empty `STEP07_DONE` in the repo root. |

## Exact public API

```ts
// src/core/tree/index.ts
import type { Family, Person, PersonId } from '../graph';

export interface TreePosition { row: number; x: number }          // row 0 is the top row
export interface TreeUnion { parentIds: PersonId[]; childIds: PersonId[] }
export interface TreeLayout {
  rows: PersonId[][];                        // rows[r]: the people in row r, left to right
  position: Record<PersonId, TreePosition>;  // one entry per person in `rows`
  unions: TreeUnion[];                       // children grouped by their exact set of parents
  others: PersonId[];                        // people not connected to me through parent links
}
export interface RegisterGeneration { offset: number; ids: PersonId[] }  // offset: generations above me (negative = below)

export function comparePeople(a: Person, b: Person): number;
export function layoutTree(family: Family): TreeLayout;
export function registerGenerations(family: Family, layout: TreeLayout): RegisterGeneration[];
export const MODULE_NAME = 'core/tree';
```

```ts
// src/demo/fictional-family.ts
import type { FamilyRecord } from '../core/record';

export const FICTIONAL_ME_ID = 'fictional-alex';
export function createFictionalFamily(): FamilyRecord;           // a new object on every call
export function isFictionalFamily(record: FamilyRecord): boolean; // record.family.meId === FICTIONAL_ME_ID
```

Every function is pure and never mutates its input. "Plain string order" means comparing with `<` and `>` (not `localeCompare`). `position` must hold any id as an own key, including `"__proto__"` (as `src/core/record` already does).

## Exact rules

**T0 comparePeople(a, b).** Compare in this order:
1. `birthYear` ascending; a person without one comes after everyone who has one.
2. `name` in plain string order.
3. `id` in plain string order.

Below, "sorted" means sorted with `comparePeople` (on the people with those ids).

**T1 Who is in the tree.**
- If `family.meId` is `null`, the result is `{ rows: [], position: {}, unions: [], others }`, where `others` is every person, sorted.
- Otherwise the tree holds `C`: me, plus everyone reachable from me by following parent links in either direction (up to parents, down to children, again and again). This brings in, for example, a spouse through a shared child.
- `others` is everyone not in `C`, sorted.

**T2 Rows** (for the people in `C`):
1. `top(p)` is 0 when p has no parents, otherwise `1 + max(top(parent))`.
2. Then go through the people in **decreasing** `top` (ties in any order) and set:
   - `row(p) = top(p)` if p has no children;
   - otherwise `row(p) = min(row(child)) − 1`.

So a person who married into the family sits one row above their child, not at the top. Rows start at 0, and every row from 0 to the last is used.

**T3 Order within a row.** Start with empty `rows`, and nobody placed or visited. Then:

```
partners(p) = the other parents of p's children, without duplicates, sorted
place(p)    = if p is not placed yet: append p to rows[row(p)] and mark it placed
visit(p, partnersFirst):
  if p was visited: stop. Mark p visited.
  same = the partners(p) whose row equals row(p)
  if partnersFirst: place each of same in order, then place(p)
  else:             place(p), then place each of same in order
  kids = p's children, sorted
  for each kid k at index i: visit(k, i === 0 && kids.length >= 2)
  for each q in partners(p): visit(q, false)
Start: for each person in C, by row ascending and then sorted: visit(person, false)
```

A partner therefore stands on the outer side of the first child in a family of two or more children, and right after the person otherwise.

**T4 Positions.** `position[p] = { row: r, x: i − (n − 1) / 2 }`, where p is at index `i` of `rows[r]` and `n = rows[r].length`. So each row is centred on 0, one unit apart.

**T5 Unions.**
- Group every person in `C` that has at least one parent by their exact set of parents. Each group is one union.
- `parentIds` and `childIds` are sorted by row, then by `x`.
- The unions are sorted by their parent ids: sort each union's parent ids in plain string order, then compare these lists element by element in plain string order. A list that is a prefix of the other comes first.

**T6 registerGenerations(family, layout)** — for the Family Record Page.
- If `family.meId` is `null`, or me has no position, return `[]`.
- Otherwise, for each row `r` from top to bottom, take `rows[r]` in order, without placeholders (`placeholder === true`) that have no conditions.
- Each such row becomes `{ offset: row(me) − r, ids }`. Rows that end up empty are left out.

## The fictional example family (exact)

`createFictionalFamily()` returns `{ version: 1, family, sources: {} }`.
- `family.meId` is `'fictional-alex'`.
- Every person has `sourceIds: []`, and no `placeholder` key.
- Living people have no `deathYear` key.
- `birthplace` is present only where the table gives one.
- Each person id is `fictional-<key>`. Each condition id is `fictional-<key>-1`; nobody has more than one condition.

| key | name | sex | born | died | living | birthplace | condition |
|---|---|---|---|---|---|---|---|
| josiah | Josiah Ashdown | male | 1871 | 1923 | false | Cornwall, England | Dropsy |
| hannah | Hannah Ashdown | female | 1874 | 1931 | false | Ohio | Consumption |
| walter | Walter Ashdown | male | 1916 | 1968 | false | — | Carcinoma of colon |
| ruth | Ruth Ashdown | female | 1919 | 1990 | false | — | Apoplexy |
| edna | Edna Ashdown | female | 1924 | 1971 | false | — | Carcinoma of corpus uteri |
| arthur | Arthur Ashdown | male | 1946 | — | true | — | Cancer of colon |
| margaret | Margaret Ashdown | female | 1948 | — | true | — | Sugar diabetes |
| thomas | Thomas Ashdown | male | 1950 | 1984 | false | — | Sudden heart failure |
| alex | Alex Ashdown | female | 1990 | — | true | — | — |
| lily | Lily Ashdown | female | 1993 | — | true | — | — |

The conditions, exactly. A dash means the key is absent.

| originalText | modernTerm | category | heritability | ageAtDiagnosis | ageAtDeath | certainty |
|---|---|---|---|---|---|---|
| Dropsy | swelling caused by fluid building up in the body | other | unclear | — | 52 | confirmed |
| Consumption | tuberculosis of the lungs, an infection caused by bacteria | infection | not_a_family_risk | — | 57 | possible |
| Carcinoma of colon | colorectal cancer: cancer of the large bowel | colorectal-cancer | may_run_in_families | 51 | 52 | confirmed |
| Apoplexy | stroke: sudden loss of brain function from a burst or blocked blood vessel in the brain | stroke | unclear | — | 71 | confirmed |
| Carcinoma of corpus uteri | cancer of the womb lining (endometrial cancer) | endometrial-cancer | may_run_in_families | — | 47 | confirmed |
| Cancer of colon | colorectal cancer: cancer of the large bowel | colorectal-cancer | may_run_in_families | 49 | — | confirmed |
| Sugar diabetes | diabetes: too much sugar in the blood | diabetes | may_run_in_families | 55 | — | probable |
| Sudden heart failure | sudden death from a heart cause | sudden-cardiac-death | may_run_in_families | — | 34 | confirmed |

Parent links (parent → child), in this order:
- josiah → walter, hannah → walter, josiah → edna, hannah → edna;
- walter → arthur, ruth → arthur, walter → thomas, ruth → thomas;
- arthur → alex, margaret → alex, arthur → lily, margaret → lily.

What this gives (Claude has checked it):
- `evaluateRules` → R0 (Hannah), R1 (Arthur; the question says "age 39"), R2 (Arthur, Edna, Walter), R5 (Thomas), R6 (Margaret).
- The rows are:
  - `[josiah, hannah]`
  - `[ruth, walter, edna]`
  - `[margaret, arthur, thomas]`
  - `[alex, lily]`
- Every name, date and illness is invented. Do not add real people or real certificates to it.

## U — Screens (`src/ui/`, copy in `src/content/family-tree.ts`)
| ID | Requirement |
|---|---|
| U1 | **Navigation.** Four buttons, in this order: "My family", "Family tree", "Read a certificate", "Questions for your doctor". The current one has `aria-current="page"`. Still opens on "My family". |
| U2 | **Family tree view** (from `layoutTree`).<ul><li>Without a "me", it asks the user to start on "My family", with a button that goes there.</li><li>Every person in `rows` is a `<button>` placed by its row and `x`. It shows:<ul><li>the name;</li><li>the kinship label (`familyRecordCopy.kinshipLabel`);</li><li>the years, as in the people list;</li><li>the original text of up to two conditions, then "and N more".</li></ul></li><li>Its accessible name includes the name and the kinship label.</li><li>Styles: me stands out; people who have died use the "ghost" accent; placeholders are dashed and say "Not recorded yet".</li><li>Connectors for each union, in an `aria-hidden` SVG behind the buttons:<ul><li>two parents in the same row are joined by a horizontal line;</li><li>a line runs from the middle of the parents (or from the only parent) down to a bar above the children, then down to each child;</li><li>for parents in different rows, a line from each parent to each child is enough.</li></ul></li><li>The buttons are in DOM order row by row, left to right.</li><li>The tree sits in a scrolling region (`role="region"`, an accessible name, `tabindex="0"`). A wide tree scrolls inside it; the page itself never scrolls sideways at 375 px.</li><li>Clicking a person shows a details panel under the tree: name, kinship label, years, birthplace, and every condition (original text, modern term, ages, and certainty in plain words).</li><li>`others` are listed under the tree, with the Step 06 not-connected sentence.</li></ul> |
| U3 | **Show the relatives behind a question.**<ul><li>On "Questions for your doctor", each ask-doctor finding has a button "Show these relatives in the tree".</li><li>It opens "Family tree" with exactly that finding's `relatives` highlighted. A highlighted person has a warning-coloured outline **and** the visible text "Behind this question" (never colour alone).</li><li>A banner above the tree names the question and has a "Stop highlighting" button.</li><li>The highlight also ends when the user picks a view from the nav.</li></ul> |
| U4 | **Family Record Page.** A view that is not in the nav.<ul><li>**Opening it.** A button "Open the Family Record Page" on the tree view and on the questions page opens it. The page has a "Print this page" button (`window.print()`) and a "Back" button.</li><li>**Title.** "Family Record", with me's name under it.</li><li>**Example mark.** For the example family, a visible "FICTIONAL EXAMPLE" mark and the fictional banner sentence, both also printed.</li><li>**Generations.** One section per `registerGenerations` entry, top to bottom, headed `familyTreeCopy.generationHeading(offset)`. Within a section, people appear in the given order. Each person is set on ruled lines:<ul><li>name;</li><li>kinship label;</li><li>years;</li><li>birthplace;</li><li>each condition as its original text, "today:" with the modern term, and the ages.</li></ul></li><li>**Footer "Questions for our doctor".**<ul><li>Every ask-doctor finding, with its question, the relatives (name, kinship label, original text) and the citation. The citation gives title, organization, year and the **full URL printed as text**.</li><li>Then the reassurance line, when there is at least one such finding.</li><li>Then any R0 findings, under "Not a family risk".</li><li>Then the not-advice sentence.</li><li>With no ask-doctor findings, the questions page's "no questions yet" text instead.</li></ul></li><li>**Print CSS** (`@media print`):<ul><li>only the record page prints: no header, nav, buttons, status line or other banners;</li><li>an ornamental border made with CSS only, with no images or web fonts;</li><li>no person entry or question is split across pages;</li><li>dark ink on white.</li></ul></li><li>**Screen style.** On screen the page looks like a 19th-century family register (see visual-style steering).</li></ul> |
| U5 | **Example family.**<ul><li>When the record has no people at all, the start form also offers "Show a fictional example family". It stores `createFictionalFamily()`.</li><li>While `isFictionalFamily(record)` is true, every view shows a banner with the fictional banner sentence and a "Clear the example" button.</li><li>"Clear the example" works exactly like "Delete everything": it asks with the Step 06 delete sentence, then returns to the start form.</li><li>The example is never loaded unless the user asks.</li></ul> |
| U6 | **Copy.** `familyTreeCopy` is a plain object whose values are strings, string-returning functions, or nested objects of those. It must contain, word for word, as string values:<ul><li>"This is a fictional example family. None of these people are real."</li><li>"Family Record"</li><li>"Questions for our doctor"</li><li>"Show a fictional example family"</li></ul>"Family tree" must be in `familyTreeCopy` or in `familyRecordCopy.nav`. `familyTreeCopy.generationHeading(offset)` is exactly:<ul><li>`offset ≥ 2`: `G(offset − 2) + "grandparents' generation"` with the first letter capitalised (2 → "Grandparents' generation", 3 → "Great-grandparents' generation");</li><li>1 → "Parents' generation";</li><li>0 → "Your generation";</li><li>−1 → "Children's generation";</li><li>`offset ≤ −2`: `G(−offset − 2) + "grandchildren's generation"`, capitalised the same way (−2 → "Grandchildren's generation").</li></ul>Here `G(n)` is `'great-'` repeated n times, and apostrophes are ASCII. |
| U7 | **Smaller bundle.** Load the "Read a certificate" view on demand (`React.lazy` with a short loading line), and anything else needed, so that `npm run build` prints no 500 kB warning. Do not change `vite.config.ts`. The reader must keep working exactly as before, including keeping a read when the user switches views and comes back. |
| U8 | **Same standards.**<ul><li>No new network requests.</li><li>Works at 375 px wide.</li><li>44 px touch targets.</li><li>Every input has a label.</li><li>Keyboard usable.</li><li>Follow the visual-style and medical-safety steering.</li><li>Records saved by Step 06 load unchanged (no storage or schema change).</li></ul> |

## Acceptance (Claude runs)
1. **Spec and paths.** The spec files are present and shaped as in K1. The diff touches only the K6 paths, plus the done marker.
2. **Commands.** `npm run typecheck`, `npm test -- --run`, `npm run build` and `npm run validate:glossary` pass, and the build shows no 500 kB warning.
3. **Hidden suite.** Claude's hidden suite passes. It contains:
   - exact tests for T0–T6;
   - the example family;
   - the copy;
   - property tests;
   - a differential test against Claude's own reference on random and deep families;
   - the Step 05/06 suites again.
4. **Browser** (`npm run preview`), from an empty browser:
   1. "Show a fictional example family" → the banner, and 10 people under "My family".
   2. "Family tree": four rows as above, with connectors. Click Edna → her details.
   3. "Questions for your doctor": R1, R2, R5 and R6, and R0 under "Not a family risk". "Show these relatives in the tree" on R2 → Arthur, Walter and Edna are marked "Behind this question".
   4. "Open the Family Record Page": four generation headings, and the questions footer with full URLs. With print media emulated, only the page shows, in its border.
   5. Reload: everything is still there.
   6. "Clear the example" → the start form. Start your own record and add a parent → the tree shows two rows.
   7. The certificate reader still reads the Kane sample, and keeps it across a view switch.
   8. No new network requests; works at 375 px.
