# Step 02 — family-graph: interface & acceptance criteria

> 中文说明：第 2 步"家谱关系"的接口和验收标准。Kiro 必须用 spec 流程（requirements → design → tasks）来做；做完由 Claude 读 diff、跑 Kiro 的测试，再跑一套 Kiro 看不到的验收测试。

Pure TypeScript in `src/core/graph/` (no React, no DOM/browser APIs, no new runtime dependencies). All functions are **pure and immutable**: they never mutate their inputs and return new objects.

## K — How Kiro must do it

| ID | Requirement |
|---|---|
| K1 | Use Kiro's **spec workflow** (feature spec, requirements-first). Spec files live in `.kiro/specs/family-graph/`: `requirements.md` (acceptance criteria in EARS form: "WHEN … THE SYSTEM SHALL …", "IF … THEN THE SYSTEM SHALL …"), `design.md` (must contain a **Correctness Properties** section), `tasks.md` (every task checked off when done). |
| K2 | Property-based tests with fast-check in `src/core/graph/*.property.test.ts`, covering at least: P1 degree symmetry, P2 no cycle can ever be created by any random sequence of operations, P3 export→import round trip, P4 removing a person leaves no dangling links, P5 inputs are never mutated. |
| K3 | Unit tests for every example row in G5. |
| K4 | Do not modify `.kiro/steering/`, `kickoff/`, or any `src/` folder other than `src/core/graph/` (and `src/core/sanity.test.ts` only if the placeholder export changes). |
| K5 | `npm run typecheck`, `npm test -- --run`, `npm run build` all pass. Do not commit. As the very last action create an empty file `STEP02_DONE` in the repo root. |

## Exact public API — export all of this from `src/core/graph/index.ts`

```ts
export type PersonId = string;
export type Sex = 'female' | 'male' | 'unknown';
export type Certainty = 'confirmed' | 'probable' | 'possible';
export type Heritability = 'may_run_in_families' | 'unclear' | 'not_a_family_risk';

export interface Condition {
  id: string;
  originalText: string;          // exactly as written on the record, e.g. "dropsy"
  modernTerm?: string;
  category?: string;
  heritability?: Heritability;
  ageAtDiagnosis?: number;
  ageAtDeath?: number;
  certainty: Certainty;
  sourceId?: string;
}

export interface Person {
  id: PersonId;
  name: string;
  sex: Sex;
  birthYear?: number;
  deathYear?: number;
  birthplace?: string;
  living: boolean;
  placeholder?: boolean;         // e.g. "unknown father" added so siblings can share both parents
  conditions: Condition[];
  sourceIds: string[];
}

export interface ParentLink { parentId: PersonId; childId: PersonId }

export interface Family {
  version: 1;
  meId: PersonId | null;
  people: Record<PersonId, Person>;
  parentLinks: ParentLink[];
}

export type GraphErrorCode =
  | 'unknown-person' | 'duplicate-id' | 'self-link' | 'duplicate-link'
  | 'too-many-parents' | 'cycle' | 'parent-not-older'
  | 'invalid-json' | 'invalid-schema';
export interface GraphError { code: GraphErrorCode; message: string }
export type Result<T> = { ok: true; value: T } | { ok: false; error: GraphError };

export type PersonInput =
  Omit<Person, 'id' | 'conditions' | 'sourceIds'> & Partial<Pick<Person, 'conditions' | 'sourceIds'>>;

export type Degree = 'self' | 1 | 2 | 3 | 'distant' | 'unrelated';

export function createFamily(): Family;
export function addPerson(family: Family, id: PersonId, input: PersonInput): Result<Family>;
export function updatePerson(family: Family, id: PersonId, patch: Partial<Omit<Person, 'id'>>): Result<Family>;
export function removePerson(family: Family, id: PersonId): Family;
export function setMe(family: Family, id: PersonId): Result<Family>;
export function addParentLink(family: Family, parentId: PersonId, childId: PersonId): Result<Family>;
export function removeParentLink(family: Family, parentId: PersonId, childId: PersonId): Family;
export function parentsOf(family: Family, id: PersonId): PersonId[];
export function childrenOf(family: Family, id: PersonId): PersonId[];
export function ancestorsOf(family: Family, id: PersonId): PersonId[];
export function relationshipCoefficient(family: Family, a: PersonId, b: PersonId): number;
export function relationshipDegree(family: Family, a: PersonId, b: PersonId): Degree;
export function findPossibleDuplicates(family: Family): Array<[PersonId, PersonId]>;
export function mergePeople(family: Family, keepId: PersonId, dropId: PersonId): Result<Family>;
export function exportFamily(family: Family): string;
export function importFamily(json: string): Result<Family>;
```

## G — Behaviour

**G1 People.** `createFamily()` returns `{ version: 1, meId: null, people: {}, parentLinks: [] }`. `addPerson` fails with `duplicate-id` if the id exists, `invalid-schema` if the id is empty or the trimmed name is empty; on success `conditions`/`sourceIds` default to `[]`. `updatePerson` fails with `unknown-person` for a missing id. `removePerson` with an unknown id returns an equal family; otherwise it removes the person, every link that mentions them, and sets `meId` to `null` if they were "me". `setMe` fails with `unknown-person` for a missing id.

**G2 Immutability.** No function mutates its arguments (tests deep-freeze inputs).

**G3 Parent links.** `addParentLink` fails with (each tested in isolation):
- `unknown-person` — either id missing
- `self-link` — `parentId === childId`
- `duplicate-link` — the link already exists
- `too-many-parents` — the child already has 2 parents
- `cycle` — the child is the parent or an ancestor of the parent
- `parent-not-older` — both birth years known and `parent.birthYear >= child.birthYear`

`removeParentLink` for a non-existent link returns an equal family. `parentsOf`, `childrenOf`, `ancestorsOf` return ids without duplicates (`ancestorsOf` excludes the person and returns `[]` for unknown ids).

**G4 Relationship coefficient** (Wright's path method over the recorded links): `r(a, a) = 1`. Otherwise, for every common ancestor C (counting `a` or `b` itself when one is an ancestor of the other), and every pair of upward paths a→C and b→C that share no person except C, add `(1/2)^(len(a→C) + len(b→C))`. Assume C is not inbred. Search at most 12 generations up. Unknown ids → 0.

**G5 Degree.** `a === b` → `'self'`; `r ≥ 0.5` → `1`; `r ≥ 0.25` → `2`; `r ≥ 0.125` → `3`; `r > 0` → `'distant'`; `r = 0` → `'unrelated'` (compare with a 1e-9 tolerance).

| Relationship (recorded links) | r | Degree |
|---|---|---|
| parent ↔ child | 0.5 | 1 |
| full siblings (share both parents) | 0.5 | 1 |
| half siblings (share one parent, other parents differ) | 0.25 | 2 |
| grandparent ↔ grandchild | 0.25 | 2 |
| aunt/uncle (full sibling of a parent) ↔ niece/nephew | 0.25 | 2 |
| first cousins (parents are full siblings) | 0.125 | 3 |
| great-grandparent ↔ great-grandchild | 0.125 | 3 |
| second cousins | 1/32 | `'distant'` |
| spouses / in-laws (no common ancestor) | 0 | `'unrelated'` |

Known limitation (documented, not a bug): siblings who share only one *recorded* parent come out as 2nd degree; the UI will add placeholder parents.

**G6 Possible duplicates.** Two different people are a candidate pair when their normalized names are equal (lower-case, Unicode diacritics removed, punctuation `.,'"-` removed, whitespace collapsed and trimmed) AND their birth years are compatible (either missing, or differ by ≤ 2) AND their birthplaces are compatible (either missing, or equal after the same normalization). Each pair appears once as `[smallerId, largerId]` (string order), and the list is sorted. Nothing is merged automatically.

**G7 Merge.** `mergePeople(keep, drop)`: `unknown-person` if either is missing; `self-link` if `keep === drop`. Every link that mentions `drop` now mentions `keep` (duplicates removed); keep's fields win, but missing optional fields are filled from drop; `conditions` and `sourceIds` are combined without duplicates (conditions by `id`); `meId` moves to `keep` if it was `drop`; `drop` is deleted. Fails with `too-many-parents` or `cycle` if the result would violate G3 (and the input family is unchanged).

**G8 Export / import.** `exportFamily` returns a JSON string. For every valid family `f`, `importFamily(exportFamily(f))` is `ok` and deep-equals `f`. `importFamily` fails with `invalid-json` for unparsable text and `invalid-schema` for: wrong `version`, missing/ill-typed fields, links to unknown people, a child with > 2 parents, duplicate links, cycles, or a `meId` that is not a person.

## Acceptance (Claude runs)
1. Spec files present and shaped as in K1; tasks all checked.
2. `npm run typecheck`, `npm test -- --run`, `npm run build` pass.
3. Claude's own hidden acceptance suite for G1–G8 passes against the exported API.
4. `git diff` shows changes only in `.kiro/specs/family-graph/` and `src/core/graph/` (plus the done marker).
