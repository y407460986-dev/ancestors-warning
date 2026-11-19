# Requirements Document

## Introduction

The family-graph feature is the pure TypeScript core in `src/core/graph/`. It stores the people in a family, the biological parent links between them and the conditions recorded for each person, and it answers "how closely are these two people related?". Later features build on it: review-and-link adds people from certificates, risk-rules asks for first-degree relatives, and the tree view draws the graph.

The module has no React, browser-API or third-party runtime imports, and it never sends data anywhere. Every function is pure and immutable.

The exact public API and behaviour are fixed by the Step 02 contract: #[[file:kickoff/acceptance/02-family-graph.md]]

## Glossary

- **THE SYSTEM**: the family-graph module in `src/core/graph/`, used through `src/core/graph/index.ts`.
- **Family**: `{ version: 1, meId, people, parentLinks }`. `people` maps each person id to its Person record.
- **Person**: one relative: id, name, sex, optional birth year, death year and birthplace, living flag, optional placeholder flag, conditions and source ids.
- **Placeholder**: a Person added only to stand in for an unknown parent (for example "unknown father"), so that siblings can share both parents.
- **Parent link**: `{ parentId, childId }`, meaning "parentId is a biological parent of childId".
- **Me**: the person whose relatives the user is asking about (`meId`).
- **Ancestor**: a parent, grandparent, great-grandparent, and so on, following parent links upward.
- **Relationship coefficient (r)**: Wright's coefficient of relationship, computed with the path method over the recorded links.
- **Degree**: `'self' | 1 | 2 | 3 | 'distant' | 'unrelated'`, derived from r.
- **Normalized text**: text lower-cased, with Unicode diacritics removed, the punctuation characters `. , ' " -` removed, and whitespace collapsed to single spaces and trimmed.
- **Missing field**: an optional field that is absent (or `undefined`).
- **Result**: `{ ok: true, value } | { ok: false, error: { code, message } }`. Operations that can fail return a Result and never throw.
- **Valid family**: a Family that satisfies every invariant in Requirement 3.13 and every field rule in Requirement 8.5; exactly the families `importFamily` accepts.

## Requirements

### Requirement 1: Family and people

**User Story:** As someone recording my family's history, I want to add, edit and remove relatives and mark which one is me, so that the family record matches what I know.

#### Acceptance Criteria

1. WHEN `createFamily` is called, THE SYSTEM SHALL return `{ version: 1, meId: null, people: {}, parentLinks: [] }`.
2. WHEN `addPerson` is called with an id that is not in the family and a valid input, THE SYSTEM SHALL return ok with a new family that contains the person under that id, with `conditions` and `sourceIds` set to `[]` when the input does not give them.
3. IF `addPerson` is called with an id that already exists in the family, THEN THE SYSTEM SHALL fail with `duplicate-id`.
4. IF `addPerson` is called with an empty id, or with a name that is empty after trimming, THEN THE SYSTEM SHALL fail with `invalid-schema`.
5. IF `addPerson` or `updatePerson` would produce a person with an ill-typed field (a person that `importFamily` would reject), THEN THE SYSTEM SHALL fail with `invalid-schema`.
6. WHEN `updatePerson` is called for an existing person, THE SYSTEM SHALL return ok with the fields in the patch replaced, every other field unchanged, and the id unchanged.
7. WHEN an `updatePerson` patch sets an optional field (`birthYear`, `deathYear`, `birthplace`, `placeholder`) to `undefined`, THE SYSTEM SHALL remove that field from the person; WHEN it sets a required field to `undefined`, THE SYSTEM SHALL keep the current value.
8. IF `updatePerson` is called with an id that is not in the family, THEN THE SYSTEM SHALL fail with `unknown-person`.
9. WHEN `removePerson` is called for an existing person, THE SYSTEM SHALL return a family without that person and without any parent link that mentions them.
10. WHEN `removePerson` removes the person who is "me", THE SYSTEM SHALL set `meId` to `null`.
11. WHEN `removePerson` is called with an id that is not in the family, THE SYSTEM SHALL return a family equal to the input.
12. WHEN `setMe` is called for an existing person, THE SYSTEM SHALL return ok with `meId` set to that id.
13. IF `setMe` is called with an id that is not in the family, THEN THE SYSTEM SHALL fail with `unknown-person`.
14. THE SYSTEM SHALL treat every person id as plain data, so that ids such as `__proto__`, `constructor` or `toString` behave like any other id.

### Requirement 2: Immutability

**User Story:** As a developer building the UI and the rules on top of the graph, I want every function to leave its inputs untouched, so that I can keep old versions (undo, comparisons) without defensive copies.

#### Acceptance Criteria

1. THE SYSTEM SHALL never mutate any argument passed to a public function, including deeply frozen families, person inputs and patches.
2. WHEN an operation changes the family, THE SYSTEM SHALL return a new Family object.
3. IF an operation fails, THEN THE SYSTEM SHALL return only the error and leave the input family unchanged.

### Requirement 3: Parent links

**User Story:** As a user linking the father's and mother's names on a certificate to people in my tree, I want impossible links to be refused with a clear reason, so that the family tree stays a real biological tree.

#### Acceptance Criteria

1. WHEN `addParentLink` is called and none of the checks in 3.2–3.7 fails, THE SYSTEM SHALL return ok with the link `{ parentId, childId }` added.
2. IF either `parentId` or `childId` is not in the family, THEN THE SYSTEM SHALL fail with `unknown-person`.
3. IF `parentId` equals `childId`, THEN THE SYSTEM SHALL fail with `self-link`.
4. IF the link already exists, THEN THE SYSTEM SHALL fail with `duplicate-link`.
5. IF the child already has two recorded parents, THEN THE SYSTEM SHALL fail with `too-many-parents`.
6. IF the child is an ancestor of the parent, THEN THE SYSTEM SHALL fail with `cycle`.
7. IF both birth years are known and the parent's birth year is greater than or equal to the child's, THEN THE SYSTEM SHALL fail with `parent-not-older`.
8. WHEN more than one of the checks in 3.2–3.7 fails, THE SYSTEM SHALL report the first failing check in the order 3.2, 3.3, 3.4, 3.5, 3.6, 3.7.
9. WHEN `removeParentLink` is called for a link that exists, THE SYSTEM SHALL return a family without that link.
10. WHEN `removeParentLink` is called for a link that does not exist, THE SYSTEM SHALL return a family equal to the input.
11. WHEN `parentsOf` or `childrenOf` is called, THE SYSTEM SHALL return the ids of the person's recorded parents or children, without duplicates, in the order the links were recorded, and `[]` for an unknown id.
12. WHEN `ancestorsOf` is called, THE SYSTEM SHALL return every ancestor of the person exactly once, nearest generations first, excluding the person, and `[]` for an unknown id.
13. THE SYSTEM SHALL keep every family it returns free of cycles (no person is their own ancestor), with at most two parents per child, no duplicate links, no self-links, only links between people in the family, and a `meId` that is `null` or a person in the family.

### Requirement 4: Relationship coefficient

**User Story:** As the risk-rules feature, I want a numeric measure of how closely two recorded people are related, so that "first-degree relative" means the same thing everywhere.

#### Acceptance Criteria

1. WHEN `relationshipCoefficient(family, a, a)` is called for a person in the family, THE SYSTEM SHALL return 1.
2. WHEN `a` and `b` are different people in the family, THE SYSTEM SHALL return the sum, over every common ancestor C (counting `a` or `b` itself when one is an ancestor of the other) and every pair of upward paths a→C and b→C that share no person except C, of `(1/2)^(len(a→C) + len(b→C))`, where len is the number of parent links in the path.
3. THE SYSTEM SHALL treat every common ancestor as not inbred (no `(1 + F_C)` factor).
4. THE SYSTEM SHALL follow upward paths of at most 12 parent links (generations) from `a` and at most 12 from `b`.
5. IF `a` or `b` is not in the family, THEN THE SYSTEM SHALL return 0.
6. THE SYSTEM SHALL return the same coefficient for `(a, b)` and `(b, a)`.

### Requirement 5: Relationship degree

**User Story:** As a user, I want relatives grouped as first, second or third degree, so that the questions for my doctor use the same terms as the clinical guidelines.

#### Acceptance Criteria

1. WHEN `relationshipDegree` is called with `a === b`, THE SYSTEM SHALL return `'self'`.
2. WHEN `a !== b` and r ≥ 0.5, THE SYSTEM SHALL return `1`.
3. WHEN `a !== b` and 0.25 ≤ r < 0.5, THE SYSTEM SHALL return `2`.
4. WHEN `a !== b` and 0.125 ≤ r < 0.25, THE SYSTEM SHALL return `3`.
5. WHEN `a !== b` and 0 < r < 0.125, THE SYSTEM SHALL return `'distant'`.
6. WHEN `a !== b` and r = 0, THE SYSTEM SHALL return `'unrelated'`.
7. THE SYSTEM SHALL make every comparison in 5.2–5.6 with a tolerance of 1e-9.
8. THE SYSTEM SHALL give these results for these recorded relationships:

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

9. THE SYSTEM SHALL return the same degree for `(a, b)` and `(b, a)`.
10. WHEN two siblings share only one recorded parent, THE SYSTEM SHALL report them as degree 2 (known limitation: the UI adds placeholder parents so full siblings share both parents).

### Requirement 6: Possible duplicates

**User Story:** As a user adding relatives from several certificates, I want to be told when two records may be the same person, so that I can decide whether to merge them.

#### Acceptance Criteria

1. WHEN `findPossibleDuplicates` is called, THE SYSTEM SHALL return every pair of different people whose normalized names are equal AND whose birth years are compatible AND whose birthplaces are compatible, and no other pair.
2. THE SYSTEM SHALL normalize text by lower-casing it, removing Unicode diacritics, removing the characters `. , ' " -`, collapsing runs of whitespace to one space and trimming.
3. THE SYSTEM SHALL treat two birth years as compatible WHEN either is missing or they differ by at most 2.
4. THE SYSTEM SHALL treat two birthplaces as compatible WHEN either is missing or they are equal after normalization.
5. THE SYSTEM SHALL list each pair once as `[smallerId, largerId]` in string order, and sort the list by the first id and then the second.
6. THE SYSTEM SHALL NOT merge or change any person while finding duplicates.

### Requirement 7: Merging two records

**User Story:** As a user who has confirmed that two records are the same person, I want to merge them, so that their links, conditions and sources end up on one person.

#### Acceptance Criteria

1. IF `keepId` or `dropId` is not in the family, THEN THE SYSTEM SHALL fail with `unknown-person`.
2. IF `keepId` equals `dropId`, THEN THE SYSTEM SHALL fail with `self-link`.
3. WHEN the merge succeeds, THE SYSTEM SHALL make every parent link that mentioned `dropId` mention `keepId` instead, and remove the duplicate links this creates.
4. WHEN the merge succeeds, THE SYSTEM SHALL keep every field of the kept person and fill each missing optional field (`birthYear`, `deathYear`, `birthplace`, `placeholder`) from the dropped person.
5. WHEN the merge succeeds, THE SYSTEM SHALL combine `conditions` (unique by condition `id`, the kept person's version first) and `sourceIds` (unique) of both people, the kept person's entries first.
6. WHEN the merge succeeds and `meId` was `dropId`, THE SYSTEM SHALL set `meId` to `keepId`.
7. WHEN the merge succeeds, THE SYSTEM SHALL delete the dropped person.
8. IF the merged links would give a child more than two parents, THEN THE SYSTEM SHALL fail with `too-many-parents`; otherwise IF they would make any person their own ancestor (including when `keepId` and `dropId` are parent and child), THEN THE SYSTEM SHALL fail with `cycle`. In both cases the input family is unchanged.

### Requirement 8: Export and import

**User Story:** As a user, I want to export my whole family to a JSON file and import it again, so that I own my data and can move it between browsers.

#### Acceptance Criteria

1. WHEN `exportFamily` is called, THE SYSTEM SHALL return a JSON string.
2. WHEN `importFamily(exportFamily(f))` is called for any valid family `f`, THE SYSTEM SHALL return ok with a family that deep-equals `f`.
3. IF the text is not parsable JSON, THEN THE SYSTEM SHALL fail with `invalid-json`.
4. IF `version` is not `1`, THEN THE SYSTEM SHALL fail with `invalid-schema`.
5. IF any field is missing or ill-typed (including an empty person id, a blank name, a person whose `id` differs from its key in `people`, a non-integer year, or a negative or non-finite age), THEN THE SYSTEM SHALL fail with `invalid-schema`.
6. IF a parent link mentions a person who is not in `people`, THEN THE SYSTEM SHALL fail with `invalid-schema`.
7. IF a child has more than two parents, THEN THE SYSTEM SHALL fail with `invalid-schema`.
8. IF the same parent link appears more than once, THEN THE SYSTEM SHALL fail with `invalid-schema`.
9. IF the parent links contain a cycle (including a self-link), THEN THE SYSTEM SHALL fail with `invalid-schema`.
10. IF `meId` is not `null` and not a person in `people`, THEN THE SYSTEM SHALL fail with `invalid-schema`.
11. THE SYSTEM SHALL NOT reject an import because a parent is not older than their child (that check applies only when a link is added, and `updatePerson` may later change birth years).
12. WHEN the JSON contains fields that the schema does not define, THE SYSTEM SHALL ignore them.

### Requirement 9: Module boundaries and privacy

**User Story:** As the project team, I want the graph core to be portable and private, so that it can be tested in Node and never leaks family health data.

#### Acceptance Criteria

1. THE SYSTEM SHALL be written in pure TypeScript, with no imports from React, browser APIs or any runtime dependency.
2. THE SYSTEM SHALL NOT send any data over the network.
3. THE SYSTEM SHALL identify people in error messages by id only, never by name, dates or health details, so that logged errors carry no personal health data.
