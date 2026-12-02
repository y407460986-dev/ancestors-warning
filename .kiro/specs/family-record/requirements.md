# Requirements Document

## Introduction

The family-record feature closes the loop from certificate to family to doctor questions. The user records themselves, adds relatives as parents, children, brothers and sisters, and records the illnesses each person had, typed by hand or recognised from the archaic-terms glossary. After reading a death certificate, "Add to my family" saves the deceased, their father and mother, and the causes of death into the family record. "Questions for your doctor" runs the Step 03 rules on the family and lists each question with its citation and the relatives behind it. Everything is stored only in this browser (IndexedDB) and can be exported, imported and deleted.

The logic is pure TypeScript in `src/core/record/`, built only on the public APIs of `src/core/graph`, `src/core/glossary`, `src/core/certificate` and `src/core/rules`. Storage lives in `src/storage/`, screens in `src/ui/`, and all new user-facing text in `src/content/family-record.ts`. The family tree drawing, the printable page and the demo family are Step 07.

Sources of truth:
- Exact API, rules R1–R11, screens U1–U12 and the kinship label table: #[[file:kickoff/acceptance/06-family-record.md]]
- Language and safety: #[[file:.kiro/steering/medical-safety.md]]
- Privacy: #[[file:.kiro/steering/privacy.md]]
- Visual style: #[[file:.kiro/steering/visual-style.md]]

## Glossary

- **THE SYSTEM**: the family-record feature: the core module `src/core/record/` (used through `src/core/record/index.ts`), the storage module in `src/storage/` and the screens in `src/ui/`.
- **Record**: a `FamilyRecord` `{ version: 1, family, sources }`.
- **Source**: a `CertificateSource` `{ id, kind: 'certificate', fileName, fields }`; `fields` holds the 12 confirmed field texts. The image is never stored.
- **Me**: the person `family.meId` points to.
- **Placeholder**: a person with `placeholder === true`, such as "Unknown father", added so that brothers and sisters can share both parents.
- **Placeholder names**: `PLACEHOLDER_NAMES` = `{ male: 'Unknown father', female: 'Unknown mother', unknown: 'Unknown parent' }`.
- **Plain string order**: comparison of UTF-16 code units, independent of locale.
- **A(X)**: the map from X (distance 0) and each ancestor of X, at most 12 generations up, to the length of the shortest upward path from X.
- **Common person**: a person in both `A(from)` and `A(to)`.
- **Normalized name**: lower-case, Unicode diacritics removed, the characters `.,'"-` removed, whitespace collapsed and trimmed (family-graph G6).
- **clean(s)**: `s` trimmed, with every run of whitespace turned into one space.
- **Draft**: a `ConditionDraft` `{ originalText, status, entry? }` produced by `draftConditions`.
- **Banned phrase**: one of the rules module's `BANNED_PHRASES`.
- **Copy**: `familyRecordCopy`, the plain object in `src/content/family-record.ts` whose values are strings, string-returning functions, or nested objects of those.
- **Required sentences**: the six exact sentences of U11 (not advice, reassurance, living reminder, not connected, privacy, delete confirmation).

## Requirements

### Requirement 1: Creating, exporting and importing a record

**User Story:** As a user, I want to keep my family record as one file I can export and import again, so that I never lose it and can move it to another browser.

#### Acceptance Criteria

1. WHEN `createRecord()` is called, THE SYSTEM SHALL return `{ version: 1, family: createFamily(), sources: {} }`.
2. WHEN `exportRecord(record)` is called, THE SYSTEM SHALL return a JSON string.
3. WHEN `importRecord(exportRecord(r))` is called for a valid record `r`, THE SYSTEM SHALL return an ok result whose value deep-equals `r`.
4. IF the text does not parse as JSON, THEN THE SYSTEM SHALL fail `importRecord` with `invalid-json`.
5. IF the value is not a plain object with exactly the keys `version`, `family` and `sources`, or `version !== 1`, THEN THE SYSTEM SHALL fail `importRecord` with `invalid-schema`.
6. IF `importFamily(JSON.stringify(value.family))` fails, THEN THE SYSTEM SHALL fail `importRecord` with `invalid-schema`.
7. IF `sources` is not a plain object (an array or `null` included), THEN THE SYSTEM SHALL fail `importRecord` with `invalid-schema`.
8. IF a source does not have exactly the keys `id`, `kind`, `fileName` and `fields`, THEN THE SYSTEM SHALL fail `importRecord` with `invalid-schema`.
9. IF a source's `id` is not its key, its `kind` is not `'certificate'`, or its `fileName` is not a string, THEN THE SYSTEM SHALL fail `importRecord` with `invalid-schema`.
10. IF a source's `fields` does not have exactly the 12 `FIELD_KEYS` as its keys, each with a string value, THEN THE SYSTEM SHALL fail `importRecord` with `invalid-schema`.
11. IF a person's `sourceIds` entry or a condition's `sourceId` names a source that is not in `sources`, THEN THE SYSTEM SHALL fail `importRecord` with `invalid-schema`.
12. WHEN a source is not referred to by any person or condition, THE SYSTEM SHALL still accept the record.

### Requirement 2: Attaching a parent

**User Story:** As a user, I want to say who is whose parent, and have a real parent take the place of an "Unknown father" or "Unknown mother", so that the family stays connected without duplicates.

#### Acceptance Criteria

1. IF `parentId` or `childId` is not a person, THEN THE SYSTEM SHALL fail `attachParent` with `unknown-person`.
2. IF `parentId === childId` (both known), THEN THE SYSTEM SHALL fail `attachParent` with `self-link`.
3. WHEN the link already exists, THE SYSTEM SHALL return an ok result with a family equal to the input.
4. WHEN the child has fewer than 2 parents, THE SYSTEM SHALL return the result of `addParentLink(family, parentId, childId)`, passing its errors (such as `cycle` and `parent-not-older`) through.
5. WHEN the child has 2 parents, THE SYSTEM SHALL rank each placeholder parent of the child: 0 if its sex equals the new parent's sex, 1 if its sex is `'unknown'`, 2 if the new parent's sex is `'unknown'`; and SHALL not use a placeholder that fits none of these.
6. WHEN the child has 2 parents, THE SYSTEM SHALL choose the placeholder with the lowest rank, then the smallest id in plain string order.
7. IF the child has 2 parents and no placeholder can be used, THEN THE SYSTEM SHALL fail `attachParent` with `too-many-parents`.
8. IF a placeholder was chosen and both birth years are known and the new parent's is not less than the child's, THEN THE SYSTEM SHALL fail `attachParent` with `parent-not-older`.
9. WHEN a placeholder was chosen and the ages allow it, THE SYSTEM SHALL return `mergePeople(family, parentId, placeholderId)`, passing its errors through, with the merged person's `placeholder` set back to the new parent's original value (the key removed when the parent did not have it).

### Requirement 3: Adding a relative

**User Story:** As a user, I want to add a parent, a child, or a brother or sister of anyone in my family, so that I can build the family from what I know.

#### Acceptance Criteria

1. IF `anchorId` is not a person, THEN THE SYSTEM SHALL fail `addRelative` with `unknown-person`.
2. IF `id` is already a person, THEN THE SYSTEM SHALL fail `addRelative` with `duplicate-id`; IF the person input is invalid, THEN THE SYSTEM SHALL fail with `invalid-schema` (both from `addPerson`).
3. WHEN the relation is `'parent'`, THE SYSTEM SHALL `addPerson(id, person)` and then `attachParent(id, anchorId)`.
4. WHEN the relation is `'child'`, THE SYSTEM SHALL `addPerson(id, person)` and then `attachParent(anchorId, id)`.
5. WHEN the relation is `'sibling'`, THE SYSTEM SHALL compute `missing = 2 − parentsOf(anchorId).length`.
6. IF the relation is `'sibling'` and `placeholderIds` holds fewer than `missing` ids, THEN THE SYSTEM SHALL fail with `invalid-schema`.
7. IF the relation is `'sibling'` and one of the first `missing` placeholder ids is already a person, equals `id`, or repeats an earlier one, THEN THE SYSTEM SHALL fail with `duplicate-id`.
8. WHEN the anchor has one parent, THE SYSTEM SHALL give the placeholder the opposite sex of that parent (`'male'` ↔ `'female'`; `'unknown'` stays `'unknown'`); WHEN the anchor has no parents, THE SYSTEM SHALL make the first placeholder `'male'` and the second `'female'`.
9. THE SYSTEM SHALL create each placeholder as `{ name: PLACEHOLDER_NAMES[sex], sex, living: false, placeholder: true }`.
10. WHEN the relation is `'sibling'`, THE SYSTEM SHALL add each placeholder and link it as a parent of the anchor, then `addPerson(id, person)`, then link each parent of the anchor (in `parentsOf` order) to `id`, passing link errors through.

### Requirement 4: Kinship

**User Story:** As a user, I want each person labelled by how they are related to me, such as "grandmother (mother's side)", so that I can read my family at a glance.

#### Acceptance Criteria

1. IF either id is not a person, THEN THE SYSTEM SHALL return `{ key: 'not-blood', up: 0, down: 0 }` from `kinshipOf`.
2. WHEN `from === to`, THE SYSTEM SHALL return `{ key: 'self', up: 0, down: 0 }`.
3. IF no person is in both `A(from)` and `A(to)`, THEN THE SYSTEM SHALL return `{ key: 'not-blood', up: 0, down: 0 }`.
4. WHEN there are common persons, THE SYSTEM SHALL choose the pair `u = A(from)[C]`, `d = A(to)[C]` with the smallest `u + d`, then the smallest `u`, and set `up = u` and `down = d`.
5. THE SYSTEM SHALL set the key from `(u, d)`: `d = 0` → `parent` (u = 1) or `grandparent` (u ≥ 2); `u = 0` → `child` (d = 1) or `grandchild` (d ≥ 2); `u = d = 1` → `sibling` when both have exactly 2 recorded parents and they are the same two, otherwise `half-sibling`; `u ≥ 2, d = 1` → `aunt-uncle`; `u = 1, d ≥ 2` → `niece-nephew`; `u = d = 2` → `cousin`; anything else → `other-blood`.
6. WHEN the key is `grandparent`, `aunt-uncle` or `cousin`, THE SYSTEM SHALL compute S, the parents p of `from` for which some common C with `A(from)[C] = u` and `A(to)[C] = d` has `A(p)[C] = u − 1`; and WHEN S holds exactly one person of sex `'male'` or `'female'`, THE SYSTEM SHALL set `side` to `'father'` or `'mother'` respectively.
7. WHEN the key is any other key, or S does not hold exactly one person of known sex, THE SYSTEM SHALL leave `side` out.
8. WHEN `familyRecordCopy.kinshipLabel(kinship, sex)` is called, THE SYSTEM SHALL return exactly the label of the contract's table, with `G(n)` = `'great-'` repeated `n` times, and with `" (father's side)"` or `" (mother's side)"` appended when `side` is set.

### Requirement 5: Recognising conditions

**User Story:** As a user typing what was written or remembered, I want the old disease names explained from the glossary, and unknown words marked, so that nothing is ever guessed.

#### Acceptance Criteria

1. WHEN `draftConditions(text)` is called and `text.trim()` is `''`, THE SYSTEM SHALL return `[]`.
2. WHEN `findTermsInText(text.trim())` returns entries, THE SYSTEM SHALL return one `'exact'` draft per entry, without duplicate `term`s, in order of first appearance, each with `originalText: text.trim()`.
3. WHEN no entry is found in the text and `lookupTerm(text.trim())` is `'exact'` or `'fuzzy'`, THE SYSTEM SHALL return one draft with that status and entry.
4. WHEN neither finds anything, THE SYSTEM SHALL return one `'unknown'` draft without an entry.
5. WHEN `conditionFromDraft(draft, extra)` is called, THE SYSTEM SHALL return `{ originalText, certainty }` plus `ageAtDiagnosis` and `ageAtDeath` when given.
6. WHEN the draft's status is `'exact'`, THE SYSTEM SHALL also set `modernTerm: entry.modernMeaning[0]`, `category: entry.category` and `heritability: entry.heritability`; WHEN it is `'fuzzy'` or `'unknown'`, THE SYSTEM SHALL set none of them.

### Requirement 6: Reading people from a certificate

**User Story:** As a user who has read a death certificate, I want the deceased and their parents proposed from exactly what the certificate says, so that nothing is invented.

#### Acceptance Criteria

1. WHEN `parseSex(text)` is called, THE SYSTEM SHALL lower-case the text and keep only the letters `a`–`z`, giving `s`.
2. WHEN `s` is `'female'`, `'f'`, `'fem'` or `'woman'`, THE SYSTEM SHALL return `'female'`; WHEN `s` is `'male'`, `'m'` or `'man'`, THE SYSTEM SHALL return `'male'`.
3. WHEN `s` is none of these, has at least 5 letters and is within Levenshtein distance 1 of `'female'`, THE SYSTEM SHALL return `'female'`; otherwise `'unknown'`.
4. WHEN `certificatePeople(fields)` is called, THE SYSTEM SHALL propose the deceased as `{ name: clean(fullName), sex: parseSex(sex), birthYear, deathYear, birthplace: clean(birthplace), living: false }`, with the years from `parseCertificateDate(dateOfBirth / dateOfDeath).year`, and leave out undefined years and an empty birthplace.
5. WHEN `clean(fatherName)` is `''`, or says nobody knew the name (letters only: `unknown`, `notknown`, `dontknow`, `donotknow`, `notstated`, `nk`, `unk`; added 2026-12-02, 4 of the 40 parents on the test certificates), THE SYSTEM SHALL propose the father as `null`; otherwise as `{ name, sex: 'male', birthplace: clean(fatherBirthplace), living: false }` without an empty birthplace.
6. WHEN `clean(motherMaidenName)` is `''`, or says nobody knew the name (letters only: `unknown`, `notknown`, `dontknow`, `donotknow`, `notstated`, `nk`, `unk`; added 2026-12-02, 4 of the 40 parents on the test certificates), THE SYSTEM SHALL propose the mother as `null`; otherwise as `{ name, sex: 'female', birthplace: clean(motherBirthplace), living: false }` without an empty birthplace.
7. THE SYSTEM SHALL set `ageAtDeath` to `parseAge(age).years` and leave it out when undefined.
8. THE SYSTEM SHALL NOT estimate anything: no birth year from the age, no title-casing, no guessed sex.
9. WHEN `proposeFromCertificate(family, fields)` is called, THE SYSTEM SHALL return `certificatePeople(fields)` plus, for `'causeOfDeath'` and then `'contributoryCause'`, every draft of `draftConditions(fields[field])` as `{ field, draft, condition: conditionFromDraft(draft, { certainty: 'confirmed', ageAtDeath }) }`, leaving `ageAtDeath` out when unknown.
10. THE SYSTEM SHALL list as `matches` for each role the ids, in plain string order, of the people who are not placeholders, whose normalized name is not `''` and equals the proposed person's normalized name; and an empty list when the proposed person is `null`.

### Requirement 7: Adding a certificate to the family

**User Story:** As a user, I want one save to add the deceased, their parents and the causes of death, or nothing at all if something is wrong, so that my record never ends up half-changed.

#### Acceptance Criteria

1. IF `plan.sourceId` is already in `record.sources`, THEN THE SYSTEM SHALL fail `applyCertificate` with `duplicate-id`.
2. WHEN the deceased is `'new'`, THE SYSTEM SHALL add its `person` with `plan.sourceId` appended to `sourceIds`, through `addRelative({ anchorId, relation, id, person, placeholderIds })` when a `link` is given and through `addPerson` otherwise.
3. IF the deceased is `'existing'` and its id is not a person, THEN THE SYSTEM SHALL fail with `unknown-person`.
4. WHEN the deceased is `'existing'`, THE SYSTEM SHALL patch it from `certificatePeople(plan.fields).deceased`: `living: false`; `birthYear`, `deathYear` and `birthplace` only where the person has none and the certificate gives one; `sex` only when the person's is `'unknown'` and the certificate's is not; and `plan.sourceId` appended to `sourceIds` if missing.
5. THE SYSTEM SHALL NOT overwrite any value the user already entered for an existing deceased.
6. WHEN the deceased is added or patched, THE SYSTEM SHALL append each of `plan.conditions` to the deceased in order, with `sourceId: plan.sourceId`.
7. IF a plan condition id is already used by the deceased or appears twice in the plan, THEN THE SYSTEM SHALL fail with `duplicate-id`; IF a condition is invalid, THEN THE SYSTEM SHALL fail with `invalid-schema`.
8. WHEN the father, then the mother, is not `null`, THE SYSTEM SHALL add a `'new'` one with `plan.sourceId` appended to `sourceIds`, or append `plan.sourceId` to an `'existing'` one's `sourceIds` if missing (failing with `unknown-person` for an unknown id), and then `attachParent(id, deceasedId)`.
9. WHEN every step succeeded, THE SYSTEM SHALL add `{ id: sourceId, kind: 'certificate', fileName, fields }` to `sources`.
10. IF any step fails, THEN THE SYSTEM SHALL return only `{ ok: false, error }` and leave the record unchanged.

### Requirement 8: Purity

**User Story:** As the project team, I want the record logic deterministic and testable in Node, so that we can prove it with property tests.

#### Acceptance Criteria

1. THE SYSTEM SHALL keep `src/core/record/` free of React, DOM, `window`, `document`, `indexedDB`, `crypto` and Dexie imports, importing only from `src/core/graph`, `src/core/glossary`, `src/core/certificate` and `src/core/rules`.
2. THE SYSTEM SHALL NOT mutate any input of any `src/core/record` function.
3. WHEN a function fails, THE SYSTEM SHALL return `{ ok: false, error }` with a graph `GraphErrorCode` and have no other effect.
4. THE SYSTEM SHALL leave out of every returned object any key whose value would be `undefined`.
5. THE SYSTEM SHALL export `MODULE_NAME = 'core/record'` from `src/core/record/index.ts`.

### Requirement 9: Navigation and starting

**User Story:** As a new user, I want to find the three parts of the app and start by recording myself, so that every relative is placed relative to me.

#### Acceptance Criteria

1. THE SYSTEM SHALL show a navigation under the title with the buttons "My family", "Read a certificate" and "Questions for your doctor", marking the current one with `aria-current="page"`.
2. WHEN the app opens, THE SYSTEM SHALL show "My family".
3. WHILE "Read a certificate" is shown, THE SYSTEM SHALL show the Step 05 certificate reader working exactly as before.
4. WHILE there is no me, THE SYSTEM SHALL show on "My family" a "Start with yourself" form with name (required), sex and birth year (optional).
5. WHEN the start form is saved, THE SYSTEM SHALL create the person with `living: true` and make them me with `setMe`.
6. WHILE there is no me, THE SYSTEM SHALL ask the user on "Questions for your doctor" to start on "My family".

### Requirement 10: The people list

**User Story:** As a user, I want to see everyone in my family with how they are related to me, their years and their illnesses.

#### Acceptance Criteria

1. THE SYSTEM SHALL list every person, placeholders included, with the name, `kinshipLabel(kinshipOf(family, meId, id), sex)`, the birth and death years or "living", and each condition's original text with its modern meaning when known.
2. THE SYSTEM SHALL order the list by `down − up` ascending, then name, then id.
3. WHEN a person is a placeholder, THE SYSTEM SHALL say that their details are not recorded yet, and let the user edit them like anyone else.
4. WHEN real details of a placeholder are saved through the editor, THE SYSTEM SHALL set `placeholder: false`.

### Requirement 11: Adding, editing and deleting people

**User Story:** As a user, I want to add, correct and remove relatives, so that the record says what I know.

#### Acceptance Criteria

1. THE SYSTEM SHALL offer "Add a relative" with a relation ("Parent", "Child", "Brother or sister") of a chosen person (default: me), name (required), sex, birth year, death year or "still living", and birthplace.
2. WHEN a relative is added, THE SYSTEM SHALL call `addRelative` with `crypto.randomUUID()` ids, plus two placeholder ids for a brother or sister.
3. IF a graph function fails, THEN THE SYSTEM SHALL show the plain-words message for its `GraphErrorCode`; THE SYSTEM SHALL have such a message for every code.
4. THE SYSTEM SHALL let the user edit every person field.
5. WHEN the user deletes a person, THE SYSTEM SHALL ask for confirmation first; WHEN the person is linked to others, the confirmation SHALL say that those links will be removed too.

### Requirement 12: Conditions

**User Story:** As a user, I want to record what each relative had, in the words that were written or remembered, with help from the glossary.

#### Acceptance Criteria

1. THE SYSTEM SHALL let the user add, edit and remove conditions for anyone.
2. WHILE the user types a condition, THE SYSTEM SHALL show `draftConditions` under the text: for `exact`, the modern meaning, the heritability in plain words and the source; for `fuzzy`, "Did you mean ‘…’? Please check." with a "Yes, use this" button; for `unknown`, "Unknown term — please check".
3. THE SYSTEM SHALL offer a category picker with plain-words labels for all 18 `ConditionCategory` values plus "Not sure", which leaves `category` out.
4. THE SYSTEM SHALL pre-select the glossary's category only for an exact match or an accepted fuzzy match.
5. THE SYSTEM SHALL save `heritability` and `modernTerm` only while the chosen category equals the glossary entry's category.
6. THE SYSTEM SHALL offer "Age when it started" (`ageAtDiagnosis`), "Age at death", and how sure: confirmed "On a record (certificate or doctor's letter)", probable "A doctor told the family", possible "Family memory", with possible as the default.
7. WHEN the person is living, THE SYSTEM SHALL show the living reminder above their conditions.

### Requirement 13: Certificate to family

**User Story:** As a user who has read a certificate, I want to add what it says to my family in one review, so that the family grows from the records.

#### Acceptance Criteria

1. WHEN a certificate has been read, THE SYSTEM SHALL show "Add to my family" in the reader.
2. WHEN "Add to my family" is chosen, THE SYSTEM SHALL open a review built from `proposeFromCertificate(family, the current field texts)` with three parts: who died, the father and mother, and the causes.
3. THE SYSTEM SHALL offer for who died either the proposed new person (editable name (required), sex, years and birthplace, and "How are they related to your family?": a relation and a person, or "Not connected yet", which shows the not-connected sentence), or an existing person with the matches listed first as "Possible match".
4. THE SYSTEM SHALL offer for the father and for the mother "Add as a new person" (editable), "Already in my family" (a person picker, matches first) or "Don't add", defaulting to the first match if there is one, otherwise new when proposed, otherwise "Don't add".
5. THE SYSTEM SHALL show each proposed condition with a checkbox (checked by default), its glossary note and the category picker, and show the age at death.
6. WHEN the review is saved, THE SYSTEM SHALL call `applyCertificate` with `crypto.randomUUID()` ids and the image's file name, store the record, and switch to "My family" with a message naming the person.
7. IF `applyCertificate` fails, THEN THE SYSTEM SHALL show the error in plain words and keep everything as it was.
8. THE SYSTEM SHALL NOT store the certificate image.

### Requirement 14: Questions for your doctor

**User Story:** As a user, I want the questions to bring to my doctor, each with its guideline and the relatives behind it.

#### Acceptance Criteria

1. THE SYSTEM SHALL show the not-advice sentence at the top of "Questions for your doctor".
2. THE SYSTEM SHALL list the `'ask-doctor'` findings of `evaluateRules(family)` in rule order, each with the question, the explanation, "Because of" (each relative's name, kinship label and the condition's original text and modern term), the certainty and its reason, and the citation's title, organization, year and section with a link that has `target="_blank" rel="noopener noreferrer"`.
3. WHEN there is at least one `'ask-doctor'` finding, THE SYSTEM SHALL show the reassurance sentence.
4. THE SYSTEM SHALL list R0 findings in a separate "Not a family risk" section.
5. WHEN there are no findings, THE SYSTEM SHALL show a plain "no questions yet" message that says how to add relatives.

### Requirement 15: Storage and "Your data"

**User Story:** As a user, I want my record kept in this browser, and to export, import or delete it easily, so that I stay in control of my family's data.

#### Acceptance Criteria

1. THE SYSTEM SHALL store the record in the Dexie database `ancestors-warning`, table `records` (primary key `id`), as one row `{ id: 'family', json: exportRecord(record) }`.
2. WHEN the app starts, THE SYSTEM SHALL load the stored record and show a loading message meanwhile.
3. WHEN the record changes, THE SYSTEM SHALL save it and then show "Saved in this browser".
4. IF the stored JSON fails `importRecord`, THEN THE SYSTEM SHALL say so in plain words and offer "Start over", and SHALL NOT delete anything without the user's choice.
5. WHEN "Export my family record" is chosen, THE SYSTEM SHALL download `family-record-YYYY-MM-DD.json` (local date) containing `exportRecord(record)`.
6. WHEN "Import a family record" is chosen, THE SYSTEM SHALL read the chosen file with `importRecord`, show a plain error for an invalid file, and ask before replacing the current record with a valid one.
7. WHEN "Delete everything" is chosen, THE SYSTEM SHALL ask with the delete sentence, delete the database, and return to the start form.
8. THE SYSTEM SHALL show the privacy sentence on "My family".

### Requirement 16: Copy, safety and access

**User Story:** As a user reading about my relatives' illnesses, I want plain, kind words that never sound like a diagnosis, and screens I can use on a phone and with a keyboard.

#### Acceptance Criteria

1. THE SYSTEM SHALL keep all new user-facing text in `familyRecordCopy`, a plain object of strings, string-returning functions and nested objects of those.
2. THE SYSTEM SHALL include each required sentence word for word as one string value in `familyRecordCopy`.
3. THE SYSTEM SHALL NOT include any banned phrase (case-insensitive) in any string of `familyRecordCopy`, including function results.
4. THE SYSTEM SHALL make no network request other than loading the app's own files and the OCR files.
5. THE SYSTEM SHALL work at 375 px wide, with touch targets of at least 44 px, a label for every input, and full keyboard use, following the visual-style and medical-safety steering.
