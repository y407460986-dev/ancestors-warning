# Design Document: family-graph

## Overview

`src/core/graph/` holds the family as plain, JSON-ready data and offers pure functions over it. Nothing is a class, nothing is mutated, and nothing throws for expected failures: operations that can fail return `Result<Family>` with a `GraphErrorCode`. The public API is exactly the one in the Step 02 contract (#[[file:kickoff/acceptance/02-family-graph.md]]), exported from `src/core/graph/index.ts`.

Design goals, in priority order:

1. **Correct by construction.** Every family returned by an operation is a valid family (Requirement 3.13), and `importFamily` accepts exactly the valid families. A single validator is shared by `addPerson`, `updatePerson`, `importFamily` and the invariant checks, so "what the API can build" and "what import accepts" cannot drift apart.
2. **Pure and immutable.** Inputs are never written to. Unchanged people and links are shared between the old and the new family (structural sharing), which is safe because nobody mutates.
3. **Private and portable.** No React, DOM, network or dependencies. Error messages name people by id only.

## Architecture

```mermaid
flowchart TD
  index[index.ts<br/>public API] --> people[people.ts<br/>create / add / update / remove / setMe]
  index --> links[links.ts<br/>parent links and traversal]
  index --> rel[relationship.ts<br/>coefficient and degree]
  index --> dup[duplicates.ts<br/>normalization and candidate pairs]
  index --> merge[merge.ts<br/>mergePeople]
  index --> ser[serialize.ts<br/>export / import]
  people --> validate[validate.ts<br/>person, condition and family checks]
  ser --> validate
  merge --> utils[graph-utils.ts<br/>own-property lookups, link maps, cycle check]
  links --> utils
  rel --> utils
  validate --> utils
  people --> utils
  dup --> utils
  all[every module] -.-> types[types.ts + result.ts]
```

| File | Contents |
|---|---|
| `types.ts` | All public types, copied exactly from the contract. |
| `result.ts` | `ok(value)` and `fail(code, message)` helpers. |
| `graph-utils.ts` | `hasPerson`/`getPerson` (own-property lookups), `linkKey`, `parentMap`, `childMap`, `uniqueLinks`, `isAcyclic` (Kahn's algorithm), `unique`, `quoteId`. |
| `validate.ts` | `checkCondition`, `checkPerson`, `checkFamily`. Each returns a canonical copy containing only schema fields and no `undefined` values, or a message. |
| `people.ts` | `createFamily`, `addPerson`, `updatePerson`, `removePerson`, `setMe`. |
| `links.ts` | `addParentLink`, `removeParentLink`, `parentsOf`, `childrenOf`, `ancestorsOf`. |
| `relationship.ts` | `relationshipCoefficient`, `relationshipDegree`, internal `degreeForCoefficient`, `MAX_GENERATIONS = 12`. |
| `duplicates.ts` | `findPossibleDuplicates`, internal `normalizeForMatch`. |
| `merge.ts` | `mergePeople`. |
| `serialize.ts` | `exportFamily`, `importFamily`. |
| `index.ts` | Re-exports the public API (plus the existing `MODULE_NAME` placeholder constant used by `src/core/sanity.test.ts`). |

## Components and Interfaces

The public signatures are fixed by the contract:

```ts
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

## Data Models

The types (`Person`, `Condition`, `ParentLink`, `Family`, `GraphError`, `Result`, `PersonInput`, `Degree`, …) are exactly those in the contract.

### Field rules (shared validator)

| Field | Rule |
|---|---|
| `Person.id` | non-empty string, equal to its key in `people` |
| `Person.name` | string, not empty after trimming (stored as given, not trimmed) |
| `Person.sex` | `'female' \| 'male' \| 'unknown'` |
| `Person.living`, `Person.placeholder?` | boolean |
| `Person.birthYear?`, `Person.deathYear?` | integer |
| `Person.birthplace?` | string |
| `Person.conditions` | array of valid `Condition` |
| `Person.sourceIds` | array of strings |
| `Condition.id` | non-empty string |
| `Condition.originalText` | string |
| `Condition.certainty` | `'confirmed' \| 'probable' \| 'possible'` |
| `Condition.heritability?` | `'may_run_in_families' \| 'unclear' \| 'not_a_family_risk'` |
| `Condition.modernTerm?`, `category?`, `sourceId?` | string |
| `Condition.ageAtDiagnosis?`, `ageAtDeath?` | finite number ≥ 0 |

Optional fields are either absent or hold a value of the right type. The validator drops `undefined` values and unknown keys, so stored records never contain `undefined` and always survive a JSON round trip unchanged.

### Family invariants (Requirement 3.13)

- **I1** every key in `people` equals the person's `id`;
- **I2** every link's `parentId` and `childId` are people in the family;
- **I3** no self-links and no duplicate links;
- **I4** each child has at most two parents;
- **I5** no cycles: nobody is their own ancestor;
- **I6** `meId` is `null` or a person in the family.

`parent-not-older` is **not** an invariant. It is checked only when a link is added, because `updatePerson` may later change birth years (Requirement 8.11).

### Person ids as plain data

`people` is an ordinary object (so that `createFamily()` deep-equals `{ …, people: {} }`). To make ids such as `__proto__` or `constructor` safe:

- existence checks use `Object.hasOwn(family.people, id)`, never `id in people` or `people[id] !== undefined`;
- new `people` objects are built with computed keys in object literals (`{ ...people, [id]: person }`) or `Object.fromEntries`. Both create own data properties and never trigger the `__proto__` setter.

## Algorithms

### People (`people.ts`)

- `addPerson`: check `duplicate-id` first. Then build `{ ...input, id, conditions: input.conditions ?? [], sourceIds: input.sourceIds ?? [] }` and run it through `checkPerson`; any failure (empty id, blank name, ill-typed field) is `invalid-schema`.
- `updatePerson`: `unknown-person` if missing. Copy the current person and apply each schema key present in the patch, ignoring `id`. A patch value of `undefined` deletes an optional field and is ignored for a required field. Then run the result through `checkPerson` (`invalid-schema` on failure).
- `removePerson`: return the input unchanged for an unknown id. Otherwise drop the person, every link that mentions them, and clear `meId` if it pointed to them.

### Parent links (`links.ts`)

`addParentLink` runs its checks in the order the contract lists them, and the first failure wins:

1. `unknown-person`: either id is missing;
2. `self-link`: `parentId === childId`;
3. `duplicate-link`: the same `{ parentId, childId }` already exists;
4. `too-many-parents`: `parentsOf(child).length >= 2`;
5. `cycle`: `childId` is in `ancestorsOf(parentId)`, so the new link would close a loop;
6. `parent-not-older`: both birth years are known and `parent.birthYear >= child.birthYear`.

On success the link is appended, so `parentLinks` keeps insertion order. `parentsOf` and `childrenOf` scan the links in order and de-duplicate. `ancestorsOf` is an iterative breadth-first search over a child→parents map, with a `seen` set that starts with the person. The result therefore excludes the person, contains no duplicates, lists nearer generations first, and terminates even on malformed input.

### Cycle check for whole link sets (`graph-utils.ts`)

`mergePeople` and `importFamily` must check a whole link set, not one new link. `isAcyclic(links)` uses Kahn's algorithm: count each node's parents, repeatedly remove nodes that have no remaining parents, and report a cycle if any node is left. It is iterative, so a very deep imported chain cannot overflow the call stack, and a self-link counts as a cycle.

### Relationship coefficient (`relationship.ts`)

This is Wright's path method over the recorded links (Requirement 4):

1. Return 0 if `a` or `b` is not in the family; return 1 if `a === b`.
2. Build the child→parents map once. For each of `a` and `b`, enumerate every upward path `[start, p1, …, pk]` with `k ≤ 12` by depth-first search, including the trivial path `[start]`, grouped by end person. A person already on the current path is never revisited.
3. For every end person C reached from both sides, and every pair of paths (pa from `a`, pb from `b`) that share no person except C, add `0.5 ** ((pa.length − 1) + (pb.length − 1))`.

The trivial path makes "one is an ancestor of the other" work: for a parent P of child K, C = P is reached by `[K, P]` and `[P]`, giving 1/2. Paths through a shared intermediate person are excluded by the disjointness test. For example, `[K, P, G]` and `[P, G]` share P, so grandparent G does not contribute to r(K, P) a second time. No `(1 + F_C)` factor is applied (Requirement 4.3).

All terms are powers of two with exponents ≤ 24. Their sums are exact in IEEE-754 doubles, so r(a, b) and r(b, a) are bit-for-bit equal even though the terms are added in a different order.

The cost is proportional to the number of path pairs. That is tiny for real pedigrees. It grows exponentially only with extreme repeated pedigree collapse (for example many generations of sibling unions), which family records do not contain. The 12-generation cap bounds it in all cases.

### Degree

`relationshipDegree` returns `'self'` when `a === b`. Otherwise it maps r with `EPS = 1e-9`: r ≥ 0.5 − EPS → 1; r ≥ 0.25 − EPS → 2; r ≥ 0.125 − EPS → 3; r > EPS → `'distant'`; else `'unrelated'`. The mapping lives in `degreeForCoefficient(r)` so that the tolerance can be unit-tested directly.

Note the order of the first checks: the coefficient checks "unknown id → 0" before "a === b → 1", while the degree checks `a === b → 'self'` first, as the contract states each rule.

### Possible duplicates (`duplicates.ts`)

`normalizeForMatch(text)` does: `toLowerCase()` → `normalize('NFD')` → remove combining marks (`/\p{M}/gu`) → remove `[.,'"-]` → collapse `\s+` to one space → `trim()`.

`findPossibleDuplicates` sorts people by id, groups them by normalized name, and inside each group tests every pair `i < j`:

- birth years compatible: either missing, or `|a − b| ≤ 2`;
- birthplaces compatible: either missing, or equal after normalization.

Because each group is sorted by id, every pair is already `[smallerId, largerId]`. The final list is sorted by first id, then second id, using plain string comparison (`<`, UTF-16 code-unit order, independent of locale). The function only reads the family.

### Merge (`merge.ts`)

1. `unknown-person` if either id is missing; `self-link` if `keepId === dropId`.
2. Rewrite every link, replacing `dropId` with `keepId`, and drop duplicates (first occurrence wins, so order is kept).
3. If any child now has more than two parents → `too-many-parents`.
4. If any rewritten link is a self-link (keep and drop were parent and child) or `isAcyclic` fails → `cycle`.
5. Build the merged person: start from a copy of `keep`; for each of `birthYear`, `deathYear`, `birthplace`, `placeholder` that `keep` lacks, copy `drop`'s value; `conditions` = keep's then drop's, unique by `id` (first wins); `sourceIds` = keep's then drop's, unique.
6. Remove `drop` from `people`, store the merged person under `keepId`, move `meId` from `dropId` to `keepId`.

Every check runs before anything is built, so a failure returns only the error.

### Export / import (`serialize.ts`)

`exportFamily` is `JSON.stringify(family, null, 2)`: readable for a user who opens the file, and lossless because stored records contain no `undefined`, `NaN` or `Infinity`.

`importFamily`:

1. `JSON.parse` inside `try`; any exception → `invalid-json`.
2. `checkFamily(data)`. On failure → `invalid-schema` with a message naming the failing path (for example `people["p1"].birthYear`):
   - root is an object with `version === 1` and an own `meId` that is `null` or a string;
   - `people` is an object; each entry passes `checkPerson` and its `id` equals its key;
   - `parentLinks` is an array of objects with string `parentId` and `childId`, both in `people`, no self-link, no duplicate, at most two parents per child;
   - `isAcyclic(parentLinks)`;
   - `meId` is `null` or in `people`.
3. Return the canonical family built from the checked parts. Unknown extra fields are dropped (Requirement 8.12). Parent age is not checked (Requirement 8.11).

## Error Handling

| Code | Raised by |
|---|---|
| `unknown-person` | `updatePerson`, `setMe`, `addParentLink`, `mergePeople` |
| `duplicate-id` | `addPerson` |
| `self-link` | `addParentLink`, `mergePeople` (keep = drop) |
| `duplicate-link` | `addParentLink` |
| `too-many-parents` | `addParentLink`, `mergePeople` |
| `cycle` | `addParentLink`, `mergePeople` |
| `parent-not-older` | `addParentLink` |
| `invalid-json` | `importFamily` |
| `invalid-schema` | `addPerson`, `updatePerson`, `importFamily` |

- Expected failures never throw. `removePerson` and `removeParentLink` cannot fail and return `Family` directly.
- `message` is plain English for developers and logs. It names people by quoted id only, never by name, dates or conditions (Requirement 9.3). The UI must map `code` to user-facing copy in `src/content/` instead of showing `message`.
- The UI should use generated ids (not names) as person ids, so ids in messages carry no personal data.

## Correctness Properties

*A property is a characteristic or behaviour that should hold true across all valid executions of a system: a formal statement about what the system should do. Properties are the bridge between human-readable requirements and machine-verifiable correctness guarantees.*

Families for these properties are generated by applying a random sequence of public operations (`addPerson`, `updatePerson`, `removePerson`, `setMe`, `addParentLink`, `removeParentLink`, `mergePeople`) to `createFamily()`. Failed operations are skipped. The ids come from a small pool that includes `__proto__` and `constructor`, so links, collisions and duplicates are frequent.

### Property 1: Degree symmetry (P1)

*For any* generated family and *any* two ids `a` and `b` (in the family or not), `relationshipDegree(f, a, b) === relationshipDegree(f, b, a)` and `relationshipCoefficient(f, a, b) === relationshipCoefficient(f, b, a)`.

**Validates: Requirements 4.6, 5.9**

### Property 2: No operation sequence can break the invariants (P2)

*For any* sequence of operations, the family after every step satisfies invariants I1–I6. In particular it has no cycle, which is checked with an independent cycle detector in the test. Every failed operation returns `ok: false` with one of the contract's error codes.

**Validates: Requirements 3.1–3.7, 3.13, 7.8**

### Property 3: Export → import round trip (P3)

*For any* generated family `f`, `importFamily(exportFamily(f))` is ok and its value deep-equals `f`. Also, `f` contains no `undefined` values (so the equality is exact, not "equal ignoring undefined"), and exporting the imported family gives the identical string.

**Validates: Requirements 8.1, 8.2, 1.5**

### Property 4: Removing a person leaves no dangling links (P4)

*For any* generated family and *any* id, after `removePerson`: the id is not in `people`, no link mentions it, `meId` is not it, every other person is unchanged, and every link that did not mention it is still present in the same order.

**Validates: Requirements 1.9, 1.10, 1.11**

### Property 5: Inputs are never mutated (P5)

*For any* generated family (deep-frozen) and *any* arguments (deep-frozen person inputs and patches, ids in or out of the family), calling every public function neither throws nor changes the family, which still deep-equals a snapshot taken before the calls.

**Validates: Requirements 2.1, 2.3, 6.6**

### Property 6: Duplicate pairs are canonical, sound and order-independent (P6)

*For any* generated family, every pair `[x, y]` from `findPossibleDuplicates` has `x < y`, both are people in the family, and the pair meets the matching rule. The list is strictly sorted (so it has no repeats). The result is the same whatever order the people were added in. *For any* person, adding a copy whose name differs only in case, diacritics, the punctuation `. , ' " -` or spacing, whose birth year differs by at most 2, and whose birthplace is the same or missing, produces a pair with the original.

**Validates: Requirements 6.1–6.5**

### Property 7: Degrees follow the coefficient, and recorded parent/child pairs are first degree (P7)

*For any* generated family, for every pair of different people, `relationshipDegree` equals the G5 threshold mapping of `relationshipCoefficient` (computed independently in the test), and for every recorded link `relationshipDegree(f, parentId, childId) === 1`.

**Validates: Requirements 4.2, 5.2–5.7**

## Testing Strategy

- **Framework:** Vitest and fast-check (already dev dependencies; no new packages).
- **Unit tests** sit next to the code (`*.test.ts`) and import from the public `index.ts`:
  - `people.test.ts` (G1);
  - `links.test.ts` (G3);
  - `relationship.test.ts` (every G5 example row in both directions, plus `r(a, a)`, unknown ids, the 12-generation boundary, the tolerance, and the one-recorded-parent limitation);
  - `duplicates.test.ts` (G6);
  - `merge.test.ts` (G7);
  - `serialize.test.ts` (G8).
- **Shared test helpers** live in `test-fixtures.ts` (`build`, `input`, `unwrap`, `deepFreeze`). It is never imported by `index.ts`, so it is not part of the API or the app bundle.
- **Property tests** live in `graph.property.test.ts`, one `it` per property P1–P7, each named after its property and tagged with the requirements it validates. They use fast-check's default 100 runs. P2 uses 300 runs of 10–80 operations, because cycle attempts need longer sequences. The invariant checker collects every violation and makes one assertion per family, which keeps the suite at about 2 s.
- **Mutation check (done once by hand):** disabling the `cycle` check in `addParentLink` makes P2 fail with a shrunk two-person loop. Removing only links where the person is the parent makes P4 fail. So the properties detect these bugs.
- **Immutability** is tested by deep-freezing inputs (writes throw in ES-module strict mode) and comparing with a `structuredClone` snapshot.
- **Deep equality** in property tests uses `toEqual` plus an explicit "no `undefined` values" check. `toStrictEqual` cannot be used with the `constructor` id, because Vitest's type check reads `obj.constructor`, which is then a Person record.

## Decisions and open questions

- **D1 `updatePerson` with `undefined`.** An `undefined` patch value clears an optional field and is ignored for a required field. This gives the UI a way to delete a birth year without a separate API.
- **D2 Missing means absent.** An empty-string birthplace is a value, not "missing", in both duplicate matching and merging. The UI should omit empty optional fields instead of storing `''`.
- **D3 Parent age** is checked only by `addParentLink` (contract G3), not by `updatePerson`, `mergePeople` or `importFamily`.
- **D4 Extra JSON fields** are ignored on import, not rejected. They are dropped from the imported family.
- **D5 Merging a parent with their child** is reported as `cycle`. The rewritten link would be a self-link, which means someone would be their own ancestor.
- **D6 Merge error order** follows G3: `too-many-parents` is checked before `cycle`.
- **D7 Ages and years.** Years must be integers and ages finite numbers ≥ 0. Without this, `NaN` or `Infinity` would become `null` in JSON and break the round trip. The validator also stores `-0` as `0`, because JSON writes `-0` as `0` and deep equality tells the two apart. The P3 generator includes `-0` ages to check this.
- **D8 Canonical field order.** The validator and `mergePeople` write Person fields in the same order. Field order does not affect deep equality, but it keeps re-exported files identical byte for byte. P3 checks this, and it caught an early merge version that wrote fields in a different order.
- **Q1 (for the user) `placeholder` when merging.** The contract fills every missing optional field from `drop`. So merging a placeholder ("unknown father", `placeholder: true`) into a real person whose `placeholder` is unset marks the real person as a placeholder. This is implemented exactly as the contract states. The review-and-link UI should either set `placeholder: false` on real people or clear the flag after merging. Alternatively, the contract can be changed so that `placeholder` stays true only when both records are placeholders.
- **Q2 (for the user) typographic apostrophes.** Normalization removes exactly `. , ' " -` as specified. OCR and phone keyboards often produce `’` (U+2019), so "O’Brien" and "O'Brien" do not match yet. Adding `’ ‘ “ ”` to the set would be a one-line change if wanted.
