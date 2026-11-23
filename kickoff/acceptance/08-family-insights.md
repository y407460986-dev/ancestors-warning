# Step 08 — family-insights: interface & acceptance criteria

> 中文说明：第 8 步"死因还能告诉我们什么"，一次加四个功能。
> - **问长辈**：找出家族记录里最要紧的空缺（缺了一整支、只有占位的人、不知道死因、不知道发病年龄、古病名说不清、只是"可能"），变成一张可以打印、带答题横线的"去问长辈"问题单。古病名附上词典里的说明。
> - **给亲戚的信**：找出还在世、有血缘的亲戚，用**他们自己**在家族里的位置重新跑一遍规则，为每人生成一封可打印、可复制的信。
> - **什么时候问**：把"给医生的问题"按年龄排成时间线；肠镜那条会算出从几岁、哪一年开始，之后每 5 年一次。
> - **按病类给家族树上色**：心脏血管、癌症、糖尿病、传染病或外伤、其他，五类各有颜色和文字标签，可以只看某一类。

## K — How Kiro must do it
| ID | Requirement |
|---|---|
| K1 | Kiro **spec workflow** → a new spec `.kiro/specs/family-insights/` with `requirements.md` (EARS), `design.md` (with **Correctness Properties** and a "Contract issues found" section), `tasks.md` (all checked). |
| K2 | The logic is pure TypeScript in a new module `src/core/insights/`. It imports only from `src/core/graph`, `src/core/rules`, `src/core/glossary` and `src/core/tree` (for `comparePeople`), through their `index.ts`: no React, DOM, `window`, `document`, `Date`, storage or `crypto`. Screens go in `src/ui/`. All new user-facing text goes in a new `src/content/family-insights.ts` (`familyInsightsCopy`). |
| K3 | fast-check property tests for `src/core/insights` (at least these): **Q1** every elder question is about a person whose degree from me equals its `degree` (for `missing-parents`: me or a parent of me), the list is sorted as I1 says, and no (kind, person, condition) appears twice. **Q2** every letter's recipient is living, not a placeholder, not me, a blood relative of me with that `degree`, and its `questions` and `reassurance` equal the recipient's own `evaluateRules` findings of that kind (and `questions` is never empty). **Q3** the timeline holds exactly the ask-doctor findings, due entries first, and only R1 can have an age. **Q4** `personGroups` is distinct and in `CONDITION_GROUPS` order. **Q5** no function mutates its input, and the same input gives the same output. |
| K4 | Unit tests: one `describe` per rule I1–I4; the example family's results (below); the copy tables (U6); and a test that no string in `familyInsightsCopy` (including function results) contains any of `BANNED_PHRASES`. `export const MODULE_NAME = 'core/insights'` in `src/core/insights/index.ts`. |
| K5 | **No new dependencies.** In `.kiro/steering/structure.md`, add `insights/` to the `src/core/` tree. In `.kiro/steering/tech.md`, fix the OCR backend line: it still says `"auto"` (WebGPU, else WASM), but since Step 05b the reader always uses **WASM**. |
| K6 | Only touch: `.kiro/specs/family-insights/`, `.kiro/steering/tech.md` and `.kiro/steering/structure.md` (only the lines K5 names), `src/core/insights/` (new), `src/ui/`, `src/content/family-insights.ts` (new), `src/App.tsx`, `src/index.css`. Do **not** modify any other steering or spec, `kickoff/`, `eval/`, `public/`, `scripts/`, `demo/`, any other folder of `src/core`, `src/demo`, `src/ocr`, `src/data`, `src/storage`, any other file in `src/content`, `package*.json`, `vite.config.ts`, `vercel.json`, `index.html`, `.gitignore`. Do not read or change `.claude/` or `.vercel/`. Do not commit. |
| K7 | `npm run typecheck`, `npm test -- --run`, `npm run build` and `npm run validate:glossary` pass, with no "chunks are larger than 500 kB" warning. Last action: create an empty `STEP08_DONE` in the repo root. |

## Exact public API

```ts
// src/core/insights/index.ts
import type { Condition, Family, Person, PersonId } from '../graph';
import type { Finding, RuleId } from '../rules';

export type ElderQuestionKind =
  | 'missing-parents' | 'unknown-person' | 'cause-unknown' | 'age-unknown' | 'unclear-term' | 'unconfirmed';
export const ELDER_QUESTION_KINDS: readonly ElderQuestionKind[]; // exactly in the order above
export interface ElderQuestion {
  kind: ElderQuestionKind;
  personId: PersonId;          // missing-parents: the person whose parents are missing
  conditionId: string | null;  // set for age-unknown, unclear-term, unconfirmed; otherwise null
  degree: 1 | 2 | 3;
  note: string | null;         // unclear-term only (I1); otherwise null
}
export function elderQuestions(family: Family): ElderQuestion[];

export interface FamilyLetter {
  recipientId: PersonId;
  degree: 1 | 2 | 3 | 'distant';
  questions: Finding[];    // the recipient's own ask-doctor findings
  reassurance: Finding[];  // the recipient's own R0 findings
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
export const CONDITION_GROUPS: readonly ConditionGroup[]; // exactly in the order above
export function conditionGroup(condition: Pick<Condition, 'category' | 'heritability'>): ConditionGroup;
export function personGroups(person: Person): ConditionGroup[];

export const MODULE_NAME = 'core/insights';
```

Every function is pure and never mutates its input. "Plain string order" means comparing with `<` and `>`. "Degree" is `relationshipDegree(family, meId, id)` from `src/core/graph`. "Me" is `family.people[family.meId]`. **When `meId` is null or names nobody, `elderQuestions`, `familyLetters` and `doctorTimeline` return `[]`.**

## Exact rules

**I1 `elderQuestions(family)`.** Collect these questions:
1. **missing-parents.** Look at me, and at each parent of me (`parentsOf(family, meId)`) that is not a placeholder. Each one with fewer than 2 parents (`parentsOf(...).length < 2`) gives one question with `personId` = that person, `conditionId: null`, `note: null`. Its `degree` is 1 for me and 2 for a parent.
2. For every other person P whose degree from me is 1, 2 or 3 (never me, never 'distant' or 'unrelated'):
   - **unknown-person** if `P.placeholder === true`.
   - Otherwise **cause-unknown** if `P.living === false` and P has no conditions.
   - Then, for each condition C of P (placeholders included), in P's own order:
     - **age-unknown** if `C.heritability === 'may_run_in_families'` and both `ageAtDiagnosis` and `ageAtDeath` are missing.
     - **unclear-term** if `C.heritability` is `'unclear'` or missing. Its `note` is the glossary entry's `notes` when `lookupTerm(C.originalText)` finds an entry (status `exact` or `fuzzy`) and that entry has non-empty `notes`; otherwise `null`.
     - **unconfirmed** if `C.heritability === 'may_run_in_families'` and `C.certainty === 'possible'`.
   - These questions carry P's degree and, for condition questions, `conditionId = C.id`.

   Sort by: `degree` ascending, then the kind's index in `ELDER_QUESTION_KINDS`, then `personId` in plain string order, then `conditionId` in plain string order (`null` counts as `''`).

**I2 `familyLetters(family)`.** For every person P with: P is not me, `P.living === true`, `P.placeholder !== true`, and degree from me 1, 2, 3 or `'distant'`:
- let `findings = evaluateRules({ ...family, meId: P.id })`;
- `questions` = its ask-doctor findings, `reassurance` = its reassurance findings, both in `evaluateRules` order;
- skip P when `questions` is empty.

Sort the letters by degree (1, 2, 3, then 'distant'), then by `comparePeople` (from `src/core/tree`) on the recipients.

**I3 `doctorTimeline(family, currentYear)`.** One entry per ask-doctor finding of `evaluateRules(family)`:
- For **R1**: take the conditions named by the finding's `relatives` (person and condition id).
  - **Early** if those relatives are at least 2 different people, or any of those conditions has `effectiveAgeBelow(condition, 60)`.
  - Not early → `fromAge: 40`, `everyYears: null`.
  - Early → `everyYears: 5`. Let `youngest` = the smallest `ageAtDiagnosis ?? ageAtDeath` among those conditions (ignore conditions with neither). `fromAge` = 40 when there is no `youngest`, otherwise `max(0, min(40, youngest − 10))`.
- For every other rule: `fromAge`, `fromYear` and `everyYears` are `null`.
- `fromYear` = `me.birthYear + fromAge` when both are known, else `null`.
- `due` = `true` when `fromAge` is `null`; otherwise `me.birthYear` is known and `currentYear − me.birthYear ≥ fromAge`. (Unknown birth year → `false`.)

Order: all due entries in `evaluateRules` order, then the others by `fromAge` ascending (ties in `evaluateRules` order).

**I4 groups.** `conditionGroup(c)`, first match wins:
1. category is `coronary-heart-disease`, `sudden-cardiac-death`, `heart-failure` or `stroke` → `'heart'`;
2. category is one of the nine cancers (`colorectal-cancer`, `advanced-adenoma`, `endometrial-cancer`, `small-bowel-cancer`, `ureter-cancer`, `renal-pelvis-cancer`, `breast-cancer`, `ovarian-cancer`, `other-cancer`) → `'cancer'`;
3. category is `diabetes` → `'diabetes'`;
4. category is `infection` or `injury`, **or** `heritability === 'not_a_family_risk'` → `'not-inherited'`;
5. otherwise (including `kidney-disease`, `other`, unknown or missing categories) → `'other'`.

`personGroups(p)` = the distinct `conditionGroup` of p's conditions, in `CONDITION_GROUPS` order (`[]` without conditions).

## The example family's results (exact)
- **`elderQuestions`** returns exactly three questions:
  1. `missing-parents` for Margaret, degree 2: her parents are not recorded.
  2. `unclear-term` for Ruth's "Apoplexy", degree 2, with note "Old records also used apoplexy for other sudden deaths, so it was not always a stroke."
  3. `unclear-term` for Josiah's "Dropsy", degree 3, with the glossary's dropsy note.
- **`familyLetters`** returns two letters, both degree 1:
  1. Arthur: questions R1, R2, R5; reassurance R0.
  2. Lily: questions R1, R2, R5, R6; reassurance R0.

  Margaret gets no letter: she has no blood relative with a condition.
- **`doctorTimeline(…, 2026)`**: R2, R5 and R6 due, then R1 with `fromAge: 39`, `fromYear: 2029`, `everyYears: 5`, `due: false`. In 2029, R1 is due and comes first.
- **`personGroups`**:

  | Person | Groups |
  |---|---|
  | Walter, Edna, Arthur | cancer |
  | Ruth, Thomas | heart |
  | Margaret | diabetes |
  | Hannah | not-inherited |
  | Josiah | other |
  | Alex, Lily | none |

## U — Screens (`src/ui/`, copy in `src/content/family-insights.ts`)
| ID | Requirement |
|---|---|
| U1 | **Navigation.** Five buttons, in this order: "My family", "Family tree", "Read a certificate", "Questions for your doctor", "Ask your elders". The current one has `aria-current="page"`. Picking a nav view still clears the message and the tree highlight, and now also the tree's group filter (U5). |
| U2 | **"Ask your elders"** (from `elderQuestions`).<ul><li>**Without a me:** like the tree view, it asks the user to start on "My family", with a button that goes there.</li><li>**Top of the page:** the heading and the intro sentence.</li><li>**Each question, in order, as a card:**<ul><li>the person's name and kinship label;</li><li>the question text from `elders.ask` for its kind;</li><li>the `why` line for its kind;</li><li>for `unclear-term` with a note: `notePrefix` and the note.</li></ul></li><li>**Question text arguments:**<ul><li>`isMe` = the person is me;</li><li>`isCancer` = the condition's category is `other-cancer`;</li><li>`original` = the condition's original text.</li></ul></li><li>**No questions:** the `none` sentence.</li><li>**Printing.** A "Print these questions" button (`window.print()`). In print:<ul><li>only the heading, the intro and the questions show;</li><li>each question is followed by at least three ruled blank lines for writing the answer, made with CSS only;</li><li>no question is split across pages;</li><li>dark ink on white.</li></ul></li></ul> |
| U3 | **Letters** (from `familyLetters`). A view that is not in the nav.<ul><li>**Opening it.** A "Write to your relatives" button on "Questions for your doctor" (when there is a me) opens it. It has a "Back" button, the heading, and the privacy sentence. When there are no letters it says so.</li><li>**One letter per recipient**, in order, styled as a letter on paper. Each letter contains:<ul><li>`salutation(name)` and the opening sentence;</li><li>each of the recipient's questions: the question, "Because of" with each relative's name, kinship label **from the recipient** (`kinshipOf(family, recipientId, relativeId)`) and original text, and the citation (title, organization, year, and the full URL as text);</li><li>the reassurance line (`familyRecordCopy.reassurance`);</li><li>the recipient's R0 findings under "Not a family risk";</li><li>the not-advice sentence;</li><li>a closing with me's name.</li></ul></li><li>**Example family.** Each letter shows the FICTIONAL EXAMPLE mark and the fictional banner sentence, which also print.</li><li>**Buttons for each letter:**<ul><li>"Print this letter": prints only that letter;</li><li>"Copy the letter text": `navigator.clipboard.writeText` with that letter's plain text. Success shows a short status line; failure shows an alert asking the user to select and copy the text by hand.</li></ul></li><li>**"Print all letters"** at the top: each letter on its own page.</li><li>**Privacy.** The app never sends a letter anywhere.</li></ul> |
| U4 | **"When to ask"** on "Questions for your doctor" (from `doctorTimeline(family, current calendar year)`). When there is at least one ask-doctor finding, a section headed `timeline.heading` comes before the list of questions. It shows:<ul><li>under `timeline.now`, the due entries' `timeline.title(ruleId)`;</li><li>then each entry that is not due, as `timeline.when(fromAge, fromYear, everyYears)` and its title.</li></ul>Each title links to its question card on the same page. |
| U5 | **Tree colours** (from `personGroups`).<ul><li>**Chips.** Every person button in the family tree shows one chip per group: a colour mark plus `groups.label(group)`, so colour is never the only signal. Cards may grow to fit; connectors still meet them.</li><li>**Legend.** Above the tree, a legend headed `groups.heading` has:<ul><li>one toggle button (`aria-pressed`) per group that someone in the tree has, in `CONDITION_GROUPS` order;</li><li>"Show everyone".</li></ul></li><li>**Choosing a group:**<ul><li>people with it stand out;</li><li>the others are visibly faded but stay readable;</li><li>a status line says how many people have it.</li></ul></li><li>**Colours.** Five colours as CSS variables in `src/index.css`, chosen to fit the visual-style steering. Chip text keeps at least 4.5:1 contrast.</li><li>The question highlight (Step 07 U3) keeps working.</li></ul> |
| U6 | **Copy.** `familyInsightsCopy` is a plain object of strings, string-returning functions, and nested objects of those. It **must** have this shape and these exact strings. You may add more keys. Quotes and apostrophes are exactly as shown: `’` and `“ ”` in the question texts, ASCII `'` in "family's".<br><br>See the table and code block below. |
| U7 | **Bundle.** The two new views are loaded on demand (`React.lazy` with a short loading line). `npm run build` prints no 500 kB warning. `vite.config.ts` is unchanged. |
| U8 | **Same standards.**<ul><li>No new network requests.</li><li>Works at 375 px wide.</li><li>44 px touch targets.</li><li>Keyboard usable.</li><li>Visual-style, medical-safety and privacy steering.</li><li>No storage or schema change: Step 07 records load unchanged.</li></ul> |

### U6 copy (exact)

```ts
export const familyInsightsCopy = {
  nav: 'Ask your elders',
  elders: {
    heading: 'Questions to ask your older relatives',
    intro: 'Older relatives often remember what no record says. These questions point to the gaps that matter most in your family record. Ask them while you can.',
    ask: {
      missingParents(name, isMe),  // isMe === true → 'Who were your parents? Ask for their names, the years they were born and died, and what illnesses they had.'
                                   // otherwise     → `Who were the parents of ${name}? Ask for their names, the years they were born and died, and what illnesses they had.`
      unknownPerson(),             // 'Who was this person? Ask for a name, the years they were born and died, and what illnesses they had.'
      causeUnknown(name),          // `What did ${name} die of, and how old were they?`
      ageUnknown(name, original),  // `How old was ${name} when “${original}” was first found?`
      unclearTerm(name, original, isCancer),
                                   // isCancer === true → `Where in the body did ${name}’s “${original}” start, and did a doctor ever say more about it?`
                                   // otherwise         → `What was behind ${name}’s “${original}”, and did a doctor ever say more about it?`
      unconfirmed(name, original), // `Is there a record of ${name}’s “${original}”, such as a death certificate or a doctor’s letter? Who in the family knew about it?`
    },
    why: {
      'missing-parents': 'A whole branch of the family is missing here. Illnesses on that side count too.',
      'unknown-person': 'This person is only a placeholder in your family record.',
      'cause-unknown': 'Without a cause of death, this relative cannot count in your questions for the doctor.',
      'age-unknown': 'Some questions for your doctor depend on how young a relative was when an illness was found.',
      'unclear-term': 'This old term does not say exactly what the illness was.',
      unconfirmed: 'This illness is marked as only possible. A record would make your questions more certain.',
    },
    notePrefix: 'Note from our glossary:',
    none: 'No gaps found in what is recorded so far. Add more relatives and more questions will appear here.',
    print: 'Print these questions',
  },
  letters: {
    heading: 'Letters to your relatives',
    open: 'Write to your relatives',
    privacy: 'Before you send a letter, check that the people named in it are happy for you to share their health information.',
    opening: "I have been putting together our family's health history, and some of what I found may matter to you too. These are questions you could bring to your doctor. They are not medical advice.",
    salutation(name),  // `Dear ${first},` where first = the first word of the trimmed name; 'Dear relative,' when the name is blank
  },
  timeline: {
    heading: 'When to ask',
    now: 'At your next check-up',
    title(ruleId),     // R1 'Ask about a colonoscopy (a camera check of the large bowel)'
                       // R2 'Ask about genetic counseling for Lynch syndrome'
                       // R3 'Ask about genetic counseling for inherited breast and ovarian cancer (BRCA)'
                       // R4 'Ask about a cholesterol check'
                       // R5 'Ask about checks for inherited heart conditions'
                       // R6 'Ask about diabetes screening'
    when(fromAge, fromYear, everyYears),
                       // `From age ${fromAge}`, then ` (${fromYear})` when fromYear is a number,
                       // then `, then every ${everyYears} years` when everyYears is a number.
                       // (39, 2029, 5) → 'From age 39 (2029), then every 5 years'; (40, null, null) → 'From age 40'
  },
  groups: {
    heading: 'Colour by illness',
    label(group),      // heart 'Heart and blood vessels', cancer 'Cancer and growths', diabetes 'Diabetes',
                       // not-inherited 'Infection or injury (not a family risk)', other 'Other or not known'
  },
};
```

## Acceptance (Claude runs)
1. **Spec and paths.** The spec files are present and shaped as in K1. The diff touches only the K6 paths, plus the done marker.
2. **Commands.** `npm run typecheck`, `npm test -- --run`, `npm run build` and `npm run validate:glossary` pass, and the build shows no 500 kB warning.
3. **Hidden suite.** Claude's hidden suite passes. It contains:
   - exact tests for I1–I4 and the example family;
   - property tests;
   - a differential test against Claude's own reference on random families;
   - the copy;
   - the Step 05b/06/07 suites again.
4. **Browser** (`npm run preview`), from an empty browser:
   1. Show the example family.
   2. **"Ask your elders":**
      - shows the three questions above, with both glossary notes;
      - "Print these questions" with print media emulated: only the sheet, with answer lines.
   3. **"Questions for your doctor"** shows "When to ask":
      - R2, R5 and R6 at the next check-up;
      - "From age 39 (2029), then every 5 years" for the colonoscopy.
   4. **"Write to your relatives":**
      - a letter to Arthur (labels from Arthur: Walter "father", Thomas "brother", Edna "aunt (father's side)") and one to Lily;
      - "Copy the letter text" puts the letter's text on the clipboard;
      - printing one letter shows only that letter.
   5. **"Family tree":**
      - chips on every card;
      - "Cancer and growths" marks Walter, Edna and Arthur and says 3 people.
   6. **Own record.** Clear the example and start your own record: "Ask your elders" shows "Who were your parents?".
   7. **Reload.** Everything is still there.
   8. **Standards.** No new network requests; works at 375 px.
