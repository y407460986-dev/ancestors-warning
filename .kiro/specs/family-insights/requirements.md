# Requirements Document

## Introduction

Step 08 asks what else the causes of death can tell a family, and adds four features on top of the family record:

- **Ask your elders:** the most important gaps in the family record (a missing branch, a placeholder person, an unknown cause of death, an unknown age, an unclear old term, an illness that is only "possible") become a printable sheet of questions for older relatives, with ruled lines for the answers. Unclear old terms carry the glossary's note.
- **Letters to relatives:** for each living blood relative, the rules are run again from **their own** place in the family, and a printable, copyable letter is written for each of them.
- **When to ask:** the "Questions for your doctor" are put on a timeline by age; the colonoscopy entry says from which age and year to start, then every 5 years.
- **Tree colours by illness:** five groups (heart and blood vessels, cancer, diabetes, infection or injury, other), each with a colour and a text label, and a filter to show one group.

The logic is pure TypeScript in a new module `src/core/insights/`, built only on `src/core/graph`, `src/core/rules`, `src/core/glossary` and `src/core/tree` through their `index.ts`. Screens live in `src/ui/`, and all new user-facing text in `src/content/family-insights.ts`. The existing cores, the storage, the saved record format and the fictional example family do not change.

Sources of truth:
- Exact API, rules I1–I4, the example family's results, screens U1–U8, copy U6: #[[file:kickoff/acceptance/08-family-insights.md]]
- Language and safety: #[[file:.kiro/steering/medical-safety.md]]
- Privacy: #[[file:.kiro/steering/privacy.md]]
- Visual style: #[[file:.kiro/steering/visual-style.md]]

## Glossary

- **THE SYSTEM**: the family-insights feature: the core module `src/core/insights/` (used through its `index.ts`), the copy `src/content/family-insights.ts`, and the screens in `src/ui/`.
- **Me**: `family.people[family.meId]`. **No me**: `meId` is `null` or names nobody.
- **Degree**: `relationshipDegree(family, meId, id)` from `src/core/graph` (`'self'`, 1, 2, 3, `'distant'` or `'unrelated'`).
- **Placeholder**: a person with `placeholder === true` (such as "Unknown father").
- **Plain string order**: comparing with `<` and `>` (UTF-16 code units), never `localeCompare`.
- **Kind index**: the position of a question kind in `ELDER_QUESTION_KINDS`.
- **Ask-doctor finding**: a `Finding` of `evaluateRules` with `kind === 'ask-doctor'`; an **R0 finding** (reassurance) has `kind === 'reassurance'`.
- **Recipient**: the person a letter is written to.
- **Group**: one of `CONDITION_GROUPS`: `'heart'`, `'cancer'`, `'diabetes'`, `'not-inherited'`, `'other'`.
- **Tree people**: the people in the rows of `layoutTree(family)`.
- **Example family**: the record returned by `createFictionalFamily()` (Step 07).
- **Copy**: `familyInsightsCopy`, the plain object in `src/content/family-insights.ts` whose values are strings, string-returning functions, or nested objects of those.
- **Banned phrase**: one of the rules module's `BANNED_PHRASES`.

## Requirements

### Requirement 1: Missing parents (I1.1)

**User Story:** As a user, I want to know when a whole branch of my family is missing, so that I can ask my elders who those people were.

#### Acceptance Criteria

1. IF there is no me, THEN THE SYSTEM SHALL return `[]` from `elderQuestions`.
2. WHEN me has fewer than 2 parents (`parentsOf(family, meId).length < 2`), THE SYSTEM SHALL add one `missing-parents` question with `personId = meId`, `conditionId: null`, `note: null` and `degree: 1`.
3. WHEN a parent of me (`parentsOf(family, meId)`) is not a placeholder and has fewer than 2 parents, THE SYSTEM SHALL add one `missing-parents` question with `personId` = that parent, `conditionId: null`, `note: null` and `degree: 2`.
4. THE SYSTEM SHALL count placeholder parents as parents, and SHALL never add a `missing-parents` question for a placeholder parent of me.

### Requirement 2: Questions about people (I1.2)

**User Story:** As a user, I want questions about relatives who are only placeholders or whose cause of death is unknown, so that my record can count them.

#### Acceptance Criteria

1. THE SYSTEM SHALL look at every person P other than me whose degree is 1, 2 or 3, and at nobody whose degree is `'self'`, `'distant'` or `'unrelated'`.
2. WHEN P is a placeholder, THE SYSTEM SHALL add one `unknown-person` question for P.
3. WHEN P is not a placeholder, `P.living === false` and P has no conditions, THE SYSTEM SHALL add one `cause-unknown` question for P.
4. THE SYSTEM SHALL give each question of step 2 P's degree, and `conditionId: null` and `note: null` for `unknown-person` and `cause-unknown`.

### Requirement 3: Questions about conditions (I1.2)

**User Story:** As a user, I want questions about illnesses whose age, meaning or record is missing, so that my questions for the doctor become more certain.

#### Acceptance Criteria

1. FOR each condition C of P (placeholders included), in P's own order, THE SYSTEM SHALL check the three condition kinds below, and SHALL set `conditionId = C.id` and P's degree on each question they add.
2. WHEN `C.heritability === 'may_run_in_families'` and both `ageAtDiagnosis` and `ageAtDeath` are missing, THE SYSTEM SHALL add an `age-unknown` question with `note: null`.
3. WHEN `C.heritability` is `'unclear'` or missing, THE SYSTEM SHALL add an `unclear-term` question.
4. WHEN `lookupTerm(C.originalText)` has status `exact` or `fuzzy` and its entry has non-empty `notes`, THE SYSTEM SHALL set the `unclear-term` question's `note` to those `notes`; otherwise its `note` SHALL be `null`.
5. WHEN `C.heritability === 'may_run_in_families'` and `C.certainty === 'possible'`, THE SYSTEM SHALL add an `unconfirmed` question with `note: null`.

### Requirement 4: Order of the elder questions (I1)

**User Story:** As a user, I want the closest and most important gaps first, so that I ask about them while I can.

#### Acceptance Criteria

1. THE SYSTEM SHALL export `ELDER_QUESTION_KINDS` as exactly `['missing-parents', 'unknown-person', 'cause-unknown', 'age-unknown', 'unclear-term', 'unconfirmed']`.
2. THE SYSTEM SHALL sort the questions by `degree` ascending, then by kind index, then by `personId` in plain string order, then by `conditionId` in plain string order, with `null` counted as `''`.

### Requirement 5: Letters to relatives (I2)

**User Story:** As a user, I want a letter for each living blood relative with the questions that apply to them, so that I can share what I found.

#### Acceptance Criteria

1. IF there is no me, THEN THE SYSTEM SHALL return `[]` from `familyLetters`.
2. THE SYSTEM SHALL consider exactly the people P who are not me, have `living === true`, have `placeholder !== true`, and have degree 1, 2, 3 or `'distant'`.
3. FOR each such P, THE SYSTEM SHALL compute `evaluateRules({ ...family, meId: P.id })` and set `questions` to its ask-doctor findings and `reassurance` to its R0 findings, both in `evaluateRules` order.
4. WHEN `questions` is empty, THE SYSTEM SHALL write no letter for P.
5. THE SYSTEM SHALL set each letter's `recipientId` to P's id and its `degree` to P's degree.
6. THE SYSTEM SHALL sort the letters by degree (1, 2, 3, then `'distant'`), then by `comparePeople` from `src/core/tree` on the recipients.

### Requirement 6: Timeline entries (I3)

**User Story:** As a user, I want to know from which age and year to ask about a colonoscopy, so that I do not ask too late.

#### Acceptance Criteria

1. IF there is no me, THEN THE SYSTEM SHALL return `[]` from `doctorTimeline`.
2. THE SYSTEM SHALL return exactly one entry per ask-doctor finding of `evaluateRules(family)`, with that finding's `ruleId`.
3. FOR the R1 entry, THE SYSTEM SHALL take the conditions named by the finding's `relatives` (person id and condition id), and SHALL call it early WHEN those relatives are at least 2 different people or any of those conditions has `effectiveAgeBelow(condition, 60)`.
4. WHEN the R1 entry is not early, THE SYSTEM SHALL set `fromAge: 40` and `everyYears: null`.
5. WHEN the R1 entry is early, THE SYSTEM SHALL set `everyYears: 5`, let `youngest` be the smallest `ageAtDiagnosis ?? ageAtDeath` among those conditions (ignoring conditions with neither), and set `fromAge` to 40 when there is no `youngest`, otherwise to `max(0, min(40, youngest − 10))`.
6. FOR every entry of another rule, THE SYSTEM SHALL set `fromAge`, `fromYear` and `everyYears` to `null`.
7. THE SYSTEM SHALL set `fromYear = me.birthYear + fromAge` WHEN both are known, otherwise `null`.

### Requirement 7: When an entry is due, and the order (I3)

**User Story:** As a user, I want the questions I can ask now listed first, so that I bring them to my next check-up.

#### Acceptance Criteria

1. WHEN `fromAge` is `null`, THE SYSTEM SHALL set `due: true`.
2. WHEN `fromAge` is a number, THE SYSTEM SHALL set `due: true` only if `me.birthYear` is known and `currentYear − me.birthYear ≥ fromAge`, and `due: false` otherwise.
3. THE SYSTEM SHALL list all due entries first, in `evaluateRules` order, and then the other entries by `fromAge` ascending, ties in `evaluateRules` order.

### Requirement 8: Condition groups (I4)

**User Story:** As a user, I want each illness put in a simple group, so that I can see at a glance which kinds of illness are in my family.

#### Acceptance Criteria

1. THE SYSTEM SHALL export `CONDITION_GROUPS` as exactly `['heart', 'cancer', 'diabetes', 'not-inherited', 'other']`.
2. WHEN the category is `coronary-heart-disease`, `sudden-cardiac-death`, `heart-failure` or `stroke`, THE SYSTEM SHALL return `'heart'` from `conditionGroup`.
3. WHEN rule 2 does not apply and the category is `colorectal-cancer`, `advanced-adenoma`, `endometrial-cancer`, `small-bowel-cancer`, `ureter-cancer`, `renal-pelvis-cancer`, `breast-cancer`, `ovarian-cancer` or `other-cancer`, THE SYSTEM SHALL return `'cancer'`.
4. WHEN no earlier rule applies and the category is `diabetes`, THE SYSTEM SHALL return `'diabetes'`.
5. WHEN no earlier rule applies and the category is `infection` or `injury`, or `heritability === 'not_a_family_risk'`, THE SYSTEM SHALL return `'not-inherited'`.
6. OTHERWISE (including `kidney-disease`, `other`, unknown or missing categories) THE SYSTEM SHALL return `'other'`.
7. THE SYSTEM SHALL return from `personGroups(p)` the distinct groups of p's conditions in `CONDITION_GROUPS` order, and `[]` for a person without conditions.

### Requirement 9: Purity of the insights core

**User Story:** As a developer, I want the insights to be pure and deterministic, so that they can be tested in Node and give the same answers on every device.

#### Acceptance Criteria

1. THE SYSTEM SHALL keep `src/core/insights/` free of React, DOM, `window`, `document`, `Date`, storage and `crypto`, importing only from `src/core/graph`, `src/core/rules`, `src/core/glossary` and `src/core/tree` through their `index.ts`.
2. THE SYSTEM SHALL never mutate the inputs of `elderQuestions`, `familyLetters`, `doctorTimeline`, `conditionGroup` and `personGroups`.
3. WHEN a function is called twice with the same input, THE SYSTEM SHALL return equal results.
4. THE SYSTEM SHALL export `MODULE_NAME = 'core/insights'` from `src/core/insights/index.ts`.
5. THE SYSTEM SHALL leave the graph, rules, glossary, tree and record cores, the storage, the saved record format and the example family unchanged.

### Requirement 10: Navigation (U1)

**User Story:** As a user, I want "Ask your elders" next to the other sections, so that I can find it.

#### Acceptance Criteria

1. THE SYSTEM SHALL show five nav buttons in this order: "My family", "Family tree", "Read a certificate", "Questions for your doctor", "Ask your elders".
2. THE SYSTEM SHALL give the button of the current nav view `aria-current="page"`, and no button while the letters view or the Family Record Page is open.
3. WHEN the user picks a nav view, THE SYSTEM SHALL clear the message, the tree highlight and the tree's group filter.

### Requirement 11: The "Ask your elders" screen (U2)

**User Story:** As a user, I want the questions for my elders as clear cards, so that I know whom to ask what and why.

#### Acceptance Criteria

1. IF there is no me, THEN THE SYSTEM SHALL ask the user to start on "My family" and show a button that goes there.
2. WHEN there is a me, THE SYSTEM SHALL show the heading `elders.heading` and the sentence `elders.intro` at the top.
3. THE SYSTEM SHALL show each question of `elderQuestions(family)`, in order, as a card with the person's name and kinship label, the text of `elders.ask` for its kind, and the `elders.why` line for its kind.
4. WHEN an `unclear-term` question has a note, THE SYSTEM SHALL show `elders.notePrefix` and the note on its card.
5. THE SYSTEM SHALL build the question text with `isMe` = the person is me, `isCancer` = the condition's category is `other-cancer`, and `original` = the condition's original text.
6. WHEN there are no questions, THE SYSTEM SHALL show `elders.none`.

### Requirement 12: Printing the elder questions (U2)

**User Story:** As a user, I want to print the questions with room for the answers, so that I can take them on a visit.

#### Acceptance Criteria

1. THE SYSTEM SHALL show a "Print these questions" button that calls `window.print()`.
2. WHILE printing, THE SYSTEM SHALL show only the heading, the intro and the questions, in dark ink on white.
3. WHILE printing, THE SYSTEM SHALL follow each question with at least three ruled blank lines for the answer, drawn with CSS only.
4. WHILE printing, THE SYSTEM SHALL not split a question (with its answer lines) across pages.

### Requirement 13: The letters screen (U3)

**User Story:** As a user, I want each letter to read like a real letter, so that my relatives understand why it matters to them.

#### Acceptance Criteria

1. WHEN there is a me, THE SYSTEM SHALL show a "Write to your relatives" button on "Questions for your doctor" that opens the letters view, which has no nav button.
2. THE SYSTEM SHALL show a "Back" button, the heading `letters.heading` and the sentence `letters.privacy` on the letters view, and SHALL say so when there are no letters.
3. THE SYSTEM SHALL show one letter per item of `familyLetters(family)`, in order, styled as a letter on paper.
4. THE SYSTEM SHALL write in each letter `letters.salutation(name)` and `letters.opening`; each of the recipient's questions with "Because of", each relative's name, kinship label from the recipient (`kinshipOf(family, recipientId, relativeId)`) and original text, and the citation (title, organization, year and the full URL as text); the reassurance line `familyRecordCopy.reassurance`; the recipient's R0 findings under "Not a family risk"; the not-advice sentence; and a closing with me's name.
5. WHILE the example family is shown, THE SYSTEM SHALL show the FICTIONAL EXAMPLE mark and the fictional banner sentence on each letter, also in print.
6. THE SYSTEM SHALL never send a letter anywhere.

### Requirement 14: Printing and copying letters (U3)

**User Story:** As a user, I want to print or copy one letter, so that I can post it or paste it into my own message.

#### Acceptance Criteria

1. WHEN the user chooses "Print this letter", THE SYSTEM SHALL print only that letter.
2. WHEN the user chooses "Print all letters", THE SYSTEM SHALL print every letter, each on its own page.
3. WHEN the user chooses "Copy the letter text", THE SYSTEM SHALL call `navigator.clipboard.writeText` with that letter's plain text.
4. WHEN copying succeeds, THE SYSTEM SHALL show a short status line.
5. IF copying fails, THEN THE SYSTEM SHALL show an alert asking the user to select and copy the text by hand.

### Requirement 15: When to ask (U4)

**User Story:** As a user, I want to see which questions to bring now and which later, so that I can plan my check-ups.

#### Acceptance Criteria

1. WHEN there is at least one ask-doctor finding, THE SYSTEM SHALL show a section headed `timeline.heading` before the list of questions on "Questions for your doctor", from `doctorTimeline(family, current calendar year)`.
2. THE SYSTEM SHALL list under `timeline.now` the `timeline.title(ruleId)` of every due entry.
3. THE SYSTEM SHALL then show each entry that is not due as `timeline.when(fromAge, fromYear, everyYears)` with its title.
4. THE SYSTEM SHALL make each title a link to its question card on the same page.

### Requirement 16: Tree colours (U5)

**User Story:** As a user, I want to colour the tree by kind of illness, so that I can see where an illness appears in my family.

#### Acceptance Criteria

1. THE SYSTEM SHALL show on every person button of the family tree one chip per group of `personGroups(person)`, each with a colour mark and `groups.label(group)`, so that colour is never the only signal.
2. THE SYSTEM SHALL let cards grow to fit their content while the connector lines still meet them.
3. THE SYSTEM SHALL show above the tree a legend headed `groups.heading` with one toggle button (`aria-pressed`) per group that someone in the tree has, in `CONDITION_GROUPS` order, and a "Show everyone" button.
4. WHEN the user chooses a group, THE SYSTEM SHALL make the people with it stand out, fade the others visibly while keeping them readable, and show a status line with how many people have it.
5. THE SYSTEM SHALL define the five colours as CSS variables in `src/index.css`, fitting the visual-style steering, with chip text at a contrast of at least 4.5:1.
6. THE SYSTEM SHALL keep the Step 07 question highlight working together with the group filter.

### Requirement 17: Copy (U6)

**User Story:** As a reviewer, I want all new text in one file, so that it can be checked for medical safety.

#### Acceptance Criteria

1. THE SYSTEM SHALL export `familyInsightsCopy` from `src/content/family-insights.ts` as a plain object of strings, string-returning functions and nested objects of those, with the shape and the exact strings of U6, including `’`, `“` and `”` in the question texts and the ASCII `'` in "family's".
2. THE SYSTEM SHALL make every function of the copy return a string for any arguments.
3. THE SYSTEM SHALL keep every string of the copy, including function results, free of banned phrases.
4. THE SYSTEM SHALL leave `src/content/family-record.ts` and `src/content/family-tree.ts` unchanged.

### Requirement 18: Bundle and standards (U7, U8)

**User Story:** As a user, I want the app to stay fast, private and accessible, so that it works for everyone in my family.

#### Acceptance Criteria

1. THE SYSTEM SHALL load the "Ask your elders" view and the letters view on demand with `React.lazy`, each with a short loading line.
2. WHEN `npm run build` runs, THE SYSTEM SHALL print no "chunks are larger than 500 kB" warning, with `vite.config.ts` unchanged.
3. THE SYSTEM SHALL make no new network requests.
4. THE SYSTEM SHALL work at 375 px wide, with touch targets of at least 44 px, and be usable with the keyboard.
5. THE SYSTEM SHALL follow the visual-style, medical-safety and privacy steering.
6. THE SYSTEM SHALL load Step 07 records unchanged, with no storage or schema change.

### Requirement 19: Steering and housekeeping (K5–K7)

**User Story:** As a developer, I want the steering to match the code and the step to stay inside its paths, so that later steps start from the truth.

#### Acceptance Criteria

1. THE SYSTEM SHALL add no new dependencies.
2. THE SYSTEM SHALL add `insights/` to the `src/core/` tree in `.kiro/steering/structure.md`, and SHALL change the OCR backend line of `.kiro/steering/tech.md` to say that the reader always uses WASM.
3. THE SYSTEM SHALL change only the paths K6 allows, and SHALL not commit.
4. WHEN the step is finished, `npm run typecheck`, `npm test -- --run`, `npm run build` and `npm run validate:glossary` SHALL pass, and the last action SHALL create an empty `STEP08_DONE` in the repo root.
