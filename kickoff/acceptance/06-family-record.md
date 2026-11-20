# Step 06 — family-record: interface & acceptance criteria

> 中文说明：第 6 步"家族记录"，目标是把整条路走通：
> - 用户先记下自己，再按"谁是谁的父母 / 孩子 / 兄弟姐妹"添加亲人，并给每个人记下得过的病：可以手打，也可以从老病名词典里认出来。
> - 读完一张死亡证明后，点"Add to my family"，把死者、父亲、母亲和死因存进家族记录。
> - "Questions for your doctor"页面用第 3 步的规则，列出要问医生的问题，附出处，并说明是哪些亲人引起的。
> - 所有数据只存在这个浏览器里（IndexedDB），可以导出、导入、一键删除。
> - 家族树图、打印页和示例家庭留到第 7 步。

## K — How Kiro must do it
| ID | Requirement |
|---|---|
| K1 | Kiro **spec workflow** → a new spec `.kiro/specs/family-record/` with `requirements.md` (EARS), `design.md` (with **Correctness Properties** and a "Contract issues found" section), `tasks.md` (all checked). |
| K2 | The logic is pure TypeScript in a new module `src/core/record/`: no React, DOM, `window`, `document`, `indexedDB`, `crypto` or Dexie imports. It may import from `src/core/graph`, `src/core/glossary`, `src/core/certificate` and `src/core/rules`. Storage lives in `src/storage/`, screens in `src/ui/`, and all new user-facing text in `src/content/family-record.ts`. |
| K3 | fast-check property tests for `src/core/record` (at least these): **P1** `importRecord(exportRecord(r))` is ok and deep-equals `r` for records built by random sequences of `addRelative`, `attachParent` and `applyCertificate`. **P2** No function mutates its inputs (deep-frozen), and a failed call returns `ok: false` without any other effect. **P3** After any sequence of successful operations the family still passes `importFamily(exportFamily(family))`, and every `sourceIds` entry and every `condition.sourceId` names a source in `record.sources`. **P4** `kinshipOf(f, a, a).key === 'self'`; for random families of at most 10 people, `kinshipOf(f, a, b).key === 'not-blood'` exactly when `relationshipCoefficient(f, a, b) === 0`. **P5** Every draft from `draftConditions(text)` has `originalText === text.trim()`, and every `'exact'` draft's entry is one that `findTermsInText(text.trim())` returns. |
| K4 | Unit tests for every rule R1–R11 below (one `describe` per rule), for `kinshipLabel` (the whole table in U3), and a test that no string in `familyRecordCopy` (including function results) contains any of `BANNED_PHRASES`. Keep `export const MODULE_NAME = 'core/record'` in `src/core/record/index.ts`. |
| K5 | **No new dependencies.** Use the existing `dexie` for storage. |
| K6 | Only touch: `.kiro/specs/family-record/`, `src/core/record/` (new), `src/storage/`, `src/ui/`, `src/content/family-record.ts` (new), `src/content/app-shell.ts`, `src/App.tsx`, `src/index.css`. Do **not** modify `.kiro/steering`, `.kiro/specs/` of other features, `kickoff/`, `eval/`, `public/`, `scripts/`, `src/core/graph`, `src/core/rules`, `src/core/glossary`, `src/core/certificate`, `src/ocr`, `src/data`, `src/content/certificate-reader.ts`, `package*.json`, `vite.config.ts`, `vercel.json`. Do not read or change `.claude/`. Do not commit. |
| K7 | `npm run typecheck`, `npm test -- --run`, `npm run build`, `npm run validate:glossary` pass. Last action: create an empty `STEP06_DONE` in the repo root. |

## Exact public API — export from `src/core/record/index.ts`

```ts
import type { Certainty, Condition, Family, PersonId, PersonInput, Result, Sex } from '../graph';
import type { FieldKey } from '../certificate';
import type { GlossaryEntry, LookupStatus } from '../glossary';

export type SourceId = string;

export interface CertificateSource {
  id: SourceId;
  kind: 'certificate';
  fileName: string;                  // '' when unknown. The image itself is never stored.
  fields: Record<FieldKey, string>;  // the 12 field texts exactly as the user confirmed them
}

export interface FamilyRecord {
  version: 1;
  family: Family;
  sources: Record<SourceId, CertificateSource>;
}

export const PLACEHOLDER_NAMES: Readonly<Record<Sex, string>>;
// = { male: 'Unknown father', female: 'Unknown mother', unknown: 'Unknown parent' }

export function createRecord(): FamilyRecord;
export function exportRecord(record: FamilyRecord): string;
export function importRecord(json: string): Result<FamilyRecord>;

export type Relation = 'parent' | 'child' | 'sibling';
export interface AddRelativeRequest {
  anchorId: PersonId;          // the person the new relative is related to
  relation: Relation;          // the new person is the anchor's parent / child / sibling
  id: PersonId;                // id of the new person
  person: PersonInput;
  placeholderIds?: PersonId[]; // ids for placeholder parents ('sibling' only), used in order
}
export function attachParent(family: Family, parentId: PersonId, childId: PersonId): Result<Family>;
export function addRelative(family: Family, request: AddRelativeRequest): Result<Family>;

export type KinshipKey =
  | 'self' | 'parent' | 'child' | 'sibling' | 'half-sibling' | 'grandparent' | 'grandchild'
  | 'aunt-uncle' | 'niece-nephew' | 'cousin' | 'other-blood' | 'not-blood';
export interface Kinship {
  key: KinshipKey;
  up: number;    // generations from `from` up to the closest common ancestor
  down: number;  // generations from that ancestor down to `to`
  side?: 'father' | 'mother';
}
export function kinshipOf(family: Family, fromId: PersonId, toId: PersonId): Kinship;

export interface ConditionDraft {
  originalText: string;
  status: LookupStatus;     // 'exact' | 'fuzzy' | 'unknown'
  entry?: GlossaryEntry;    // present for 'exact' and 'fuzzy'
}
export type NewCondition = Omit<Condition, 'id' | 'sourceId'>;
export function draftConditions(text: string): ConditionDraft[];
export function conditionFromDraft(
  draft: ConditionDraft,
  extra: { certainty: Certainty; ageAtDiagnosis?: number; ageAtDeath?: number },
): NewCondition;

export function parseSex(text: string): Sex;

export interface CertificatePeople {
  deceased: PersonInput;
  father: PersonInput | null;
  mother: PersonInput | null;
  ageAtDeath?: number;
}
export function certificatePeople(fields: Record<FieldKey, string>): CertificatePeople;

export type CauseField = 'causeOfDeath' | 'contributoryCause';
export interface CertificateProposal extends CertificatePeople {
  conditions: Array<{ field: CauseField; draft: ConditionDraft; condition: NewCondition }>;
  matches: { deceased: PersonId[]; father: PersonId[]; mother: PersonId[] };
}
export function proposeFromCertificate(family: Family, fields: Record<FieldKey, string>): CertificateProposal;

export type PersonChoice =
  | { kind: 'existing'; id: PersonId }
  | { kind: 'new'; id: PersonId; person: PersonInput };
export interface CertificatePlan {
  sourceId: SourceId;
  fileName: string;
  fields: Record<FieldKey, string>;
  deceased: PersonChoice & { link?: { anchorId: PersonId; relation: Relation; placeholderIds?: PersonId[] } };
  father: PersonChoice | null;  // null = do not record
  mother: PersonChoice | null;
  conditions: Array<NewCondition & { id: string }>;  // added to the deceased
}
export function applyCertificate(record: FamilyRecord, plan: CertificatePlan): Result<FamilyRecord>;

export const MODULE_NAME = 'core/record';
```

Errors use the graph's `Result` and `GraphError` codes. Every function is pure: it never mutates its inputs, and a failure returns `{ ok: false, error }` and nothing else. In the returned objects, a key whose value would be `undefined` is left out.

## Exact rules

**R1 createRecord.** `createRecord()` returns `{ version: 1, family: createFamily(), sources: {} }`.

**R2 Export / import.** `exportRecord` returns a JSON string. For every valid record `r`, `importRecord(exportRecord(r))` is ok and deep-equals `r`. `importRecord` fails:
- with `invalid-json` when the text does not parse;
- with `invalid-schema` when:
  - the value is not a plain object with exactly the keys `version`, `family` and `sources`, or `version !== 1`;
  - `importFamily(JSON.stringify(value.family))` fails;
  - `sources` is not a plain object (an array or `null` fails);
  - a source does not have exactly the keys `id`, `kind`, `fileName` and `fields`;
  - a source's `id` is not its key, `kind` is not `'certificate'`, or `fileName` is not a string;
  - a source's `fields` does not have exactly the 12 `FIELD_KEYS` as its keys, each with a string value;
  - a person's `sourceIds` entry, or a condition's `sourceId`, names a source that is not in `sources`.

  A source that nobody refers to is allowed.

**R3 attachParent(family, parentId, childId)** makes `parentId` a parent of `childId`:
1. Either id unknown → `unknown-person`. `parentId === childId` → `self-link`.
2. The link already exists → ok, with a family equal to the input.
3. The child has fewer than 2 parents → the result of `addParentLink` (its `cycle` and `parent-not-older` errors pass through).
4. The child has 2 parents → **replace a placeholder.** The candidates are the child's parents with `placeholder === true`. Rank each candidate:
   - 0 if its sex equals the new parent's sex;
   - 1 if its sex is `'unknown'`;
   - 2 if the new parent's sex is `'unknown'`.

   A candidate that fits none of these is not used. Take the lowest rank, then the smallest id (plain string order). If there is no candidate → `too-many-parents`. Otherwise:
   - (a) if both birth years are known and the parent's is not less than the child's → `parent-not-older`;
   - (b) `mergePeople(family, parentId, placeholderId)`, passing its errors through;
   - (c) give the merged person the parent's own original `placeholder` value back: remove the key if the parent did not have it.

   So "Unknown father" gives way to the real father, and the real father becomes the parent of every child the placeholder had.

**R4 addRelative(family, request).**
- Unknown `anchorId` → `unknown-person`. An existing `id` → `duplicate-id`. An invalid person → `invalid-schema`. (The last two come from `addPerson`.)
- `'parent'`: `addPerson(id, person)`, then `attachParent(id, anchorId)`.
- `'child'`: `addPerson(id, person)`, then `attachParent(anchorId, id)`.
- `'sibling'` (the new person gets both of the anchor's parents):
  - Let `P = parentsOf(anchorId)` and `missing = 2 − P.length`.
  - `placeholderIds` must hold at least `missing` ids, else `invalid-schema`. The first `missing` of them are used; each must be new, different from `id` and from each other, else `duplicate-id`.
  - Placeholder sex:
    - with one parent, the opposite of that parent's sex (`'male'` ↔ `'female'`, `'unknown'` stays `'unknown'`);
    - with no parents, the first is `'male'` and the second `'female'`.
  - Each placeholder is `{ name: PLACEHOLDER_NAMES[sex], sex, living: false, placeholder: true }`.
  - Order:
    1. add each placeholder and link it as a parent of the anchor;
    2. `addPerson(id, person)`;
    3. link each parent of the anchor (in `parentsOf` order, after step 1) to `id`.

  Errors from the links pass through (for example `parent-not-older`).

**R5 kinshipOf(family, from, to)** — how `to` is related to `from`:
- Either id unknown → `{ key: 'not-blood', up: 0, down: 0 }`. `from === to` → `{ key: 'self', up: 0, down: 0 }`.
- `A(X)` maps X itself (distance 0) and each ancestor of X to the length of the shortest upward path from X, counting only ancestors at most 12 generations up (the graph's `MAX_GENERATIONS`).
- If no person is in both `A(from)` and `A(to)` → `{ key: 'not-blood', up: 0, down: 0 }`.
- Otherwise, over the common persons C take `u = A(from)[C]` and `d = A(to)[C]`. Choose the pair with the smallest `u + d`, then the smallest `u`. The key:
  - `d = 0`: `u = 1` → `parent`; `u ≥ 2` → `grandparent`.
  - `u = 0`: `d = 1` → `child`; `d ≥ 2` → `grandchild`.
  - `u = 1, d = 1`:
    - `sibling` when both have exactly 2 recorded parents and they are the same two;
    - otherwise `half-sibling`.
  - `u ≥ 2, d = 1` → `aunt-uncle`.
  - `u = 1, d ≥ 2` → `niece-nephew`.
  - `u = 2, d = 2` → `cousin`.
  - anything else → `other-blood`.
- `up = u`, `down = d`.
- **Side** — only for `grandparent`, `aunt-uncle` and `cousin`:
  - Let S be the parents p of `from` for which some common C with `A(from)[C] = u` and `A(to)[C] = d` has an upward path from p of length `u − 1` (that is, `A(p)[C] = u − 1`).
  - If S has exactly one person, the side is `'father'` when that person's sex is `'male'` and `'mother'` when it is `'female'`.
  - Otherwise (two people, or sex `'unknown'`) leave `side` out.

**R6 draftConditions(text).**
1. Let `t = text.trim()`; `''` → `[]`.
2. Take the entries that `findTermsInText(t)` returns, without duplicates (same `term`), in order of first appearance. Each becomes `{ originalText: t, status: 'exact', entry }`.
3. If there are none: `r = lookupTerm(t)`. If `r.status` is `'exact'` or `'fuzzy'` → `[{ originalText: t, status: r.status, entry: r.entry }]`.
4. Otherwise → `[{ originalText: t, status: 'unknown' }]`.

**R7 conditionFromDraft(draft, extra)** returns `{ originalText, certainty }`, plus `ageAtDiagnosis` and `ageAtDeath` when they are given. Only when `status === 'exact'` does it also add `modernTerm: entry.modernMeaning[0]`, `category: entry.category` and `heritability: entry.heritability`. A fuzzy match fills nothing until the user accepts it (U6).

**R8 parseSex(text).**
- Let `s` be the text lower-cased, keeping only the letters `a`–`z`.
- `'female' | 'f' | 'fem' | 'woman'` → `'female'`.
- `'male' | 'm' | 'man'` → `'male'`.
- Otherwise, if `s` has at least 5 letters and its Levenshtein distance to `'female'` is at most 1 → `'female'`.
- Otherwise `'unknown'`.

**R9 certificatePeople(fields).** `clean(s)` trims and turns every run of whitespace into one space.
- `deceased`: `{ name: clean(fullName), sex: parseSex(sex), birthYear: parseCertificateDate(dateOfBirth).year, deathYear: parseCertificateDate(dateOfDeath).year, birthplace: clean(birthplace), living: false }`. Undefined years and an empty birthplace are left out.
- `father`: `null` when `clean(fatherName)` is `''`. Otherwise `{ name, sex: 'male', birthplace: clean(fatherBirthplace), living: false }`, leaving out an empty birthplace.
- `mother`: the same, from `motherMaidenName` and `motherBirthplace`, with `sex: 'female'`.
- `ageAtDeath`: `parseAge(age).years`, left out when undefined.

Nothing is estimated: no birth year from age, no title-casing, no guessed sex.

**R10 proposeFromCertificate(family, fields)** returns `certificatePeople(fields)` plus:
- `conditions`: for `'causeOfDeath'` and then `'contributoryCause'`, every draft of `draftConditions(fields[field])`, as `{ field, draft, condition: conditionFromDraft(draft, { certainty: 'confirmed', ageAtDeath }) }`. `ageAtDeath` is left out when unknown.
- `matches`: for each role, the ids of the people who meet all of these, in plain string order:
  - they are not placeholders;
  - their normalized name is not `''`;
  - their normalized name equals the normalized name of the proposed person.

  An empty list when the proposed person is `null`. Normalized as in the family-graph contract (G6): lower-case, diacritics removed, `.,'"-` removed, whitespace collapsed and trimmed.

**R11 applyCertificate(record, plan)** — all or nothing. In order:
1. `plan.sourceId` already in `record.sources` → `duplicate-id`.
2. **Deceased.**
   - `'new'`: its `person` with `plan.sourceId` appended to `sourceIds`. With `link`, add it through `addRelative({ anchorId, relation, id, person, placeholderIds })`; otherwise through `addPerson`.
   - `'existing'`: the id must exist (`unknown-person`). Patch it from `certificatePeople(plan.fields).deceased`:
     - `living: false`;
     - `birthYear`, `deathYear` and `birthplace` only where the person has none and the certificate gives one;
     - `sex` only when the person's is `'unknown'` and the certificate's is not;
     - append `plan.sourceId` to `sourceIds` if missing.

     Never overwrite what the user already entered.
3. **Conditions.** Append each of `plan.conditions` to the deceased in order, with `sourceId: plan.sourceId`. A condition id already used by the deceased, or used twice in the plan → `duplicate-id`. An invalid condition → `invalid-schema`.
4. **Father**, then **mother** (each `null` = skip):
   - `'new'`: `addPerson` with `plan.sourceId` appended to `sourceIds`.
   - `'existing'`: the id must exist; append `plan.sourceId` to its `sourceIds` if missing.
   - Then `attachParent(id, deceasedId)`.
5. Add `{ id: sourceId, kind: 'certificate', fileName, fields }` to `sources`.

## U — Screens (`src/ui/`, copy in `src/content/family-record.ts`)
| ID | Requirement |
|---|---|
| U1 | **Navigation.** A nav under the title with three buttons: "My family", "Read a certificate", "Questions for your doctor". The current one has `aria-current="page"`. The reader from Step 05 is the "Read a certificate" view and must keep working exactly as before. Open on "My family". |
| U2 | **Start.** With no "me", "My family" shows a "Start with yourself" form: name (required), sex, birth year (optional). It creates the person with `living: true` and calls `setMe`. "Questions for your doctor" without a "me" asks the user to start there. |
| U3 | **People list.** Every person, placeholders included, shows:<ul><li>the name;</li><li>`kinshipLabel(kinshipOf(family, meId, id), sex)`, e.g. "grandmother (mother's side)";</li><li>birth and death years, or "living";</li><li>their conditions (original text, and the modern meaning when known).</li></ul>Placeholders say they are not recorded yet and can be edited like anyone else; saving real details through the editor sets `placeholder: false`. Order: ancestors first (by `down − up` ascending), then name, then id. The label function is `familyRecordCopy.kinshipLabel(kinship: Kinship, sex: Sex): string`, exact as in the table below. |
| U4 | **Add a relative.** Pick a relation ("Parent", "Child", "Brother or sister") of a chosen person (default: me), then name (required), sex, birth year, death year or "still living", and birthplace. Uses `addRelative` with `crypto.randomUUID()` ids, plus two placeholder ids for a sibling. Every `GraphErrorCode` has a plain-words message in the copy. |
| U5 | **Edit and delete.** Edit every person field. Delete asks for confirmation. When the person links others, the confirmation says those links will be removed too. |
| U6 | **Conditions.** Add, edit and remove conditions for anyone. The user types what was written or remembered, and `draftConditions` is shown under the text as they type:<ul><li>`exact`: the modern meaning, the heritability in plain words, and the source;</li><li>`fuzzy`: "Did you mean ‘…’? Please check." with a "Yes, use this" button;</li><li>`unknown`: "Unknown term — please check".</li></ul>Category picker: plain-words labels for all 18 `ConditionCategory` values, plus "Not sure" (leaves `category` out). The glossary's category is pre-selected only for an exact match or an accepted fuzzy match. `heritability` and `modernTerm` are saved only while the chosen category equals that glossary entry's category. Other fields:<ul><li>"Age when it started" (`ageAtDiagnosis`);</li><li>"Age at death";</li><li>how sure: confirmed "On a record (certificate or doctor's letter)", probable "A doctor told the family", possible "Family memory". Default: possible.</li></ul>For a living person, show the living reminder above their conditions. |
| U7 | **Certificate → family.** After a read, the reader shows "Add to my family". It opens a review built from `proposeFromCertificate(family, the current field texts)`. Save:<ul><li>calls `applyCertificate` with `crypto.randomUUID()` ids and the image's file name;</li><li>stores the record;</li><li>switches to "My family" with a message naming the person.</li></ul>On an error, show it in plain words and keep everything as it was. The image is never stored. The review has three parts: who died, the father and mother, and the causes. |
| U7a | **Who died.** Either:<ul><li>the proposed new person, with editable name (required), sex, years and birthplace, and "How are they related to your family?": a relation and a person, or "Not connected yet", which shows the not-connected sentence; or</li><li>an existing person, with the matches listed first as "Possible match".</li></ul> |
| U7b | **Father and mother.** Each is one of "Add as a new person" (editable), "Already in my family" (a person picker, matches first) or "Don't add". The default is the first match if there is one, otherwise new when proposed, otherwise "Don't add". |
| U7c | **Causes.** Each proposed condition has a checkbox (checked by default), its glossary note and the category picker from U6. The age at death is shown. |
| U8 | **Questions for your doctor.** The not-advice line is at the top. Then the `evaluateRules(family)` results:<ul><li>The "Ask your doctor" findings, in rule order. Each shows:<ul><li>the question and the explanation;</li><li>"Because of": each relative's name, kinship label, and the condition's original text (and modern term);</li><li>the certainty and its reason;</li><li>the citation: title, organization, year, section, and a link with `target="_blank" rel="noopener noreferrer"`.</li></ul></li><li>When there is at least one such finding, the reassurance line.</li><li>R0 findings, in a separate "Not a family risk" section.</li><li>With no findings, a plain "no questions yet" message that says how to add relatives.</li></ul> |
| U9 | **Storage** (`src/storage/`). Dexie database `ancestors-warning`, table `records` (primary key `id`), one row `{ id: 'family', json: exportRecord(record) }`.<ul><li>Load on start, showing a loading message.</li><li>Save after every change, then show "Saved in this browser".</li><li>If the stored JSON fails `importRecord`, say so in plain words and offer "Start over"; never delete silently.</li></ul> |
| U10 | **Your data** (on "My family", easy to find).<ul><li>"Export my family record": downloads `family-record-YYYY-MM-DD.json` (local date), the output of `exportRecord`.</li><li>"Import a family record": file picker, then `importRecord`. An invalid file gets a plain error. A valid file asks before replacing the current record.</li><li>"Delete everything": asks with the delete sentence, deletes the database, and returns to the start form.</li></ul>Also show the privacy sentence. |
| U11 | **Required sentences** (exact, each as one string value somewhere in `familyRecordCopy`; the key names below are suggestions):<ul><li>`notAdvice`: "This is not medical advice. Bring these questions to a doctor."</li><li>`reassurance`: "Many people with a family history never get the disease, and screening can find problems early."</li><li>`livingReminder`: "This person is living. Ask their permission before you record their health information."</li><li>`notConnected`: "This person is not connected to you yet, so they do not count in the questions for your doctor."</li><li>`privacy`: "Your family record is saved only in this browser. It is never uploaded."</li><li>`deleteConfirm`: "Delete your whole family record from this browser? This cannot be undone. Export it first if you want a copy."</li></ul>`familyRecordCopy` is a plain object whose values are strings, string-returning functions, or nested objects of those. |
| U12 | No new network requests: the app still only loads its own files and the OCR files. Works at 375 px wide, 44 px touch targets, every input has a label, keyboard usable; follow the visual-style and medical-safety steering. |

### `kinshipLabel(kinship, sex)` — exact output

`G(n)` is `'great-'` repeated `n` times. When `side` is set, append `" (father's side)"` or `" (mother's side)"`, with an ASCII apostrophe.

| key | female | male | unknown |
|---|---|---|---|
| self | you | you | you |
| parent | mother | father | parent |
| child | daughter | son | child |
| sibling | sister | brother | sibling |
| half-sibling | half-sister | half-brother | half-sibling |
| grandparent | G(up−2) + grandmother | G(up−2) + grandfather | G(up−2) + grandparent |
| grandchild | G(down−2) + granddaughter | G(down−2) + grandson | G(down−2) + grandchild |
| aunt-uncle | G(up−2) + aunt | G(up−2) + uncle | G(up−2) + aunt or uncle |
| niece-nephew | G(down−2) + niece | G(down−2) + nephew | G(down−2) + niece or nephew |
| cousin | first cousin | first cousin | first cousin |
| other-blood | blood relative | blood relative | blood relative |
| not-blood | not a blood relative | not a blood relative | not a blood relative |

Examples: `{ key: 'grandparent', up: 3, down: 0, side: 'mother' }` with sex female → `"great-grandmother (mother's side)"`. `{ key: 'aunt-uncle', up: 2, down: 1, side: 'father' }` with sex male → `"uncle (father's side)"`.

## Acceptance (Claude runs)
1. Spec files present and shaped as in K1; the diff touches only the K6 paths (+ the done marker).
2. `npm run typecheck`, `npm test -- --run`, `npm run build`, `npm run validate:glossary` pass.
3. Claude's hidden suite passes. It contains exact tests for R1–R11 and `kinshipLabel`, plus a differential test against Claude's own reference implementation on random families, random relative additions and random certificate plans.
4. In a real browser (`npm run preview`), this whole path works:
   1. Start with yourself, then add parents, a grandparent and a sibling.
   2. Add conditions by hand, including a glossary term.
   3. Read the Kane sample and add it to the family as a great-grandmother, with her parents.
   4. See the questions page with citations and the triggering relatives.
   5. Reload: everything is still there.
   6. Export, delete everything, import the file back.

   Also: no new network requests, and the page works at 375 px.
