# Design Document: family-record

## Overview

Step 06 connects the pieces built so far:

```mermaid
flowchart LR
  reader[Certificate reader<br/>Step 05] -- confirmed field texts --> review[Certificate review<br/>proposeFromCertificate]
  review -- CertificatePlan --> apply[applyCertificate]
  hand[Add a relative / conditions<br/>addRelative, draftConditions] --> record[(FamilyRecord)]
  apply --> record
  record --> questions[Questions for your doctor<br/>evaluateRules]
  record <--> storage[(IndexedDB<br/>ancestors-warning.records)]
  record <--> file[Export / import JSON]
```

The exact API, rules R1–R11, screens U1–U12 and the kinship label table come from #[[file:kickoff/acceptance/06-family-record.md]]. Language follows #[[file:.kiro/steering/medical-safety.md]], data handling #[[file:.kiro/steering/privacy.md]], and the look #[[file:.kiro/steering/visual-style.md]].

Design goals, in priority order:

1. **Exactly the contract.** Each rule is one small pure function whose steps appear in the contract's order, so the error code for any input is the one the contract's wording gives. Where the wording leaves a choice, the literal reading wins and the choice is listed under "Contract issues found".
2. **Nothing half-done, nothing lost.** Every core function is pure and all-or-nothing. The screens only ever store a record that a core function returned as ok, and nothing is deleted without the user asking.
3. **Reuse, don't fork.** The graph, glossary, certificate and rules cores are used only through their public `index.ts`. Two small internals that are not public (the G6 name normalizer and `MAX_GENERATIONS`) are re-stated in `src/core/record/text.ts` and `kinship.ts` with the same definitions.
4. **Thin screens.** React components hold form state and call the core. All new text is in `src/content/family-record.ts`.

## Architecture

### Core: `src/core/record/` (pure TypeScript)

| File | Contents |
|---|---|
| `types.ts` | All public types of the contract (`SourceId`, `CertificateSource`, `FamilyRecord`, `Relation`, `AddRelativeRequest`, `KinshipKey`, `Kinship`, `ConditionDraft`, `NewCondition`, `CertificatePeople`, `CauseField`, `CertificateProposal`, `PersonChoice`, `CertificatePlan`). |
| `result.ts` | `ok(value)` and `fail(code, message)` building the graph's `Result`. Messages name ids only, never names or health details. |
| `text.ts` | `clean(s)`, `normalizeName(s)` (G6), `lettersOnly(s)`, `levenshtein(a, b)`, `compareIds(a, b)` (plain string order). |
| `serialize.ts` | R1 `createRecord`, R2 `exportRecord`, `importRecord`. |
| `relatives.ts` | `PLACEHOLDER_NAMES`, R3 `attachParent`, R4 `addRelative`. |
| `kinship.ts` | R5 `kinshipOf` (with `A(X)` as a breadth-first search limited to 12 generations). |
| `conditions.ts` | R6 `draftConditions`, R7 `conditionFromDraft`. |
| `certificate-people.ts` | R8 `parseSex`, R9 `certificatePeople`, R10 `proposeFromCertificate`. |
| `apply.ts` | R11 `applyCertificate`. |
| `index.ts` | The contract's public API, exactly, plus `MODULE_NAME = 'core/record'`. |

Imports: only the public `index.ts` of `../graph`, `../glossary` and `../certificate` (for `FIELD_KEYS`, `parseCertificateDate`, `parseAge`, `FieldKey`). `../rules` is not needed in the core; the screens use it for `evaluateRules`, `CONDITION_CATEGORIES` and `BANNED_PHRASES`. No React, DOM, `window`, `document`, `indexedDB`, `crypto` or Dexie.

### Storage: `src/storage/record-store.ts`

A Dexie database `ancestors-warning` with one table `records` (primary key `id`). The only row is `{ id: 'family', json: exportRecord(record) }`. Functions:

```ts
export const DATABASE_NAME = 'ancestors-warning';
export const RECORD_ROW_ID = 'family';
export type LoadOutcome =
  | { kind: 'empty' }                                  // nothing stored yet
  | { kind: 'ok'; record: FamilyRecord }
  | { kind: 'broken'; json: string; error: GraphError } // stored text fails importRecord
  | { kind: 'unavailable' };                           // IndexedDB cannot be opened
export function loadStoredRecord(): Promise<LoadOutcome>;
export function storeRecord(record: FamilyRecord): Promise<void>;
export function deleteStoredRecord(): Promise<void>;   // closes and deletes the whole database
```

The Dexie instance is created lazily. `deleteStoredRecord` closes it, calls `Dexie.delete(DATABASE_NAME)`, and drops the instance, so the next save creates a fresh database.

### Screens: `src/ui/`

| File | Role |
|---|---|
| `use-family-record.ts` | Hook: loads on start, keeps the record, `commit(next)` saves after every change through a promise queue, `startOver`, `replaceRecord`, `deleteEverything`. Exposes the load and save states. |
| `App.tsx` (root) | Title, the U1 navigation, the status line, and the three views. The reader view is mounted on first visit and then kept mounted (hidden), so a read survives switching views. |
| `FamilyPage.tsx` | Start form (no me) or: "Your data" panel, "Add a relative", the people list. |
| `StartForm.tsx`, `AddRelativeForm.tsx`, `PersonFields.tsx` | Person forms; `PersonFields` is shared (name, sex, years, still living, birthplace). |
| `PersonCard.tsx` | One person: name, kinship label, years, conditions, edit, delete, add condition. |
| `ConditionForm.tsx`, `DraftNotes.tsx`, `CategorySelect.tsx` | U6 condition editor, glossary notes per draft, category picker. |
| `CertificateReview.tsx`, `ReviewParts.tsx`, `AddToFamily.tsx` | U7 review (who died, father and mother, causes) and the reader's "Add to my family" button. |
| `QuestionsPage.tsx` | U8. |
| `DataPanel.tsx` | U10 export, import, delete everything, privacy sentence. |
| `BrokenRecordPanel.tsx` | U9 damaged stored record: download it, or "Start over" after a confirmation. |
| `ConfirmDialog.tsx` | A native `<dialog>` used for every confirmation (keyboard and screen-reader friendly, Esc cancels, focus starts on the cancel button). |
| `person-form.ts`, `condition-form.ts`, `review-state.ts`, `family-view.ts`, `download.ts`, `ui-classes.ts` | Pure helpers for the screens: form state ↔ `PersonInput`, the U6 save rule, review state → `CertificatePlan`, the U3 order, the local-date file name and the download, shared class strings. |

`CertificateReader.tsx` gains one optional prop, `renderActions(read)`, rendered after the field list once a read has finished, keyed by the read count. Without the prop it renders exactly as before; nothing else in the reader changes.

## Components and Interfaces

The public API is the contract's, unchanged (see the contract for the full listing). Error results use the graph's `Result<T>` and `GraphErrorCode`.

Internal helpers (not exported from `index.ts`):

```ts
// text.ts
function clean(s: string): string;            // trim + collapse whitespace; non-strings give ''
function normalizeName(s: string): string;    // G6
function lettersOnly(s: string): string;      // lower-case, keep a–z
function levenshtein(a: string, b: string): number;
function compareIds(a: string, b: string): number;
// kinship.ts
const MAX_GENERATIONS = 12;                   // same value as the graph's relationship module
function ancestorDistances(family: Family, id: PersonId): Map<PersonId, number>; // A(X)
```

## Data Models

```ts
interface CertificateSource { id: SourceId; kind: 'certificate'; fileName: string; fields: Record<FieldKey, string> }
interface FamilyRecord { version: 1; family: Family; sources: Record<SourceId, CertificateSource> }
```

A stored record is the `exportRecord` text in one IndexedDB row. People and conditions are the graph's types: a certificate's people carry its id in `sourceIds`, and its conditions carry it in `sourceId`. Hand-added conditions have no `sourceId`. The image itself is never stored or exported. `fields` keeps the 12 field texts exactly as the user confirmed them, so a later step can show where each value came from.

Invariant kept by every operation (checked by P3): the family passes the graph's import, and every `sourceIds` entry and `condition.sourceId` names a source in `sources`. Unused sources are allowed (for example after the person is deleted).

## Algorithms

Every function copies, never mutates; a failure returns `fail(code, message)` and nothing else. Optional keys are only written when their value is defined.

### R1–R2 serialize (`serialize.ts`)

- `createRecord()` → `{ version: 1, family: createFamily(), sources: {} }`.
- `exportRecord(r)` → `JSON.stringify(r, null, 2)`.
- `importRecord(json)`, checks in the contract's order:
  1. `JSON.parse` throws → `invalid-json`.
  2. Not a plain object (non-null, non-array), keys not exactly `{version, family, sources}`, or `version !== 1` → `invalid-schema`.
  3. `importFamily(JSON.stringify(value.family))` fails → `invalid-schema` (its message is kept).
  4. `sources` not a plain object → `invalid-schema`.
  5. For each `[key, source]` of `Object.entries(sources)`: plain object with exactly `{id, kind, fileName, fields}`; `id === key`; `kind === 'certificate'`; `fileName` a string; `fields` a plain object with exactly the 12 `FIELD_KEYS`, each a string → otherwise `invalid-schema`.
  6. Every `sourceIds` entry of every person and every `condition.sourceId` must be an own key of `sources` → otherwise `invalid-schema`.
  7. Return `{ version: 1, family: <the imported family>, sources: <canonical copies> }`. Sources are rebuilt with `Object.fromEntries`, so an id such as `"__proto__"` stays an ordinary own key.

### R3 attachParent (`relatives.ts`)

1. Unknown parent or child → `unknown-person`; equal ids → `self-link`.
2. Link exists → `ok(family)` (the input itself, which is equal to the input).
3. `parentsOf(child).length < 2` → `addParentLink(family, parentId, childId)`.
4. Otherwise rank the child's parents with `placeholder === true`:
   `rank(c) = c.sex === p.sex ? 0 : c.sex === 'unknown' ? 1 : p.sex === 'unknown' ? 2 : none`.
   Sort the usable ones by rank, then id (plain string order). None → `too-many-parents`.
   - (a) both birth years known and `parent.birthYear >= child.birthYear` → `parent-not-older`;
   - (b) `mergePeople(family, parentId, placeholderId)`, errors passed through;
   - (c) `updatePerson(merged, parentId, { placeholder: parent.placeholder })`. Passing `undefined` removes the key, which is exactly "remove the key if the parent did not have it".

### R4 addRelative (`relatives.ts`)

1. Unknown anchor → `unknown-person`.
2. `'parent'`: `addPerson(id, person)` → `attachParent(id, anchorId)`. `'child'`: `addPerson(id, person)` → `attachParent(anchorId, id)`.
3. `'sibling'`:
   1. `P = parentsOf(anchor)`, `missing = 2 − P.length`.
   2. `(placeholderIds ?? []).length < missing` → `invalid-schema`.
   3. For each of the first `missing` ids: already a person, equal to `id`, or seen before → `duplicate-id`.
   4. Sexes: one parent → `opposite(P[0].sex)`; none → `'male'`, `'female'`.
   5. For each placeholder: `addPerson(phId, { name: PLACEHOLDER_NAMES[sex], sex, living: false, placeholder: true })`, then `attachParent(phId, anchorId)`.
   6. `addPerson(id, person)` (its `duplicate-id` or `invalid-schema` passes through).
   7. For each `parentsOf(anchor)` (now 2): `attachParent(parent, id)`, errors passed through.
4. Any other `relation` value (outside the type) → `invalid-schema`.

### R5 kinshipOf (`kinship.ts`)

- `A(X)`: breadth-first search up the recorded parent links from X, never expanding a person at distance 12; the first visit gives the shortest distance.
- Unknown id → not-blood; equal ids → self.
- Walk `A(from)`; for every C also in `A(to)`, keep the pair with the smallest `u + d`, then smallest `u`. None → not-blood.
- Key from `(u, d)` exactly as the contract's list. `sibling` needs `parentsOf(from)` and `parentsOf(to)` to both have length 2 and the same members.
- Side (grandparent, aunt-uncle, cousin only): the set of common persons C with `A(from)[C] = u` and `A(to)[C] = d`; S = the parents p of `from` with `A(p)[C] = u − 1` for one of them. `|S| = 1` and sex `'male'` → `'father'`, `'female'` → `'mother'`; otherwise no `side` key.

### R6–R7 conditions (`conditions.ts`)

- `draftConditions(text)`: `t = text.trim()`; `''` → `[]`. Entries of `findTermsInText(t)`, de-duplicated by `entry.term`, as `'exact'` drafts. None → `lookupTerm(t)`: `'exact'`/`'fuzzy'` → one draft with that entry; else one `'unknown'` draft. The draft holds the glossary's own (frozen) entry object.
- `conditionFromDraft(draft, extra)`: `{ originalText, certainty }` + the ages that are defined + (only for `'exact'`) `modernTerm`, `category`, `heritability` from the entry.

### R8–R10 certificate people (`certificate-people.ts`)

- `parseSex`: `s = lettersOnly(text)`; the two word lists; then `s.length >= 5 && levenshtein(s, 'female') <= 1` → female; else unknown.
- `certificatePeople(fields)`: exactly R9; years from `parseCertificateDate(...).year`, age from `parseAge(age).years`; nothing estimated.
- `proposeFromCertificate`: the people, the conditions for `causeOfDeath` then `contributoryCause`, and `matches` per role: people with `placeholder !== true`, normalized name `!== ''` and equal to the proposal's normalized name, ids sorted in plain string order.

### R11 applyCertificate (`apply.ts`)

Works on a local `family` value; the record is only built at the end.

1. `Object.hasOwn(record.sources, sourceId)` → `duplicate-id`.
2. Deceased:
   - `'new'`: `person' = { ...person, sourceIds: [...(person.sourceIds ?? []), sourceId] }`; with `link` → `addRelative({ anchorId, relation, id, person', placeholderIds })` (the key left out when undefined); else `addPerson(id, person')`.
   - `'existing'`: unknown → `unknown-person`; patch `{ living: false }` + `birthYear`/`deathYear`/`birthplace` where the person's is `undefined` and the certificate's is defined + `sex` when the person's is `'unknown'` and the certificate's is not + `sourceIds` with `sourceId` appended when missing; applied with `updatePerson`.
3. Conditions: a set of the deceased's condition ids; for each plan condition in order, an id already in the set → `duplicate-id`, else add it. Then `updatePerson(deceasedId, { conditions: [...existing, ...plan.map(c => ({ ...c, sourceId }))] })`, whose validation gives `invalid-schema`.
4. Father, then mother: `'new'` → `addPerson(id, { ...person, sourceIds: [...(person.sourceIds ?? []), sourceId] })`; `'existing'` → unknown → `unknown-person`, else append `sourceId` if missing; then `attachParent(id, deceasedId)`.
5. Source `{ id, kind: 'certificate', fileName, fields }` with `fields` copied key by key in `FIELD_KEYS` order (extra keys dropped). Return `{ version: 1, family, sources: { ...record.sources, [sourceId]: source } }`.

## Screens

### Navigation and status (U1, U9)

A `<nav aria-label>` under the title with three buttons; the current one has `aria-current="page"` and a filled style. Under it, a `role="status"` line shows "Loading your family record…", "Saving…", "Saved in this browser" or a save error. The app opens on "My family".

### My family (U2–U6, U10)

- **No me:** "Start with yourself": name (required), sex, birth year. Saves `addPerson(uuid, { name, sex, birthYear?, living: true })` and `setMe`.
- **With me:**
  1. "Your data" panel: the privacy sentence, "Export my family record", "Import a family record", "Delete everything".
  2. "Add a relative": relation select ("Parent", "Child", "Brother or sister"), "of" person select (default me), then `PersonFields`. A brother or sister gets two placeholder ids. Errors are shown with the plain-words message of their code.
  3. The people list in U3 order. Each card: name, kinship label, years ("born 1846 · died 1912", "living"), a "not recorded yet" note for placeholders, the conditions (original text, then "— modern term" when known), and the buttons "Edit details", "Delete", "Add a condition", and per condition "Edit" and "Remove". Cards of people who have died get the ghost accent and fade in like an old photograph (no motion with `prefers-reduced-motion`).
- **Edit:** `PersonFields` prefilled; Save → `updatePerson` with every field (undefined clears an optional one) and `placeholder: false` when the person was a placeholder.
- **Delete:** a confirmation naming the person; when `parentsOf` or `childrenOf` is not empty, it adds that the links to those people will be removed too. Then `removePerson`.
- **Condition form (U6):** the text, the draft notes live under it, the category picker (18 labels + "Not sure"), "Age when it started", "Age at death", how sure (default "Family memory"). The living reminder sits above a living person's conditions.

The U6 save rule (`condition-form.ts`): the glossary entry is the exact draft's entry chosen by the user (the first by default) or an accepted fuzzy entry. The category is pre-selected to that entry's category when the entry appears or is accepted, until the user picks a category themselves. `modernTerm` and `heritability` are saved only while the chosen category equals the entry's category.

### Certificate review (U7)

After a read, the reader shows "Add to my family". It builds `proposeFromCertificate(family, texts)` from the current field texts and opens the review below the button, moving focus to its heading.

- **Who died:** radio "Add as a new person" (fields prefilled from the proposal; "How are they related to your family?": relation + person, or "Not connected yet", which shows the not-connected sentence) or "Already in my family" (a person select with matches first, each labelled "Possible match"). Default: the first match if any, otherwise new.
- **Father and mother:** each a radio of "Add as a new person" (name, years, birthplace), "Already in my family" (matches first) and "Don't add", with the U7b default.
- **Causes:** one row per proposed condition: a checkbox (checked), the draft note (with "Yes, use this" for a fuzzy match), the category picker, and the age at death.
- **Save:** validates names, builds the `CertificatePlan` with `crypto.randomUUID()` ids (source, people, two placeholders for a brother or sister, conditions) and the image name, calls `applyCertificate`, commits, then switches to "My family" with "‹name› was added to your family record." On an error the review stays open and unchanged, with the plain-words message.

### Questions for your doctor (U8)

The not-advice sentence first. No me → the start hint with a button to "My family". Otherwise the ask-doctor findings in rule order (question, explanation, "Because of" list, certainty and reason, citation with link), then the reassurance sentence, then the "Not a family risk" section for R0. No findings → the "no questions yet" message.

## Error Handling

- Core: every expected problem is a `Result` error with a graph code; nothing throws for inputs of the declared types. Out-of-type inputs get a defensive answer (see C5, C15).
- Screens: each `GraphErrorCode` has a plain-words message in `familyRecordCopy.errors`. Form problems (blank name, a year that is not a whole number) are shown next to the form before any core call.
- Storage: a failed load because IndexedDB is unavailable shows a message and lets the user work without saving; a failed save shows "Could not save in this browser"; a stored record that fails `importRecord` shows the broken-record message with "Start over" (after a confirmation) and a download of the stored text, and is never deleted silently.
- Import: unreadable file or failing `importRecord` → the plain invalid-file message; nothing changes.

## Correctness Properties

*A property is a characteristic or behaviour that should hold true across all valid executions of a system: a formal statement about what the system should do. Properties are the bridge between human-readable requirements and machine-verifiable correctness guarantees.*

Random records for these properties come from `createRecord()` (with a me added) followed by a random sequence of operations: `addRelative` (any relation, any anchor, sometimes reused ids), `attachParent` (any two ids, including unknown ones), and `applyCertificate` with random plans (new or existing deceased, with or without a link, random father and mother choices, random conditions with some reused ids). Person names come from a small list so that matches happen; sexes, years and placeholders are random. A failed step leaves the record as it was, as the contract requires.

### Property 1: Export → import round trip (P1)

*For any* record built by a random sequence of `addRelative`, `attachParent` and `applyCertificate`, `importRecord(exportRecord(r))` is ok and its value deep-equals `r`.

**Validates: Requirements 1.2, 1.3, 1.12, 7.9**

### Property 2: Pure, and failures have no effect (P2)

*For any* deep-frozen inputs, no function of `src/core/record` throws or mutates its inputs (each input deep-equals a snapshot taken before the call). A failed call returns exactly `{ ok: false, error: { code, message } }` with a `GraphErrorCode`, and the record or family it was given is unchanged.

**Validates: Requirements 7.10, 8.2, 8.3**

### Property 3: Valid family and grounded sources (P3)

*For any* sequence of successful operations, `importFamily(exportFamily(record.family))` is ok and deep-equals `record.family`, every person's `sourceIds` entry names a source in `record.sources`, and every `condition.sourceId` does too.

**Validates: Requirements 2.4, 2.9, 3.10, 7.2, 7.6, 7.8, 7.9**

### Property 4: Kinship agrees with the coefficient (P4)

*For any* family and person a, `kinshipOf(f, a, a).key === 'self'`. *For any* random family of at most 10 people and any two people a and b, `kinshipOf(f, a, b).key === 'not-blood'` exactly when `relationshipCoefficient(f, a, b) === 0`. In addition, for any two people, `up` and `down` are both 0 for self and not-blood, and `up + down` is the same in both directions. (Swapping a and b does not always swap `up` and `down`: with pedigree collapse the tie-break "smallest u" can pick a different common person in each direction; see C11.)

**Validates: Requirements 4.1–4.5**

### Property 5: Drafts come from the glossary (P5)

*For any* text (random words mixed with glossary terms, variants, misspellings and whitespace), every draft from `draftConditions(text)` has `originalText === text.trim()`; every `'exact'` draft's entry is one that `findTermsInText(text.trim())` returns; `'exact'` entries have distinct terms; and `''` after trimming gives `[]`.

**Validates: Requirements 5.1–5.4**

### Property 6: Conditions only carry glossary data for exact matches (P6)

*For any* draft and extra, `conditionFromDraft` has `modernTerm`, `category` and `heritability` exactly when the draft is `'exact'`, equal to the entry's values, and never has a key whose value is `undefined`.

**Validates: Requirements 5.5, 5.6, 8.4**

## Testing Strategy

- **Framework:** Vitest and fast-check (existing dev dependencies; nothing new). The core tests run in Node.
- **Unit tests, one `describe` per rule:**
  - `serialize.test.ts`: R1 and R2, including every invalid case of R2 and an unused source.
  - `relatives.test.ts`: R3 and R4, including every rank, the id tie-break, the placeholder restore, error pass-through, and the sibling cases with 0, 1 and 2 parents.
  - `kinship.test.ts`: R5 for every key, the sibling/half-sibling rule, great-grand levels, every side case (father, mother, none for two parents or unknown sex), and the 12-generation limit.
  - `conditions.test.ts`: R6 and R7.
  - `certificate-people.test.ts`: R8, R9, R10, including the Kane 1912 fields.
  - `apply.test.ts`: R11, every step and every error.
- **Copy tests (`src/ui/family-record-copy.test.ts`):** the whole `kinshipLabel` table (all 12 keys × 3 sexes, both examples, G(n) up to great-great-great), the six required sentences, a message for every `GraphErrorCode`, and no banned phrase in any string of `familyRecordCopy`, calling every function with typical and odd arguments.
- **Screen helper tests:** the U3 order and the U6 save rule (`src/ui/family-view.test.ts`, `src/ui/condition-form.test.ts`).
- **Property tests (`record.property.test.ts`):** P1–P6, each tagged with the requirements it validates. P1 and P3 use 200 runs of up to 25 operations, P2 150, P4 400; P5 and P6 use fast-check's default 100 runs.
  - Operations refer to people mostly as "the n-th person now in the family" (resolved when they run) and sometimes by an id that may not exist, so links often meet real people and every error path is reached.
  - A seeded sanity test checks that the generators reach `ok` for all three operations, `duplicate-id`, `invalid-schema`, `too-many-parents`, `cycle` and `unknown-person`, at least one placeholder replacement, and families of 10 or more people.
  - The certificate field generator may produce null-prototype objects, so P1 also proves that `applyCertificate` copies the texts into a plain object.
  - Ids include `"__proto__"`. `"constructor"` is left out only because Vitest's `toStrictEqual` reads `a.constructor` to compare types, which an own `constructor` key confuses.
- **Browser check (`npm run preview`, Chrome driven over the DevTools protocol from a script outside the repo):** the contract's acceptance path 4.1–4.6, the network log (only same-origin requests), and a 375 px viewport. Results under "Verification".

## Contract issues found (rules kept exactly as written)

Each item says what the wording leaves open, and what the code does. Nothing here adds a rule; the choices only matter for inputs where two readings would differ.

- **C1 R4 sibling: which error comes first.** The contract lists "An existing `id` → `duplicate-id`" and "an invalid person → `invalid-schema`" as coming from `addPerson`, and puts `addPerson(id, person)` at step 2 of the sibling order. The checks on `placeholderIds` are stated before the order. The code follows that: it checks `placeholderIds` first. So an existing `id` with too few placeholder ids gives `invalid-schema`, and an invalid person with a reused placeholder id gives `duplicate-id`.
- **C2 R4 "different from `id`".** This check is only needed because the placeholders are checked (and added) before the new person. It is kept as written, so a placeholder id equal to `id` fails with `duplicate-id` even when `id` itself is new.
- **C3 R3 rank of a candidate that fits more than one line.** A placeholder of sex `'unknown'` with a new parent of sex `'unknown'` fits rank 0 (same sex), rank 1 and rank 2. The code takes the lowest fitting rank (0).
- **C4 R3 merge fills more than the placeholder flag.** `mergePeople` keeps the parent's fields but fills its missing optional fields (birth year, death year, birthplace) from the placeholder, and combines conditions and `sourceIds`. Step (c) only restores `placeholder`, so the other filled fields stay, as the wording says. Step (a) checks the parent's age against this child only, not against the placeholder's other children who get the parent through the merge.
- **C5 R11 `fields` and `fileName` are not checked.** R11 copies them into the new source, but R2 rejects a record whose source fields are not exactly the 12 string fields. For inputs of the declared types this cannot happen. For out-of-type input (a missing field, a non-string value, a non-string `fileName`), the code fails with `invalid-schema` at step 5, so it never returns a record that `importRecord` would reject. Extra keys in `plan.fields` are dropped: only the 12 `FIELD_KEYS` are copied.
- **C6 R11 `'new'` "appended" versus `'existing'` "if missing".** For a new person the source id is appended even if the given `person.sourceIds` already holds it (a duplicate entry, which the graph allows). For an existing person it is appended only if missing.
- **C7 R11 `link` on an existing deceased.** `CertificatePlan.deceased` allows `link` for both kinds, but R11 uses it only for `'new'`. For `'existing'` the link is ignored.
- **C8 R11 order of condition checks.** "A condition id already used … or used twice → `duplicate-id`. An invalid condition → `invalid-schema`." The code checks all ids first, then validates the conditions (through `updatePerson`). So a plan with an invalid condition before a repeated id gives `duplicate-id`.
- **C9 R11 "where the person has none".** Read as "the key is absent". A birthplace of `''` counts as entered. The screens never store an empty birthplace.
- **C10 R11 and placeholders.** An existing deceased that is a placeholder keeps its name and `placeholder: true`, because R11 never overwrites what is there. The review lists placeholders in the person picker, but the matches never include them (R10). After saving, the user can edit the placeholder.
- **C11 R5 ties between different shapes.** With pedigree collapse, two shapes can have the same `u + d` (for example a sibling (1, 1) and a grandparent (2, 0) of the same person). The rule's tie-break (smallest `u`) picks the sibling. Kept as written.
- **C12 R5 `A(p)` uses p's own 12-generation limit.** Since `u ≤ 12`, `u − 1 ≤ 11`, so the limit never hides a common person that `A(from)` found.
- **C13 R6 step 3 `'exact'`.** When `lookupTerm(t)` is exact, `findTermsInText(t)` has already found the same key, so this branch is unreachable with the current glossary. It is kept for literalness.
- **C14 R10 "not placeholders".** Read as `placeholder !== true`: a person with `placeholder: false` (a former placeholder whose details were saved) can be a match.
- **C15 Inputs outside the types.** `clean` and `parseSex` treat a non-string as `''`, and `addRelative` with a `relation` outside the three values fails with `invalid-schema`, so no function throws on bad input.
- **C16 U3 order.** "Ancestors first (by `down − up` ascending)" also groups aunts and uncles with parents (both −1), and puts brothers, sisters, cousins and people who are not blood relatives at 0 with me. Kept as written; ties go by name, then id.
- **C17 U7 file name.** The reader names a sample by its title (for example "Margaret W. Kane, 1912"), not by its file, and the Step 05 reader must not change. The record stores the name the reader has, which is the file name for a user's own image.
- **C18 U7a default.** The contract gives the default for the father and mother but not for who died. The review uses the same rule: the first match if there is one, otherwise a new person.
- **C19 Internals that are not public.** The graph's G6 normalizer and `MAX_GENERATIONS`, and the glossary's Levenshtein function, are not exported from their `index.ts`. They are re-stated in `src/core/record/` with the same definitions, so the other cores stay untouched.
- **C20 `kinshipLabel` outside `kinshipOf`'s range.** `G(n)` with a negative `n` (a hand-built kinship such as `{ key: 'grandparent', up: 1 }`) gives no prefix, and an unknown key gives "not a blood relative". `kinshipOf` never produces either.

## Decisions

- **D1 Reader view stays mounted.** It is mounted on the first visit to "Read a certificate" and then only hidden, so a read, its fixes and the loaded OCR engine survive a trip to "My family".
- **D2 Confirmations use a native `<dialog>`** (focus is moved into it, Esc cancels), rather than `window.confirm`, so the wording follows the copy and the page style.
- **D3 Several exact terms in one hand-typed condition.** All notes are shown. The first entry is used for the category and modern term, and the user can pick another with "Use this".
- **D4 A damaged stored record** can be downloaded as it is before "Start over", so nothing is lost even then.
- **D5 Saves are queued**, so the last change always wins, and the status shows "Saved in this browser" only after IndexedDB confirms it.

## Verification (2026-11-23)

- `npm run typecheck`, `npm run build` and `npm run validate:glossary` (135 entries) pass. `npm test -- --run`: 45 files, 749 tests (642 before this step).
- Browser, `npm run preview` in headless Chrome 1280 px (page is cross-origin isolated):
  1. Started with "Alex Fictional" (living reminder shown), then added a mother, a father, a maternal grandmother, a brother (both parents shared, so no placeholders) and the grandmother's sister. The last one created "Unknown father" and "Unknown mother" as the shared parents. Labels: "grandmother (mother's side)", "great-aunt (mother's side)", "great-grandfather (mother's side)".
  2. Conditions by hand: "Carcinoma of colon" (exact: category pre-selected, meaning, heritability and source shown), "sugar diabetes" (variant, exact), "sudden heart failure", "consumption". Also: "apoplexi" showed "Did you mean ‘apoplexy’? Please check." with no category until "Yes, use this", and "bowel trouble" showed "Unknown term — please check".
  3. Read the Kane sample. The 12 fields were the Step 05b values ("Koargane Buske", "Female", "March 15th 1832", …). After correcting the name, father, mother, birthplaces and cause as on the image, "Add to my family" opened the three-part review. Saved as "parent of Fictional Grandmother" with a new father and mother. She replaced "Unknown mother" and shows as "great-grandmother (mother's side)", with "John Kane" and "Not Known" as great-great-grandparents. The cause "Acute cardiac dilatation" was pre-categorised as heart failure.
  4. Questions page: the not-advice line first; R1, R5 and R6 with "Because of" (name, kinship, original text and modern term), certainty and reason, and citation with links (`target="_blank" rel="noopener noreferrer"`); the reassurance line; R0 under "Not a family risk".
  5. After a reload, all 10 people and their conditions were back. The IndexedDB row is `{ id: 'family', json }`, with one source and no image.
  6. "Export my family record" downloaded `family-record-2026-11-23.json`, equal to the stored record. "Delete everything" asked with the delete sentence, removed the `ancestors-warning` database and returned to the start form. An invalid file gave the plain error. Importing the exported file asked first ("10 people"), then the stored record equalled the file again.
- A second run covered more cases:
  - questions without a me, and with no findings;
  - required name and an invalid year;
  - editing "Unknown father" (stored with `placeholder: false`);
  - a parent-not-older error shown in plain words;
  - a delete confirmation naming the links, with focus on "Keep";
  - a damaged stored record: kept until "Start over" was confirmed.
- At 375 px, all three views (with the add-relative form, a condition form and the review open) have no horizontal scroll, every touch target is at least 44 px, and every visible input has a label.
- Network: 14 requests, all to the preview origin (app files, `samples.json`, the Kane image, the OCR worker and the two model files) plus one `blob:`. No console errors or exceptions.
