# Design Document: family-insights

## Overview

Step 08 reads more out of the family record that Steps 02–07 built:

1. **Ask your elders** (`elderQuestions`, I1): the gaps that matter most for the questions for the doctor, as questions for older relatives.
2. **Letters to relatives** (`familyLetters`, I2): the rules run again from each living blood relative's own place in the family.
3. **When to ask** (`doctorTimeline`, I3): the ask-doctor findings as a timeline by age, with the colonoscopy start age and year.
4. **Tree colours** (`conditionGroup`, `personGroups`, I4): five illness groups with colours and text labels.

Design goals:

1. **The contract is the source of truth.** Every rule, sort order and tie-break of I1–I4 is implemented as written. Where the wording leaves something open, the literal reading is kept and recorded under "Contract issues found".
2. **Reuse, do not change.** The new core only calls the public `index.ts` of `src/core/graph` (`parentsOf`, `relationshipDegree`), `src/core/rules` (`evaluateRules`, `effectiveAgeBelow`), `src/core/glossary` (`lookupTerm`) and `src/core/tree` (`comparePeople`). No other core, the storage, the record format or the example family changes.
3. **Pure and deterministic.** No `Date` in the core: the current year is a parameter of `doctorTimeline`. Inputs are only read; every result is a new object.
4. **Thin screens, no new dependencies.** Two new views loaded on demand, a timeline section on the questions page, chips and a legend in the tree. All new text is in `src/content/family-insights.ts`.

## Architecture

### Core: `src/core/insights/` (pure TypeScript)

| File | Contents |
|---|---|
| `types.ts` | `ElderQuestionKind`, `ElderQuestion`, `FamilyLetter`, `TimelineEntry`, `ConditionGroup` (the contract's types) |
| `shared.ts` | `compareStrings` (plain string order), `meOf` (me or `null`), `degreesFrom` (degree of every person, computed once) |
| `elder-questions.ts` | `ELDER_QUESTION_KINDS`, I1 `elderQuestions` |
| `letters.ts` | I2 `familyLetters` |
| `timeline.ts` | I3 `doctorTimeline` |
| `groups.ts` | `CONDITION_GROUPS`, I4 `conditionGroup`, `personGroups` |
| `index.ts` | the public API and `MODULE_NAME = 'core/insights'` |

Imports: `../graph`, `../rules`, `../glossary` and `../tree`, each through its `index.ts`. No React, DOM, `window`, `document`, `Date`, storage or `crypto`.

```mermaid
flowchart LR
  graph[core/graph] --> insights[core/insights]
  rules[core/rules] --> insights
  glossary[core/glossary] --> insights
  tree[core/tree: comparePeople] --> insights
  insights --> elders[ElderQuestionsView]
  insights --> letters[LettersView]
  insights --> questions[QuestionsPage: When to ask]
  insights --> treeView[FamilyTreeView: chips and legend]
```

### Screens: `src/ui/`

| File | Role |
|---|---|
| `ElderQuestionsView.tsx` (new, lazy) | U2: "Ask your elders", its cards and the print sheet |
| `elder-question-text.ts` (new) | U2: the card text of one question (pure; picks the `elders.ask` function and its arguments) |
| `LettersView.tsx` (new, lazy) | U3: the letters, "Print this letter", "Copy the letter text", "Print all letters" |
| `letter-text.ts` (new) | U3: the parts of one letter and its plain text (pure; used by the screen and by "Copy") |
| `GroupChip.tsx` (new) | U5: one colour mark plus label |
| `QuestionsPage.tsx` | U3 "Write to your relatives"; U4 "When to ask" before the questions |
| `FamilyTreeView.tsx`, `TreePersonButton.tsx`, `tree-geometry.ts` | U5: legend, chips, fading, cards that grow |
| `App.tsx` | U1 five-button nav, the elders and letters views (lazy), the group filter state |

`src/index.css` gains the five group colours (light, dark), the letter paper, and the print rules for the elder sheet and the letters. `src/content/family-insights.ts` holds `familyInsightsCopy`; `family-record.ts` and `family-tree.ts` are not changed.

## Components and Interfaces

The public API is the contract's, unchanged:

```ts
export type ElderQuestionKind =
  | 'missing-parents' | 'unknown-person' | 'cause-unknown' | 'age-unknown' | 'unclear-term' | 'unconfirmed';
export const ELDER_QUESTION_KINDS: readonly ElderQuestionKind[];
export interface ElderQuestion {
  kind: ElderQuestionKind;
  personId: PersonId;
  conditionId: string | null;
  degree: 1 | 2 | 3;
  note: string | null;
}
export function elderQuestions(family: Family): ElderQuestion[];

export interface FamilyLetter {
  recipientId: PersonId;
  degree: 1 | 2 | 3 | 'distant';
  questions: Finding[];
  reassurance: Finding[];
}
export function familyLetters(family: Family): FamilyLetter[];

export interface TimelineEntry {
  ruleId: RuleId;
  fromAge: number | null;
  fromYear: number | null;
  everyYears: number | null;
  due: boolean;
}
export function doctorTimeline(family: Family, currentYear: number): TimelineEntry[];

export type ConditionGroup = 'heart' | 'cancer' | 'diabetes' | 'not-inherited' | 'other';
export const CONDITION_GROUPS: readonly ConditionGroup[];
export function conditionGroup(condition: Pick<Condition, 'category' | 'heritability'>): ConditionGroup;
export function personGroups(person: Person): ConditionGroup[];

export const MODULE_NAME = 'core/insights';
```

`ELDER_QUESTION_KINDS` and `CONDITION_GROUPS` are frozen arrays.

## Data Models

No new stored data. Everything is computed on render from `record.family`. The group filter is screen state in `App.tsx` and is never saved. A record saved by Step 07 loads unchanged.

## Algorithms

All functions read their input and build new objects; nothing is mutated. "Me" is `family.people[family.meId]` read with `Object.hasOwn`, so a `meId` such as `"__proto__"` works and a `meId` naming nobody counts as no me.

### I1 `elderQuestions(family)`

1. No me → `[]`.
2. `degreesFrom(family, meId)`: `relationshipDegree(family, meId, id)` for every id, once.
3. **missing-parents:** `[meId, ...parentsOf(family, meId) without placeholders]`. Each one with `parentsOf(family, id).length < 2` gives `{ kind: 'missing-parents', personId: id, conditionId: null, degree: id === meId ? 1 : 2, note: null }`.
4. For every id other than `meId` with degree 1, 2 or 3:
   - `unknown-person` when `placeholder === true`; otherwise `cause-unknown` when `living === false` and `conditions.length === 0`;
   - then for each condition, in order: `age-unknown` (`may_run_in_families`, both ages `undefined`), `unclear-term` (`unclear` or `undefined`; note below), `unconfirmed` (`may_run_in_families` and `possible`).
   - The note: `const found = lookupTerm(C.originalText)`; `found.status !== 'unknown'` and `typeof found.entry?.notes === 'string'` and `notes.length > 0` → `notes`, else `null`.
5. Sort with one comparator: degree, kind index, `personId` (plain string order), `conditionId ?? ''` (plain string order). `Array.prototype.sort` is stable, so questions equal in all four keys keep the collection order (C10).

### I2 `familyLetters(family)`

1. No me → `[]`.
2. For every id other than `meId` with degree 1, 2, 3 or `'distant'` whose person has `living === true` and `placeholder !== true`: `findings = evaluateRules({ ...family, meId: id })`, `questions = findings.filter(ask-doctor)`, `reassurance = findings.filter(reassurance)`. Skip when `questions.length === 0`.
3. Sort by the degree's rank (1 → 0, 2 → 1, 3 → 2, `'distant'` → 3), then `comparePeople` on the recipients.

`{ ...family, meId: id }` is a new object; the people and links are shared but only read.

### I3 `doctorTimeline(family, currentYear)`

1. No me → `[]`.
2. For each ask-doctor finding of `evaluateRules(family)`, with its position `i`:
   - **R1:** `conditions` = for each relative, every condition of `family.people[relative.personId]` whose `id === relative.conditionId`. `people` = the distinct `personId`s of the relatives. `early = people ≥ 2 || conditions.some(c => effectiveAgeBelow(c, 60))`. Not early → `fromAge = 40`, `everyYears = null`. Early → `everyYears = 5`; `ages = conditions.map(c => c.ageAtDiagnosis ?? c.ageAtDeath).filter(defined)`; `fromAge = ages.length === 0 ? 40 : Math.max(0, Math.min(40, Math.min(...ages) − 10))`.
   - **Other rules:** `fromAge = fromYear = everyYears = null`.
   - `fromYear = me.birthYear !== undefined && fromAge !== null ? me.birthYear + fromAge : null`.
   - `due = fromAge === null || (me.birthYear !== undefined && currentYear − me.birthYear >= fromAge)`.
3. Order: the due entries in finding order, then the others sorted by `fromAge` ascending with ties by finding position.

### I4 groups

`conditionGroup` checks four `ReadonlySet<string>`s in order (heart categories, the nine cancers, diabetes, infection or injury); the fourth step also matches `heritability === 'not_a_family_risk'`; anything else is `'other'`. A `Set` lookup on the raw string means a category such as `"__proto__"` or `"Stroke"` is simply not matched. `personGroups` collects the groups of the person's conditions in a `Set` and returns `CONDITION_GROUPS.filter(group => found.has(group))`.

## Screens

### Navigation (U1)

`App.tsx` keeps the view in state: `NavView = 'family' | 'tree' | 'reader' | 'questions' | 'elders'`, and two views without a nav button, `'record'` (Step 07) and `'letters'`. The five nav buttons are "My family", "Family tree", "Read a certificate", "Questions for your doctor", "Ask your elders"; the current one has `aria-current="page"`. `go(view)` (a nav pick) clears the message, the tree highlight and the tree's group filter. The group filter lives in `App` so that a nav pick can clear it and a trip to the Family Record Page and "Back" keeps it.

### "Ask your elders" (U2)

- No me → the heading, "Start with yourself on “My family”…" and "Go to My family", as on the tree view.
- Otherwise a toolbar (hidden in print) with "Print these questions" (`window.print()`), the heading, the intro, and an ordered list of cards. A card shows the person's name and kinship label (`kinshipLabelFor` from me), the question text, the `why` line, and for an `unclear-term` question with a note, "Note from our glossary:" and the note. `elder-question-text.ts` picks the `elders.ask` function for the kind with `name` = the person's name, `isMe` = the person is me, `original` = the condition's original text and `isCancer` = the condition's category is `other-cancer`.
- No questions → `elders.none`.
- **Print:** the colour variables already switch to dark ink on white. In `@media print` an `.elder-question` loses its card frame, keeps `break-inside: avoid`, and gets three ruled answer lines from CSS alone: a `::after` box with a top and a bottom border, plus the card's own bottom border, evenly spaced (D4). The header, nav, banner and toolbar are `print:hidden`, so the sheet is only the heading, the intro and the questions.

### Letters (U3)

- "Write to your relatives" sits next to "Open the Family Record Page" on "Questions for your doctor" when there is a me, and opens the `'letters'` view. "Back" returns to "Questions for your doctor".
- The top (hidden in print): "Back", "Print all letters", the heading, the privacy sentence and a line saying the page never sends a letter. No letters → `letters.none`.
- Each letter is an `<article>` styled as paper (`.letter-paper`). `letter-text.ts` builds its parts once, and both the screen and "Copy" use them, so the copied text is what the letter shows: the FICTIONAL EXAMPLE mark and banner sentence (example family only), the salutation, the opening, the numbered questions (question, "Because of" with "Name, kinship label: original text" for each relative, labels from the recipient with `kinshipOf(family, recipientId, relativeId)`, and the citation: title, organization and year, and the full URL as text), the reassurance line, "Not a family risk" with the recipient's R0 findings in the same form, the not-advice sentence, and "With love," with me's name.
- **Print this letter:** `flushSync` sets `printTarget` to the letter's id, then `window.print()`; every other letter gets `print:hidden`; an `afterprint` listener clears the target (D7). **Print all letters:** the target is `'all'`, and every letter after the first gets `break-before: page`.
- **Copy the letter text:** `navigator.clipboard.writeText(letterPlainText(parts))`. Success → a status line under the letter's buttons ("The letter to Arthur Ashdown was copied…"). Failure, or no clipboard → an inline `role="alert"` asking the user to select the letter's text and copy it by hand (D8).

### When to ask (U4)

`QuestionsPage` calls `doctorTimeline(family, new Date().getFullYear())` when there is a me and at least one ask-doctor finding, and shows a section headed "When to ask" before the questions: "At your next check-up" with the titles of the due entries (left out when nothing is due, C29), then each entry that is not due as "From age 39 (2029), then every 5 years" with its title. Each title is a link to `#finding-<ruleId>`, the heading of its question card (focusable with `tabIndex={-1}`).

### Tree colours (U5)

- `GroupChip` draws one chip: a small square in the group's colour (`aria-hidden`) and `groups.label(group)` in ink, inside a border of the group's colour. `TreePersonButton` shows one chip per group of `personGroups(person)`, so the label, never the colour alone, says the group.
- **Cards that grow (D3):** `treeGeometry(layout, cardHeight)` takes one card height for the whole tree (default `CARD.height`, so Step 07 callers and tests are unchanged). `FamilyTreeView` measures: on a new layout, family or highlight it renders the cards with `height: auto` and `min-height: CARD.height` in a layout effect pass, takes the tallest `offsetHeight`, and renders again with that height before the browser paints. Connectors are computed from the same height, so they still meet every card.
- **Legend:** above the tree, headed "Colour by illness": one toggle (`aria-pressed`) per group that a tree person has, in `CONDITION_GROUPS` order, and "Show everyone". Pressing the chosen group again also shows everyone. The legend is left out when nobody in the tree has a group (C30).
- **Choosing a group:** people with it keep the card background and get a band in the group's colour along the top edge (an overlay, so the card does not change size) and a shadow; the others are faded: parchment background like the tree's own, text in the soft ink colour (still 7:1), no shadow, and chips whose colour mark and border fade while their label keeps its contrast (D5). A `role="status"` line says "Cancer and growths: 3 people in the tree". The Step 07 highlight ring and "Behind this question" work as before, with or without a group.
- **Colours** (`src/index.css`, light / dark): heart `#8a2846` / `#e79bb1` (wine), cancer `#5b3f86` / `#c3a8eb` (plum ink), diabetes `#8a6414` / `#e3bd5f` (ochre), not-inherited `#3f6b4a` / `#9fcf9f` (sage), other `#6b6259` / `#c9bfb2` (warm grey). Each reaches at least 4.9:1 against the card colour, so even the marks are easy to see; chip text is ink on card (about 15:1) or soft ink on parchment when faded (about 7:1).

### Bundle (U7)

`ElderQuestionsView` and `LettersView` are `React.lazy` views inside `<Suspense>` with the existing one-line "Opening…" status. `src/core/insights` is imported by `QuestionsPage` (for the timeline), so it stays in the main chunk; the two views and the letter text builder move to their own chunks. `vite.config.ts` is unchanged. Because the letters chunk also imports `src/core/record`, the bundler now puts the code shared by the main chunk and the lazy views (record, certificate and glossary data) in a chunk of its own, which `index.html` preloads (see "Verification").

## Error Handling

- The core never throws for families that satisfy the graph's invariants. No me → `[]` for `elderQuestions`, `familyLetters` and `doctorTimeline`. `conditionGroup` accepts any category string and any heritability, and `personGroups` any person.
- A clipboard that is missing or refuses (no permission, page not focused) shows the "copy it by hand" alert; nothing is retried and nothing leaves the browser.
- If `afterprint` never fires, the print target stays set until the next print button or until the view closes; the next "Print all letters" or "Print this letter" replaces it.

## Correctness Properties

*A property is a characteristic or behaviour that should hold true across all valid executions of a system: a formal statement about what the system should do. Properties are the bridge between human-readable requirements and machine-verifiable correctness guarantees.*

Random families for these properties: 0–12 people with ids from a pool that includes `"__proto__"` and `"toString"`, names and birth years from small sets (so `comparePeople` ties on years happen), random sex, `living` and `placeholder` flags, and 0–3 conditions each with ids unique within the person. Categories are mostly the 18 real ones, sometimes unknown strings (`"Stroke"`, `"cancer"`, `"__proto__"`) or missing; heritability is any of the three or missing; certainty any; ages are missing, boundary values (0, 9, 10, 39, 49, 50, 59, 60, 61), any integer up to 100, or a fraction; original texts are glossary terms with and without notes, spelling variants that match fuzzily, unknown words and banned phrases. People are put in a random order and each may get up to two parents among the people before it, so the links form a valid acyclic family with at most two parents each. `meId` is a random person, `null`, or an id that names nobody. Birth years of me are sometimes missing.

### Property 1: Elder questions are about the right people, in order, without repeats (Q1)

*For any* family, every question of `elderQuestions` names a person of the family; a `missing-parents` question is about me (degree 1) or a non-placeholder parent of me (degree 2) with fewer than 2 parents; every other question is about a person other than me whose degree from me equals its `degree`; `conditionId` is `null` exactly for `missing-parents`, `unknown-person` and `cause-unknown` and otherwise names a condition of that person; `note` is `null` for every kind except `unclear-term`; the list is sorted by degree, kind index, `personId` and `conditionId ?? ''`; and no (kind, person, condition) appears twice. With no me the list is empty.

**Validates: Requirements 1.1–1.4, 2.1–2.4, 3.1–3.5, 4.2**

### Property 2: Letters go to living blood relatives with their own findings (Q2)

*For any* family, every letter's recipient is living, not a placeholder and not me, and is a blood relative of me whose degree equals the letter's `degree`; its `questions` and `reassurance` equal the ask-doctor and R0 findings of `evaluateRules({ ...family, meId: recipientId })`, in that order; `questions` is never empty; every eligible person with at least one ask-doctor finding gets exactly one letter; and the letters are sorted by degree rank, then `comparePeople`.

**Validates: Requirements 5.1–5.6**

### Property 3: The timeline holds the ask-doctor findings, due first (Q3)

*For any* family and any current year, the timeline's rule ids are exactly the rule ids of the ask-doctor findings of `evaluateRules(family)`; all due entries come before all entries that are not due, the due ones in `evaluateRules` order and the others by `fromAge` ascending; only an R1 entry can have a `fromAge`, a `fromYear` or an `everyYears`; an R1 `fromAge` is between 0 and 40 and `everyYears` is `null` or 5; `fromYear` is `me.birthYear + fromAge` when both are known and `null` otherwise; and `due` follows Requirement 7.

**Validates: Requirements 6.1–6.7, 7.1–7.3**

### Property 4: Person groups are distinct and in order (Q4)

*For any* person, `personGroups` returns distinct groups in `CONDITION_GROUPS` order, and they are exactly the set of `conditionGroup` of the person's conditions; `conditionGroup` of any category and heritability is one of `CONDITION_GROUPS`.

**Validates: Requirements 8.1–8.7**

### Property 5: Pure and deterministic (Q5)

*For any* family, person and current year, calling `elderQuestions`, `familyLetters`, `doctorTimeline` and `personGroups` on a deeply frozen input does not throw, leaves the input equal to a copy taken before, and returns equal results when called a second time.

**Validates: Requirements 9.2, 9.3**

### Property 6: Same results as a literal reading of I1–I4 (Q6)

*For any* family and current year, `elderQuestions`, `familyLetters`, `doctorTimeline`, `conditionGroup` and `personGroups` return exactly what an independent, deliberately plain reading of I1–I4 in the test file returns (written step by step from the contract's text, with its own comparators).

**Validates: Requirements 1–8**

## Testing Strategy

- **Framework:** Vitest and fast-check (existing dev dependencies; nothing new). Core tests run in Node.
- **Unit tests (`src/core/insights/insights.test.ts`), one `describe` per rule:** I1 (no me, a `meId` naming nobody, missing parents of me and of a parent, placeholder parents counted and skipped, unknown person, cause unknown only when not living, no questions for me, degree 3 included and `'distant'` left out, each condition kind and their combinations, the glossary note for exact, fuzzy and unknown terms and an entry without notes, every sort key); I2 (eligibility: living, placeholder, me, `'distant'` included, `'unrelated'` left out; findings from the recipient; skipped without questions; sort by degree then `comparePeople`); I3 (no me; at-40; early by two people; early by age; youngest from diagnosis or death; no youngest; `youngest − 10` below 0 and above 40; unknown birth year; due at the exact age; other rules; order); I4 (every category, unknown and missing categories, `not_a_family_risk` against an earlier match, `personGroups` order and de-duplication). Plus the example family's exact results and `MODULE_NAME`.
- **Property tests (`src/core/insights/insights.property.test.ts`):** Properties 1–6, each tagged with the requirements it validates; 300 runs each. A seeded check confirms the generators reach every question kind, letters at degree 2 or more, an R1 entry that is not due and one that is, and every group.
- **Copy (`src/ui/family-insights-copy.test.ts`):** the U6 shape and every string word for word (including `’`, `“`, `”` and the ASCII `'`), the function tables (`missingParents`, `unclearTerm`, `salutation`, `title`, `when`, `label`), and no banned phrase in any string of `familyInsightsCopy`, calling each function with typical and odd arguments.
- **Screen helpers:** `src/ui/elder-question-text.test.ts` (the three example cards, `isMe`, `isCancer`), `src/ui/letter-text.test.ts` (Arthur's letter: labels from Arthur, citations with full URLs, R0 under "Not a family risk", the fictional mark, the closing), `src/ui/tree-geometry.test.ts` (a taller card height moves rows down and keeps connectors on the card edges).
- **Browser check (`npm run preview`, Chrome over the DevTools protocol from a script outside the repo):** the contract's acceptance path 4.1–4.8, print media emulation, the clipboard, the network log and a 375 px viewport. Results under "Verification".

## Contract issues found (rules kept exactly as written)

Each item says what the wording leaves open and what the code does. Nothing here adds a rule; the choices only matter for inputs where two readings would differ.

- **C1 No me.** `meId === null` and a `meId` that names nobody both give `[]` from `elderQuestions`, `familyLetters` and `doctorTimeline`, as the contract says. `conditionGroup` and `personGroups` do not depend on me.
- **C2 I1 "every other person".** Read with its parenthetical "(never me)": every person except me. So me's own conditions never give a question, and the parents of me are checked in step 2 like everyone else, whether or not they got a `missing-parents` question.
- **C3 I1 the degree of `missing-parents`.** It is 1 for me and 2 for a parent, as written, although a parent's own degree from me is 1: the number is the degree of the people who are missing. Q1 checks it the way K3 states it ("me or a parent of me").
- **C4 I1 placeholder parents.** `parentsOf(...).length` counts placeholders, so a person whose parents are "Unknown father" and "Unknown mother" has 2 parents and no `missing-parents` question. A placeholder parent of me gets no `missing-parents` question (it is skipped), but it gets `unknown-person` in step 2 (degree 1). Me is checked even if me is a placeholder.
- **C5 I1 "Otherwise".** `unknown-person` and `cause-unknown` exclude each other. A placeholder still gets the questions of its conditions ("placeholders included").
- **C6 I1 `cause-unknown`.** Only `living === false` counts: a person with `living: true` and a death year gets none.
- **C7 I1 two questions from one condition.** `age-unknown` and `unconfirmed` both need `may_run_in_families`, so a "possible" illness with no age gives both (in kind order after sorting). `unclear-term` never comes with them. A `not_a_family_risk` condition gives no question.
- **C8 I1 "missing" ages.** An age is missing when it is absent (`undefined`). An age of 0 is a known age.
- **C9 I1 the glossary note.** `lookupTerm` is called on the whole original text (not `findTermsInText`), so a longer phrase only finds an entry when it is itself a key or within the glossary's fuzzy limits. `fuzzy` matches count. "Non-empty" is `notes.length > 0`; the validated glossary has no blank notes.
- **C10 I1 duplicate condition ids.** The graph accepts two conditions of one person with the same id; the app never makes them (every new condition id is a `crypto.randomUUID()`). The literal rule then gives one question per condition, so Q1's "no (kind, person, condition) twice" holds for families whose condition ids are unique within each person, which the property generators build. The sort is stable, so such twins keep P's own order.
- **C11 I1 `null` counted as `''`.** Condition ids are non-empty strings (graph validator), so a `null` never ties with a real id.
- **C12 I2 whose findings.** `evaluateRules({ ...family, meId: P.id })` works from the recipient's place, so the `degree` inside each finding's `relatives` is the degree from the recipient, and the relatives can include people who are not blood relatives of me (for example a recipient's other parent's family). The letters' kinship labels are also from the recipient.
- **C13 I2 a recipient with only reassurance.** Skipped: the rule says to skip P when `questions` is empty, whatever `reassurance` holds.
- **C14 I2 placeholders.** `placeholder !== true` is checked as written, so a placeholder with `living: true` gets no letter.
- **C15 I3 "the conditions named by the finding's relatives".** Each relative names a person and a condition id; every condition of that person with that id is taken (exactly one in the app, C10). Whether R1 is early is recomputed from the relatives as written, with the same test the R1 rule uses, so the timeline and the R1 question text agree.
- **C16 I3 "at least 2 different people".** Distinct `personId`s among the R1 relatives (who are all first-degree relatives, because R1 only counts them).
- **C17 I3 the youngest age.** Per condition `ageAtDiagnosis ?? ageAtDeath`, as written: the age at diagnosis wins when both are recorded.
- **C18 I3 fractions.** Ages may be fractions, so `fromAge` and `fromYear` can be too (49.5 → 39.5 and, for a me born in 1990, 2029.5). Kept as written; `timeline.when` prints the numbers as they are.
- **C19 I3 clamping.** A youngest age under 10 gives `fromAge: 0`, which is due for any me with a known birth year; 50 or more gives 40.
- **C20 I3 unknown birth year.** The R1 entry then has `fromYear: null` and `due: false`; entries without an age are due whatever the birth year. A me born after `currentYear` has a negative age, so R1 is not due.
- **C21 I3 `currentYear`.** Used as given, without rounding or checks. The UI passes `new Date().getFullYear()`.
- **C22 I3 order of the entries that are not due.** Only R1 can have an age, so at most one entry is not due; the general rule (by `fromAge`, ties in `evaluateRules` order) is implemented anyway.
- **C23 I4 first match wins.** A heart, cancer or diabetes category marked `not_a_family_risk` stays in its group; an unknown or missing category marked `not_a_family_risk` is `'not-inherited'`. Categories are matched exactly and case-sensitively, so `"Stroke"` is `'other'`.
- **C24 I4 placeholders.** `personGroups` counts a placeholder's conditions, so a placeholder card with an illness gets its chip.
- **C25 U1 the letters view.** It has no nav button, so while it is open no nav button is current (like the Family Record Page). "Back" returns to "Questions for your doctor" and keeps the group filter and highlight, because no nav view was picked.
- **C26 U2 who a card names.** A `missing-parents` card about me shows my name and "you". An `unknown-person` card shows the placeholder's recorded name (such as "Unknown father") and its kinship label; `unknownPerson()` takes no name.
- **C27 U2 `isCancer`.** Only `category === 'other-cancer'`, as written. The eight named cancer categories already say where the cancer started.
- **C28 U3 the closing.** "With love," and then me's name on its own line.
- **C29 U4 no due entry.** "At your next check-up" is left out instead of being shown with nothing under it.
- **C30 U5 the legend with no groups.** When nobody in the tree has a condition, the legend is left out (there is nothing to choose). Otherwise "Show everyone" is always shown with the toggles.
- **C31 U5 "someone in the tree" and "how many people".** Both count the tree people (the rows of `layoutTree`), not the "Not connected to you yet" list, which has no cards.
- **C32 U6 functions given odd arguments.** Strings and numbers are written as they are; any other value counts as empty. `salutation` treats a non-string as a blank name ("Dear relative,"). `title` and `label` return `''` for an unknown id. `when` adds the year and the interval only when they are `typeof 'number'`, as written.
- **C33 U3 "an alert".** An inline `role="alert"` message under the letter's buttons rather than `window.alert`, so it stays on screen while the user selects the letter's text.
- **C34 U7 where the core goes.** `QuestionsPage` (main chunk) needs `doctorTimeline`, so `src/core/insights` is in the main chunk; the two new views and the letter builder load on demand.

## Decisions

- **D1 Extra copy keys.** U6 allows more keys. Added: `elders.noMe`, `elders.goToFamily`; `letters.back`, `letters.none`, `letters.neverSent`, `letters.printAll`, `letters.print`, `letters.printLabel`, `letters.copy`, `letters.copyLabel`, `letters.copied`, `letters.copyFailed`, `letters.letterLabel`, `letters.closing`, `letters.questionsLabel`; `timeline.label`; `groups.showEveryone`, `groups.status`, `groups.legendLabel`. Accessible names start with the visible text (WCAG 2.5.3), for example "Print this letter: Arthur Ashdown".
- **D2 Relatives in a letter** read "Name, kinship label: original text" with `familyTreeCopy.record.relative` (Step 07 D7), labels from the recipient, for example "Edna Ashdown, aunt (father's side): Carcinoma of corpus uteri".
- **D3 Cards grow by measurement.** Chip labels wrap differently with each system font, so a fixed estimate would either clip or waste space. One measured height for the whole tree keeps the rows straight and the connectors exact.
- **D4 Answer lines from borders.** Browsers leave out backgrounds when printing unless told otherwise, but always print borders, so the three lines are a `::after` box's top and bottom borders and the card's own bottom border, 2 rem apart.
- **D5 Fading without opacity.** Opacity would bring the soft ink text under 4.5:1. Faded cards instead lose their card colour and shadow and use the soft ink colour (about 7:1 on parchment), and only the decorative colour marks of their chips are made lighter, so they recede but stay readable.
- **D6 The group filter lives in `App`.** So that a nav pick clears it (U1), and a trip to the Family Record Page keeps it.
- **D7 Printing one letter.** The target is set with `flushSync` before `window.print()` and cleared on `afterprint`, so it is right in browsers whose `print()` returns at once, and print emulation after the click shows only that letter.
- **D8 One builder for a letter.** `letter-text.ts` makes the parts that the screen shows and the plain text that "Copy" writes, so they cannot drift apart.
- **D9 Timeline links move focus.** Each question heading has `tabIndex={-1}` and a scroll margin, so following a link lands keyboard and screen-reader users on the question.
- **D10 No not-advice line on "Ask your elders".** The page lists gaps in the record, not results, and its sheet must print only the heading, the intro and the questions. The questions and letters keep the not-advice sentence.

## Verification (2026-11-23)

- `npm run typecheck`, `npm run build` and `npm run validate:glossary` (135 entries) pass. `npm test -- --run`: 55 files, 862 tests (804 before this step): 34 unit and 8 property tests in `src/core/insights`, 8 copy tests, and 8 new tests of the screen helpers and the geometry.
- `npm run build` prints no 500 kB warning. Chunks: `index` 369.6 kB (114.5 kB gzipped) and `record` 132.0 kB (33.9 kB gzipped), both loaded at start (`index.html` preloads `record`); on demand: `ElderQuestionsView` 2.6 kB, `LettersView` 6.6 kB, `FamilyTreeView` 11.9 kB, `FamilyRecordPage` 5.3 kB, `ReaderView` 30.0 kB. So the start-up JavaScript is 501.6 kB in two files, against 487.5 kB in one file before: about 14 kB more, for the insights core, the new copy and "When to ask". `vite.config.ts` is unchanged.
- `src/core/insights/` imports only `../graph`, `../rules`, `../glossary` and `../tree`; the words `Date`, `window`, `document`, `crypto` and `React` appear only in the comment that says they are not used. `git status` lists only K6 paths (plus the contract and `.gitignore` that were staged before the step, and `.claude/launch.json`, which was there before and was not opened); `package*.json` are unchanged. No commit.
- Browser, `npm run preview` in headless Chrome with a fresh profile, driven over the DevTools protocol by scripts outside the repo (70 checks, all passed):
  1. "Show a fictional example family" stored 10 people. The nav has five buttons in order, with the current one `aria-current="page"`.
  2. "Ask your elders": exactly three cards: Margaret Ashdown · mother ("Who were the parents of Margaret Ashdown? …"), Ruth Ashdown · grandmother (father's side) with "Note from our glossary: Old records also used apoplexy for other sudden deaths, so it was not always a stroke.", and Josiah Ashdown · great-grandfather (father's side) with the dropsy note. "Print these questions" called `window.print()` once. With print media emulated, the header, nav, banner and button are hidden; the first texts are the heading and the intro; each question has `break-inside: avoid`, no frame, and three solid answer lines 32 px apart (`::after` top and bottom border, own bottom border); ink `rgb(28, 20, 12)` on white; the PDF is 1 page.
  3. "Questions for your doctor": "When to ask" comes before the questions, with "At your next check-up" → the R2, R5 and R6 titles, then "From age 39 (2029), then every 5 years" → "Ask about a colonoscopy (a camera check of the large bowel)". The link set the hash to `#finding-R1` and moved focus to that question's heading.
  4. "Write to your relatives": two letters, "Letter to Arthur Ashdown" and "Letter to Lily Ashdown", each with the FICTIONAL EXAMPLE mark. Arthur's says "Walter Ashdown, father", "Thomas Ashdown, brother", "Edna Ashdown, aunt (father's side)", "Arthur Ashdown, you", the full citation URLs, the reassurance, "Not a family risk" with "Hannah Ashdown, grandmother (father's side): Consumption", the not-advice sentence and "With love, Alex Ashdown"; Lily's has "Margaret Ashdown, mother: Sugar diabetes". No nav button is current. "Copy the letter text" (real click, clipboard permission granted) showed "The letter to Arthur Ashdown was copied…" and the clipboard held exactly Arthur's letter (Windows stores the line ends as CRLF). A refusing clipboard showed the "copy it by hand" alert. "Print this letter" called `window.print()`; with print media only Arthur's letter (with the fictional mark) was shown, no button or heading; PDF 2 pages. "Print all letters": both letters, the second with `break-before: page`; PDF 4 pages.
  5. "Family tree": chips exactly as the contract's table (none for Alex and Lily); the legend's five toggles in `CONDITION_GROUPS` order with `aria-pressed="false"`, then "Show everyone". "Cancer and growths" put the band on Walter, Edna and Arthur and said "Cancer and growths: 3 people in the tree"; the other seven are on the parchment background with names at 7.1:1 or more; chip text is 14.8:1. "Show everyone" cleared it. From R2's "Show these relatives in the tree", choosing "Heart and blood vessels" kept "Behind this question" on Walter, Edna and Arthur and banded Ruth and Thomas; picking "Family tree" in the nav cleared both.
  6. "Clear the example" → "Delete everything" → start form; starting as "Sam Fictional" gave one card on "Ask your elders": "Sam Fictional · you", "Who were your parents? …". With no questions for the doctor there is no "When to ask", and the letters view says "No letters to write yet."
  7. After a reload both the example family and, later, the own record and its question were still there.
  8. At 375 px, "My family", "Family tree", "Questions for your doctor", "Ask your elders" and the letters have no horizontal page scroll (`scrollWidth` 375) and no visible button, link or input under 44 px (the tree scrolls inside its region). Keyboard: Enter on a legend toggle chose "Diabetes" ("Diabetes: 1 person in the tree") and Tab moved to the next toggle. All 28 requests went to `localhost:4173` (or `blob:`); no exceptions or console errors.
- Cards that grow: an imported fictional record whose mother has five illness groups, a two-line name and the highlight made every card 344 px tall (196 px in the example family, where the chips already fit), nothing clipped; the line between the parents is at half the card height and the drop ends on my card's top edge.
