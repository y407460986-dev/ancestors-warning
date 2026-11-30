# Requirements Document

## Introduction

Step 12 makes the whole app easy to use by one principle: **complexity belongs to the system, never to the person.** It first fixes what can lose or double a change and the white page (G), then the five open issues of Step 11 (P2–P6), and then moves decisions, undo, navigation and clean-up from the person to the system (D, B, N, H, S, C), with exactly the copy changes of W and the motion polish of M.

Health content does not change: rules, citations, medical wording, the glossary and the six word-for-word sentences stay as they are.

Sources of truth:
- The contract: #[[file:kickoff/acceptance/12-ease.md]]
- Open issues P2–P6: #[[file:kickoff/acceptance/11-haunting.result.md]]
- Steering: product, medical-safety, privacy, tech, structure, visual-style (`.kiro/steering/`)

## Glossary

- **THE SYSTEM**: the app after this step: `src/ui/**`, `src/App.tsx`, `src/main.tsx`, `src/index.css`, `src/motion.css`, the W keys in `src/content/`, and `cancel()` in `src/ocr/engine.ts`.
- **Flow module**: `src/ui/flow/index.ts`, the pure API of R (no React, no DOM, no clock).
- **Ledger**: the one `createLedger` object that `App` owns; it always holds the latest family record.
- **Change**: a function `(family) => Result<Family>` (or `(record) => Result<FamilyRecord>` for a certificate) that a form hands to the ledger.
- **Shown record**: the record React renders; it follows the ledger inside a view transition.
- **Word**: one of `mother`, `father`, `sister`, `brother`, `daughter`, `son` (`RELATION_WORDS`).
- **Placeholder**: a person with `placeholder: true` ("Unknown father", "Unknown mother").
- **Real parent**: a parent who is not a placeholder.
- **Me**: the person `family.meId` names, when that person exists.
- **Detail**: one of the 12 fields read from a certificate (never called an "answer" in new copy).
- **Still to check**: a detail that needs review and was not confirmed with `Looks right` and not corrected.
- **Panel**: content that a control with `aria-expanded` opens under itself (`Disclosure`).
- **Deeper page**: the Family Record Page (`record`) or the letters (`letters`).
- **Unsaved work**: an open form with typed input, a read certificate that was not added, or a save still in progress.

## Requirements

### Requirement 1: No lost changes (G1)

**User Story:** As a user with two forms open, I want both of my saves kept, so that a quick second save never wipes out the first.

#### Acceptance Criteria

1. THE SYSTEM SHALL keep the family record in one ledger created with `createLedger` and owned by `App`.
2. WHEN a form saves, THE SYSTEM SHALL hand the ledger a change, run it on the ledger's latest record, replace the record at once and queue the save in this browser at once.
3. WHEN the change succeeds, THE SYSTEM SHALL update only what is shown inside the view transition, from the ledger's latest record.
4. IF the change fails, THEN THE SYSTEM SHALL show the error in the form that sent it and leave the record, the save queue and the undo entry unchanged.
5. WHEN a certificate is saved, THE SYSTEM SHALL apply it to the ledger's latest record (`applyCertificate`), not to the record the review was opened with.
6. WHILE the stored record is loading or damaged, THE SYSTEM SHALL not save a change over it.

### Requirement 2: No double writing (G2)

**User Story:** As a user, I want a form that I saved or cancelled to be gone, so that reopening it never writes the same thing twice.

#### Acceptance Criteria

1. WHEN a panel with a form is opened, also during its closing animation, THE SYSTEM SHALL mount a new form (a new React key) inside the same `Disclosure` element, so the animation reverses and the old content does not come back.
2. WHILE a submit of a form is being handled, THE SYSTEM SHALL ignore further submits of that form; a form that saved successfully SHALL ignore every later submit.
3. WHEN a certificate was added, THE SYSTEM SHALL no longer offer `Add to my family` for that read.

### Requirement 3: No white page (G3)

**User Story:** As a user, I want a broken page to stay contained, so that the rest of the app and my data keep working.

#### Acceptance Criteria

1. THE SYSTEM SHALL wrap every view in an error boundary.
2. IF a view cannot load or throws while rendering, THEN THE SYSTEM SHALL show, in that view only, `familyRecordCopy.status.viewFailed` and a `Reload` button that reloads the page; the header, the nav, the data panel and the save status SHALL keep working.
3. IF the chunk of a view failed to load, THEN THE SYSTEM SHALL try to load it again on the next visit of that view.
4. THE SYSTEM SHALL keep the data panel in its own boundary, so a failing My family view never takes away saving a backup.

### Requirement 4: Clean-up (G4)

**User Story:** As a user, I want nothing left behind by panels and links, so that old content, timers and modified clicks behave.

#### Acceptance Criteria

1. WHEN a `Disclosure` has finished closing, THE SYSTEM SHALL forget its last content.
2. WHEN a component unmounts or repeats a scroll or a flash, THE SYSTEM SHALL cancel its pending scroll timer and the frames of `flashElement`.
3. WHEN a "When to ask" link is clicked with Ctrl, ⌘, Shift or the middle button, THE SYSTEM SHALL let the browser handle the click.

### Requirement 5: What Step 11 left (P2–P6)

**User Story:** As a user, I want print, the first paint, the first candle move, reassurance and the paper face to behave as promised in Step 11.

#### Acceptance Criteria

1. (P2) WHEN a page is printed, THE SYSTEM SHALL show no element that carries `print:hidden`.
2. (P2) THE SYSTEM SHALL put every rule of `src/index.css` and `src/motion.css` that sets `display` on a class which also carries `print:hidden` in the markup inside `@media screen`, or hide that class again in the `@media print` block; a test SHALL check this.
3. (P3) THE SYSTEM SHALL start the WebGL renderer only after the first paint: two frames after the stage starts, then when the browser is idle.
4. (P3) WHERE `KHR_parallel_shader_compile` is available, THE SYSTEM SHALL compile and link without waiting, read `COMPLETION_STATUS_KHR` once per frame and read `LINK_STATUS` only once it is complete; WHERE it is not, THE SYSTEM SHALL compile at that later time as before.
5. (P3) WHILE the program is not ready, THE SYSTEM SHALL draw no picture, leaving each picture dark at its final size.
6. (P4) WHILE the flame is hidden, THE SYSTEM SHALL keep it painted at opacity `0.01` (not `0`) and off screen until its first use.
7. (P5) `watchersOf(findings, highlighted)` SHALL skip every finding with `ruleId === 'R0'`; highlighted ids SHALL be used as they are.
8. (P6) THE SYSTEM SHALL set the review sheet's amount to `0.45 + 0.55 · faceAmount(12, stillToCheck(…).length)`.

### Requirement 6: The pure flow module (R, K2)

**User Story:** As a developer, I want every decision the system now makes for the person in one pure module, so that it can be tested exactly.

#### Acceptance Criteria

1. THE SYSTEM SHALL export from `src/ui/flow/index.ts` exactly the names and signatures of R, with no React, DOM or clock.
2. `RELATION_WORDS` SHALL be `mother, father, sister, brother, daughter, son` in that order; `relationOf` SHALL map mother/father to `parent`, sister/brother to `sibling`, daughter/son to `child`, with the sex of the word.
3. `canAddParent(family, childId, sex)` SHALL return false for an unknown child, true WHEN the child has fewer than two parents, and otherwise true only IF one parent is a placeholder whose sex equals `sex`, or the placeholder's or the new parent's sex is `unknown`.
4. `relationChoices(family, anchorId)` SHALL return every word in order without the parents that `canAddParent` refuses, and `[]` for an unknown anchor; every word it returns SHALL be saveable with `addRelative` (for a person without years), and no refused parent SHALL be saveable.
5. `defaultRelation(family, anchorId)` SHALL return `mother` IF offered and no real mother is recorded, ELSE `father` in the same way, ELSE `sister`.
6. `wordsForSex(words, sex)` SHALL return all words for `unknown`, else only the words of that sex, in their given order.
7. `connectPerson(family, personId, anchorId, word, ids)` SHALL make a recorded person the `word` of the anchor: parent with `attachParent(person, anchor)`, child with `attachParent(anchor, person)`, sibling by adding a twin of the person with `ids[0]` (placeholder ids `ids[1]`, `ids[2]`) and merging it into the person; it SHALL keep everything the person had and never change the family passed in.
8. `lifeFromYears(birthYear, deathYear, nowYear)` SHALL return `'died'` for a death year of 1–4 digits (trimmed) or a birth year more than 110 years before `nowYear`, otherwise `null`.
9. `afterCommit(before)` SHALL return `{ record: before, kind: 'undo' }`; `pressUndo(entry, current)` SHALL commit `entry.record` and return a next entry holding `current` with the other kind.
10. `hashOfView` and `viewOfHash` SHALL use `#my-family`, `#family-tree`, `#read-a-certificate`, `#questions`, `#ask-your-elders`, `#record-page`, `#letters`; `#finding-…` SHALL be `questions`; any other hash SHALL be `null`.
11. `navViews(false)` SHALL be `family, reader`; `navViews(true)` SHALL be `family, reader, tree, questions, elders`; `reachable(view, false)` SHALL keep only family and reader and turn every other view into family.
12. `stillToCheck(keys, needsReview, confirmed)` SHALL return, in key order, the keys that need review and were not confirmed; `nextToCheck(keys, left, current)` SHALL return the first of `left` after `current` in key order, wrapping round, and `null` WHEN none is left.
13. `elderAction(question)` SHALL map missing-parents to `add-parent`, cause-unknown to `add-condition`, unknown-person or a question without a condition id to `edit-person`, and every other question to `edit-condition` with its condition id.
14. `createLedger(initial)` SHALL return a ledger whose `apply(change)` runs the change on the latest family and, on success, replaces the record (keeping its other parts) and returns `before` and `after`; on an error it SHALL change nothing.

### Requirement 7: The system decides (D)

**User Story:** As a user, I want the app to work out what it can, so that I only answer what it cannot know.

#### Acceptance Criteria

1. (D1) WHEN "Add a relative" opens, THE SYSTEM SHALL ask one question, *Who are they?*, with the words of `relationChoices`, preselect `defaultRelation`, take the sex from the word, and show *of* only WHEN more than one person is recorded.
2. (D1) WHEN a relative was added, THE SYSTEM SHALL preselect the next missing word the next time the form opens.
3. (D2) THE SYSTEM SHALL show, in every person form except for me, one choice `Living` / `Has died` above the death year; WHEN `lifeFromYears` knows, it SHALL be chosen and changeable; otherwise nothing SHALL be chosen and a choice SHALL be required (`lifeRequired`).
4. (D2) WHEN a sister, brother, daughter or son of a living person is added, THE SYSTEM SHALL start the form at `Living`; the death year SHALL show only with `Has died`; me SHALL always be living; a placeholder SHALL keep its values until its form is saved.
5. (D3) WHEN a certificate is reviewed, THE SYSTEM SHALL offer the words of `wordsForSex(relationChoices(…), sex read)` with nothing preselected and `Not sure yet` last, require a choice, and keep the person unconnected for `Not sure yet`.
6. (D3) IF the certificate's father or mother was not read, THEN THE SYSTEM SHALL hide that part and show a small `Add the father` / `Add the mother` button that shows its fields.
7. (D4) WHEN `Add to my family` is pressed and there is no me, THE SYSTEM SHALL show in place one field (`review.yourName`) and `Continue`, record me, and then open the review, without sending the person to another page.
8. (D5) THE SYSTEM SHALL not ask "Age at death" for a living person.
9. (D6) THE SYSTEM SHALL show `livingReminder` once, at the top of the form for adding or editing an illness of a living person who is not me, and not on cards.

### Requirement 8: Press it and it answers; press again and it goes back (B)

**User Story:** As a user, I want every change to be undoable and every control to show what it does, so that I can act without fear.

#### Acceptance Criteria

1. (B1) WHEN the record changes (add, edit, delete, remove, connect, save a certificate, open a backup, show or clear the example), THE SYSTEM SHALL show `Saved in this browser` with an `Undo` button (then `Redo`) in the header until the next change.
2. (B1) WHEN Ctrl/⌘+Z is pressed while no text field has the focus and no dialog is open, THE SYSTEM SHALL do what the button does.
3. (B1) WHEN everything is deleted or a damaged record is replaced, THE SYSTEM SHALL offer no undo and drop the undo entry.
4. (B2) THE SYSTEM SHALL ask for confirmation only to delete everything, to start over after a damaged record, and to open a backup over a record that holds someone real (not empty, not the example); deleting a person, removing an illness and clearing the example SHALL happen at once, with Undo.
5. (B2) WHEN a person is deleted with links, THE SYSTEM SHALL name the links in the message (`people.deletedLinks`).
6. (B3) Every control that opens a panel SHALL show a small chevron that turns in `--motion-quick` and an open style for `aria-expanded="true"`; WHEN Escape is pressed inside an open panel, THE SYSTEM SHALL close it and return the focus to its control.
7. (B4) WHEN the selected card in the tree is pressed again, THE SYSTEM SHALL close its details; the first filter chip SHALL be `Show everyone`, pressed WHILE no group is chosen.
8. (B5) THE SYSTEM SHALL give every detail that needs checking and is not empty a `Looks right` button that confirms it as it is (in the reader only; the stored field does not change) and moves the selection to `nextToCheck`, in view; the count line SHALL be a button to the next detail WHILE any is left.
9. (B6) WHEN a letter is copied or a backup is saved, THE SYSTEM SHALL answer on the button itself for two seconds (`Copied`, `Saved`, with a `CheckMark`).

### Requirement 9: Never interrupt (N)

**User Story:** As a user, I want Back, long reads and half-typed forms to behave like everywhere else on the web, so that nothing I do is thrown away.

#### Acceptance Criteria

1. (N1) THE SYSTEM SHALL give every view its address; WHEN a nav button, a deeper page or "Show these relatives" is used, THE SYSTEM SHALL push a history entry.
2. (N1) WHEN Back or Forward is pressed, THE SYSTEM SHALL show that entry's view with the same transitions (`pop` when leaving a deeper page) and restore its scroll position; a reload SHALL stay on the page; an unreachable address SHALL open My family.
3. (N2) WHILE a certificate is read, THE SYSTEM SHALL say the person can go on (`progress.goOn`) and offer `Cancel`, which stops this read and returns to the picker.
4. (N2) WHILE reading, the reader's nav button SHALL carry a small working mark; WHEN the read is done and another view is open, it SHALL carry a dot and THE SYSTEM SHALL show `progress.ready`.
5. (N2) WHEN the reader view opens, THE SYSTEM SHALL start loading the reading tools, unless the connection asks to save data.
6. (N3) THE SYSTEM SHALL keep My family mounted (hidden) while another view is shown; WHEN the page is left with unsaved work, THE SYSTEM SHALL ask the browser's own question (`beforeunload`).
7. (N4) WHILE the review is open, THE SYSTEM SHALL fold the details into a one-line summary with `review.backToAnswers`, which closes the review; WHEN the certificate was added, the main button SHALL be `Read another certificate`; WHEN a new image is picked, THE SYSTEM SHALL keep the last read behind `picker.backToLast`.
8. (N5) THE SYSTEM SHALL show an "Unknown term" note only after typing has paused for 800 ms or the field lost the focus, and only with at least 3 letters; a match SHALL show at once; a field's error SHALL go as soon as the field changes; WHEN a submit fails, THE SYSTEM SHALL scroll to and focus the first invalid field.
9. (N6) WHEN drawing starts, THE SYSTEM SHALL bring the image into view; the instruction SHALL have its own `Cancel` and SHALL not mention a key.

### Requirement 10: What is no use now is not there (H)

**User Story:** As a user, I want to see only what I can use now, so that the screen stays simple.

#### Acceptance Criteria

1. (H1) THE SYSTEM SHALL show the nav buttons of `navViews` in that order; `Questions for your doctor` and `Ask your elders` SHALL show their count WHEN it is above 0, in the button and in its accessible name.
2. (H2) THE SYSTEM SHALL put Your data at the bottom of My family: with no people only `Open a saved backup`, as a link under the start form; with people save a backup, open a backup, and `Delete everything` apart at the far end.
3. (H3) THE SYSTEM SHALL not show `Write to your relatives` without letters, `Print all letters` with one letter, the elders' print button without questions, or an export without a record.
4. (H4) WHEN a read has finished, the picker SHALL be one button `Read another certificate`, with the samples behind `Try a sample`; "Draw a box" SHALL show only on the selected card and on details that need checking.
5. (H5) THE SYSTEM SHALL show the tree's scroll hint only WHEN the tree is wider than its window.

### Requirement 11: Often used is easy; what loses something is hard to hit (S)

**User Story:** As a user, I want the common actions in front and the destructive ones at the end of their forms.

#### Acceptance Criteria

1. (S1) WHEN there is a me, My family SHALL begin with two buttons, `Add a relative` and `Read a certificate` (to the reader).
2. (S2) A person card SHALL show the name, who they are, the years and the illnesses (with age and how it is known), the buttons `Edit details` and `Add an illness`, and `Edit` on each illness; `Delete` SHALL be at the end of the person's edit form and `Remove` at the end of the illness's edit form.
3. (S3) The tree's details SHALL offer `editHere`, which opens My family, brings the card into view and opens its edit form with the focus in it (the main button for a placeholder); the highlight banner SHALL offer `backToQuestions`; choosing a colour SHALL clear the highlight, and the other way round.
4. (S4) Every elder question SHALL offer `writeAnswer` (not printed), which opens the form of `elderAction` on My family; add-parent SHALL open "Add a relative" with that person as *of*.
5. (S5) A person not connected to me SHALL offer `connect` in the tree's list and on their card, which asks *They are the [word] of [person]* and saves with `connectPerson`.
6. (S6) WHEN the fictional example family is shown, THE SYSTEM SHALL open the Family tree.
7. (S7) The sample buttons SHALL show only the title; the long text SHALL stay their accessible name.

### Requirement 12: The same thing is the same everywhere (C)

#### Acceptance Criteria

1. Every destructive dialog SHALL offer `Keep` and the named action.
2. Every way back SHALL name its place (`Back to Family tree`, `Back to Questions for your doctor`).
3. New copy SHALL call what is on a certificate "details".
4. An illness SHALL read the same on cards, in the tree's details and on the register.

### Requirement 13: Words (W, K3)

1. THE SYSTEM SHALL change exactly the keys of W in `src/content/`, to exactly their texts, and add the new keys where W says; nothing else in `src/content/` SHALL change.
2. IF a W text contains a banned phrase of medical-safety.md, THEN THE SYSTEM SHALL keep the banned-phrase rule and use the closest wording without it (recorded under "Contract issues found").
3. THE SYSTEM SHALL update the existing copy tests that pin a changed sentence.

### Requirement 14: Motion polish (M)

1. The nav pill SHALL be an empty background element behind the text carrying `nav-current`.
2. Showing the example, opening a backup and deleting everything SHALL use the `tab` transition; `change` SHALL be for one person.
3. `push` and `pop` SHALL keep the fictional banner still (its own transition name); `pop` SHALL restore the scroll position.
4. The save status SHALL never go blank during a quick save: the old text stays until the new one shows.
5. Small buttons SHALL press to `0.97`; `.tree-card` and person cards to `--motion-press-scale-large` (`0.99`, `1` under reduced motion); text links SHALL use opacity instead of scale.
6. A certificate arriving in the tree SHALL be scrolled into place before its entrance starts.
7. The highlight glow SHALL be `0 0 12px 2px`; the count of details to check SHALL fade to its colour and get a `CheckMark` at 0; leaving notes and labels (the samples, "Please check", the filter status) SHALL fade instead of vanishing.
8. The stage texts of the progress panel SHALL cross-fade in one bar; the sweep SHALL have soft ends.

### Requirement 15: How it is built (K)

1. THE SYSTEM SHALL have unit and property tests for every R function, a test that a saved change is always based on the latest record, and a markup test for the error boundary.
2. `.kiro/steering/product.md` SHALL gain `## Ease` with the eight rules; `structure.md` SHALL list `src/ui/flow/`.
3. THE SYSTEM SHALL touch only the paths K6 allows, and SHALL pass `npm run typecheck`, `npm test -- --run`, `npm run build` (no 500 kB warning), `npm run validate:glossary`, `npm run check:copy` and `npm run check:repo`.

## Step 12b

What Step 12's verification found (`kickoff/acceptance/12-ease.result.md`), fixed before anything goes live. The contract: #[[file:kickoff/acceptance/12b-ease-fixes.md]]. Order (K1): R1–R6 first (they can lose the record or show a wrong medical message), then Q1–Q4, then R7–R8. Health content does not change: rules, citations, medical wording, the glossary and the six word-for-word sentences stay as they are; the only copy changes are Q4's key and R5's two new keys.

### Glossary (Step 12b)

- **Opened values**: what a form showed when it opened (its first state).
- **Changed field**: a field whose value in the form differs from its opened value.
- **Latest record**: `ledger.current()`; every change runs on it (G1).
- **Example person**: one of the people of `createFictionalFamily()`, recognised by id.
- **Added to the example**: a person in the record who is not a placeholder and either is not an example person, or is an example person who now carries a source (a certificate was saved for them).
- **Address**: the view named by the URL's hash (`viewOfHash(location.hash)`).
- **Address book**: the one module through which the app writes history entries and knows which entry is shown.
- **Deletion**: Delete everything, from the moment it starts until the emptied view has been shown.
- **Header hint**: one yes/no in `localStorage` saying whether the shown record had people the last time it was shown.

### Requirement 16: A form saves only what the person changed (R1)

**User Story:** As a user, I want saving a form to change only the fields I changed in it, so that a change made meanwhile (Undo, or a certificate saved for the same person) is never undone by my save.

#### Acceptance Criteria

1. WHEN the person form is saved, THE SYSTEM SHALL hand the ledger only the fields of that person whose value differs from the opened value; every other field SHALL keep the latest record's value.
2. WHEN living or died, as the form shows it, differs from the opened value, THE SYSTEM SHALL hand over `living` and the death year together (a living person has no death year); WHEN only the death year text changed while the form shows "Has died", THE SYSTEM SHALL hand over the death year.
3. WHEN the details of a placeholder are saved, THE SYSTEM SHALL also hand over `placeholder: false`.
4. WHEN the form for an illness that is already recorded is saved, THE SYSTEM SHALL change only the fields of that one illness whose form value differs from the opened value: the text; the meaning (category, modern term and heritability, together, when the text, the category or the chosen glossary term changed); each age; how it is known. Every other field of the illness, including its source, SHALL keep the latest record's value.
5. IF the person or the illness no longer exists in the latest record when its form is saved, THEN THE SYSTEM SHALL show the error in the form and change nothing; an illness that no longer exists SHALL never be added again by saving its edit form.
6. WHEN a new illness is saved, THE SYSTEM SHALL add it as a whole, as before.

### Requirement 17: The highlighted question always matches the family (R2)

**User Story:** As a user, I want the highlight in the tree to describe the family as it is now, so that I never read a doctor question the family no longer has.

#### Acceptance Criteria

1. THE SYSTEM SHALL keep only the rule id of the highlighted question, and SHALL rebuild the highlight (question and relatives) from the shown family on every render.
2. WHEN the family changes in any way (a form, a certificate, Undo, Redo, a backup, the example), THE SYSTEM SHALL show the highlight of the finding of that rule in the new family.
3. IF that rule no longer applies to the family, THEN THE SYSTEM SHALL remove the highlight and forget its rule id.
4. WHILE the rebuilt highlight is the same as the one shown (same rule, question and relatives), THE SYSTEM SHALL keep the same object, so the banner is not focused again.

### Requirement 18: Connecting takes the sex from the word (R3)

#### Acceptance Criteria

1. WHEN `connectPerson` connects a person whose sex is `unknown`, THE SYSTEM SHALL first give them the sex of the word (mother, sister, daughter: female; father, brother, son: male), then connect them.
2. THE SYSTEM SHALL never change a known sex in `connectPerson`, and SHALL never change the family passed in.
3. WHEN a person of unknown sex is connected as *Mother* to someone whose two parents are placeholders, THE SYSTEM SHALL replace the mother's placeholder and keep the father's.

### Requirement 19: A filled "Add a relative" form never changes its word by itself (R4)

#### Acceptance Criteria

1. WHEN "Add a relative" opens, THE SYSTEM SHALL choose `defaultRelation` for its *of* person.
2. WHILE the person has not typed in the form nor chosen a word, IF the chosen word stops being offered, THEN THE SYSTEM SHALL choose the default again, as if the form had just opened.
3. WHEN the person has typed in the form or chosen a word, IF the chosen word stops being offered, THEN THE SYSTEM SHALL leave no word chosen.
4. IF the form is submitted with no word chosen, THEN THE SYSTEM SHALL save nothing, show `familyRecordCopy.review.chooseWord` under the words, and focus the words like other errors; the error SHALL go as soon as a word is chosen.

### Requirement 20: The example family is the example only while nobody was added to it (R5)

#### Acceptance Criteria

1. THE SYSTEM SHALL decide that a record holds someone real WHEN it holds anyone added to the example (Glossary); an empty record and the untouched example SHALL hold nobody real.
2. WHEN *Clear the example* is pressed and the latest record holds someone added to the example, THE SYSTEM SHALL ask first, with the title `familyTreeCopy.example.clearTitle`, the text `familyTreeCopy.example.clearText(list)` naming them (joined as in `deletedLinks`), and the buttons `Keep` and `Clear the example`.
3. WHEN *Clear the example* is pressed and nobody was added to it, THE SYSTEM SHALL clear it at once, with Undo, as before.
4. WHEN a backup file has been read and the latest record holds someone real, THE SYSTEM SHALL ask before opening it (`importTitle`); otherwise it SHALL open it at once, with Undo.
5. THE SYSTEM SHALL make both decisions on the latest record (`ledger.current()`) at the moment of deciding, not on the record shown when the button was pressed or the file was picked.

### Requirement 21: Delete everything is final (R6)

#### Acceptance Criteria

1. WHILE a deletion runs, THE SYSTEM SHALL refuse every change (a form, a certificate, Undo, Redo, a backup, the example) with `NOT_READY`, as while the record loads.
2. WHILE a deletion runs, THE SYSTEM SHALL queue no save; a save queued before the deletion started SHALL finish before the stored record is deleted.
3. WHEN the deletion has finished (or failed), THE SYSTEM SHALL accept changes again.

### Requirement 22: The certificate review asks "of" from the start (Q1)

#### Acceptance Criteria

1. WHILE more than one person is recorded, THE SYSTEM SHALL show *of* (`#review-anchor`) beside the word of the certificate's new person, whatever word is chosen, including none.
2. THE SYSTEM SHALL offer as words `wordsForSex(relationChoices(family, of), sex)`, with nothing preselected and `Not sure yet` last.
3. WHEN *of* changes, THE SYSTEM SHALL keep the chosen word IF it is still offered (and `Not sure yet` always), ELSE leave no word chosen.
4. WHEN me, my mother and my father are recorded and a female certificate is reviewed, choosing my mother as *of* SHALL offer *mother* without any word chosen before.

### Requirement 23: Back after saving a certificate shows the tree (Q2)

#### Acceptance Criteria

1. THE SYSTEM SHALL write every history entry through one function of the address book, which also records the entry as the one shown.
2. WHEN Back or Forward shows an entry, THE SYSTEM SHALL record that entry as the one shown.
3. WHEN the scroll rests, THE SYSTEM SHALL write the scroll position into the entry shown only IF that entry's view is the view of the address; it SHALL never write a state whose view differs from the entry's address.
4. A source test SHALL check that `history.pushState` and `history.replaceState` are called only inside that one function.
5. WHEN a certificate is saved and Back, then Forward, are pressed, every entry SHALL show the view of its address.

### Requirement 24: The first paint comes with Step 10's (Q3)

#### Acceptance Criteria

1. Measured in headless Chrome on this machine with the live headers, over 6 fresh-profile runs, the median time from DOMContentLoaded to the first contentful paint SHALL be at most 465 ms, with no task over 100 ms.
2. THE SYSTEM SHALL have no layout shift on a first visit and on a returning visit with people recorded.
3. WHERE the header must know before the record has loaded whether people are recorded, THE SYSTEM SHALL use only the header hint (a yes/no, no names, no counts), written from the shown record; the hint SHALL never decide what is loaded or saved.
4. Every Step 10, 11 and 12 result that the change could touch (no task over 100 ms, the first candle move, the frame results) SHALL still hold.

### Requirement 25: Details, never answers (Q4)

#### Acceptance Criteria

1. `certificateReaderCopy.fields.rereadFailed` SHALL be `That box could not be read. Try a slightly bigger box, or type what it says.`, pinned by the copy test.

### Requirement 26: Cancel keeps the last read (R7)

#### Acceptance Criteria

1. WHEN a new image is picked while a finished read is shown, THE SYSTEM SHALL move that read behind `Back to the last certificate` before the new image is prepared.
2. WHEN Cancel is pressed at any moment of a new read (preparing the image, starting the reader, reading), THE SYSTEM SHALL bring the last read back with its corrections and confirmations.
3. IF the new image cannot be opened, THEN THE SYSTEM SHALL keep the last read on screen as it was, with its corrections, and SHALL not offer it a second time behind `Back to the last certificate`.
4. THE SYSTEM SHALL release each image (its object URL and bitmap) at most once, and never one that can still come back.

### Requirement 27: Every field of the illness form counts as unsaved work (R8)

#### Acceptance Criteria

1. WHILE any field of the illness form (the text, the category, the chosen glossary term, either age, how it is known) differs from its opened value, THE SYSTEM SHALL count the form as unsaved work (N3).

### Requirement 28: How Step 12b is built (K)

#### Acceptance Criteria

1. THE SYSTEM SHALL touch only `src/App.tsx`, `src/ui/**`, `src/index.css`, `src/motion.css`, Q4's key in `src/content/certificate-reader.ts`, R5's two keys in `src/content/family-tree.ts`, their tests, and `.kiro/specs/ease/`; `src/demo/` and `src/core/` stay as they are.
2. THE SYSTEM SHALL have a test for Q1, Q2, Q4 and R1–R8; Q3 SHALL be measured in a real browser and written under "Verification".
3. THE SYSTEM SHALL pass the six commands, and create an empty `STEP12B_DONE` as the very last action.
