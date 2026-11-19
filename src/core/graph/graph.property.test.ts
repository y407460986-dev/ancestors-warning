// Property-based tests for the family graph (design.md, "Correctness Properties" P1–P7).
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  addParentLink,
  addPerson,
  ancestorsOf,
  childrenOf,
  createFamily,
  exportFamily,
  findPossibleDuplicates,
  importFamily,
  mergePeople,
  parentsOf,
  relationshipCoefficient,
  relationshipDegree,
  removeParentLink,
  removePerson,
  setMe,
  updatePerson,
} from './index';
import type {
  Certainty,
  Condition,
  Degree,
  Family,
  GraphErrorCode,
  Heritability,
  Person,
  PersonId,
  PersonInput,
  Result,
  Sex,
} from './index';
import { normalizeForMatch } from './duplicates';
import { deepFreeze } from './test-fixtures';

// ---------------------------------------------------------------------------
// Generators
// ---------------------------------------------------------------------------

// A small id pool makes links, collisions and duplicates frequent. Prototype names check own-property handling.
const ID_POOL: readonly PersonId[] = ['ada', 'ben', 'cleo', 'dov', 'eve', 'finn', 'gus', '__proto__', 'constructor'];
const ALL_IDS: readonly PersonId[] = [...ID_POOL, 'nobody', 'toString'];
const idArb = fc.constantFrom(...ID_POOL);
const anyIdArb = fc.constantFrom(...ALL_IDS);

const NAME_POOL = ['Mary Smith', 'mary  smith', 'MARY SMITH.', 'José Ruiz', 'Jose Ruiz', "John O'Neil", 'Ann'];
const PLACE_POOL = ['Ohio', 'ohio', 'Cork, Ireland', 'cork ireland'];
const SEXES: readonly Sex[] = ['female', 'male', 'unknown'];
const CERTAINTIES: readonly Certainty[] = ['confirmed', 'probable', 'possible'];
const HERITABILITIES: readonly Heritability[] = ['may_run_in_families', 'unclear', 'not_a_family_risk'];
const ERROR_CODES: readonly GraphErrorCode[] = [
  'unknown-person',
  'duplicate-id',
  'self-link',
  'duplicate-link',
  'too-many-parents',
  'cycle',
  'parent-not-older',
  'invalid-json',
  'invalid-schema',
];

const ageArb = fc.oneof(
  fc.integer({ min: 0, max: 110 }),
  fc.double({ min: 0, max: 110, noNaN: true }),
  fc.constant(-0),
);

const conditionArb: fc.Arbitrary<Condition> = fc.record(
  {
    id: fc.constantFrom('c1', 'c2', 'c3'),
    originalText: fc.constantFrom('dropsy', 'apoplexy', 'consumption', 'carcinoma of colon'),
    modernTerm: fc.constantFrom('heart failure', 'stroke', 'tuberculosis', 'colorectal cancer'),
    category: fc.constantFrom('heart', 'stroke', 'infection', 'cancer'),
    heritability: fc.constantFrom(...HERITABILITIES),
    ageAtDiagnosis: ageArb,
    ageAtDeath: ageArb,
    certainty: fc.constantFrom(...CERTAINTIES),
    sourceId: fc.constantFrom('s1', 's2'),
  },
  { requiredKeys: ['id', 'originalText', 'certainty'] },
);

const personInputArb: fc.Arbitrary<PersonInput> = fc.record(
  {
    name: fc.constantFrom(...NAME_POOL),
    sex: fc.constantFrom(...SEXES),
    living: fc.boolean(),
    birthYear: fc.integer({ min: 1850, max: 2020 }),
    deathYear: fc.integer({ min: 1850, max: 2025 }),
    birthplace: fc.constantFrom(...PLACE_POOL),
    placeholder: fc.boolean(),
    conditions: fc.array(conditionArb, { maxLength: 2 }),
    sourceIds: fc.array(fc.constantFrom('s1', 's2', 's3'), { maxLength: 2 }),
  },
  { requiredKeys: ['name', 'sex', 'living'] },
);

type Patch = Partial<Omit<Person, 'id'>>;

// Optional fields may be explicitly undefined, which clears them (design D1). A blank name must be rejected.
const patchArb: fc.Arbitrary<Patch> = fc.record(
  {
    name: fc.constantFrom(...NAME_POOL, '   '),
    sex: fc.constantFrom(...SEXES),
    living: fc.boolean(),
    birthYear: fc.option(fc.integer({ min: 1850, max: 2020 }), { nil: undefined }),
    deathYear: fc.option(fc.integer({ min: 1850, max: 2025 }), { nil: undefined }),
    birthplace: fc.option(fc.constantFrom(...PLACE_POOL), { nil: undefined }),
    placeholder: fc.option(fc.boolean(), { nil: undefined }),
    conditions: fc.array(conditionArb, { maxLength: 2 }),
    sourceIds: fc.array(fc.constantFrom('s1', 's2', 's3'), { maxLength: 2 }),
  },
  { requiredKeys: [] },
);

type Op =
  | { kind: 'addPerson'; id: PersonId; input: PersonInput }
  | { kind: 'updatePerson'; id: PersonId; patch: Patch }
  | { kind: 'removePerson'; id: PersonId }
  | { kind: 'setMe'; id: PersonId }
  | { kind: 'addParentLink'; parentId: PersonId; childId: PersonId }
  | { kind: 'removeParentLink'; parentId: PersonId; childId: PersonId }
  | { kind: 'mergePeople'; keepId: PersonId; dropId: PersonId };

const addPersonOpArb: fc.Arbitrary<Op> = fc.record({
  kind: fc.constant('addPerson' as const),
  id: idArb,
  input: personInputArb,
});

const opArb: fc.Arbitrary<Op> = fc.oneof(
  { weight: 4, arbitrary: addPersonOpArb },
  {
    weight: 2,
    arbitrary: fc.record({ kind: fc.constant('updatePerson' as const), id: anyIdArb, patch: patchArb }),
  },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant('removePerson' as const), id: anyIdArb }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant('setMe' as const), id: anyIdArb }) },
  {
    weight: 8,
    arbitrary: fc.record({ kind: fc.constant('addParentLink' as const), parentId: idArb, childId: idArb }),
  },
  {
    weight: 1,
    arbitrary: fc.record({ kind: fc.constant('removeParentLink' as const), parentId: idArb, childId: idArb }),
  },
  {
    weight: 1,
    arbitrary: fc.record({ kind: fc.constant('mergePeople' as const), keepId: idArb, dropId: idArb }),
  },
);

function run(family: Family, op: Op): Result<Family> {
  switch (op.kind) {
    case 'addPerson':
      return addPerson(family, op.id, op.input);
    case 'updatePerson':
      return updatePerson(family, op.id, op.patch);
    case 'removePerson':
      return { ok: true, value: removePerson(family, op.id) };
    case 'setMe':
      return setMe(family, op.id);
    case 'addParentLink':
      return addParentLink(family, op.parentId, op.childId);
    case 'removeParentLink':
      return { ok: true, value: removeParentLink(family, op.parentId, op.childId) };
    case 'mergePeople':
      return mergePeople(family, op.keepId, op.dropId);
  }
}

function applyAll(ops: readonly Op[]): Family {
  return ops.reduce((family, op) => {
    const result = run(family, op);
    return result.ok ? result.value : family;
  }, createFamily());
}

// Seed some people first so that later link operations have someone to connect.
// `size: 'max'` lets lengths spread over the whole range (fast-check's default "small" keeps arrays short).
const opsArb = fc
  .tuple(
    fc.array(addPersonOpArb, { maxLength: 9, size: 'max' }),
    fc.array(opArb, { maxLength: 40, size: 'max' }),
  )
  .map(([seed, ops]) => [...seed, ...ops]);
const familyArb = opsArb.map(applyAll);

// ---------------------------------------------------------------------------
// Independent checkers (deliberately not reusing the implementation)
// ---------------------------------------------------------------------------

/** True when some person is their own ancestor: strip people with no remaining parents until nothing changes. */
function hasCycle(family: Family): boolean {
  const remaining = new Set(Object.keys(family.people));
  let changed = true;
  while (changed) {
    changed = false;
    for (const id of [...remaining]) {
      const hasRemainingParent = family.parentLinks.some(
        (link) => link.childId === id && remaining.has(link.parentId),
      );
      if (!hasRemainingParent) {
        remaining.delete(id);
        changed = true;
      }
    }
  }
  return remaining.size > 0;
}

/** Violations of invariants I1–I6 from design.md (empty when the family is valid). */
function invariantViolations(family: Family): string[] {
  const problems: string[] = [];
  if (family.version !== 1) problems.push('version is not 1');
  for (const [key, person] of Object.entries(family.people)) {
    if (person.id !== key) problems.push(`I1: key ${key} holds id ${person.id}`);
  }

  const seen = new Set<string>();
  const parentCount = new Map<PersonId, number>();
  for (const { parentId, childId } of family.parentLinks) {
    if (!Object.hasOwn(family.people, parentId)) problems.push(`I2: unknown parent ${parentId}`);
    if (!Object.hasOwn(family.people, childId)) problems.push(`I2: unknown child ${childId}`);
    if (parentId === childId) problems.push(`I3: self-link ${parentId}`);
    const key = `${parentId}\u0000${childId}`;
    if (seen.has(key)) problems.push(`I3: duplicate link ${parentId}>${childId}`);
    seen.add(key);
    parentCount.set(childId, (parentCount.get(childId) ?? 0) + 1);
  }
  for (const [childId, count] of parentCount) {
    if (count > 2) problems.push(`I4: ${childId} has ${count} parents`);
  }
  if (hasCycle(family)) problems.push('I5: cycle');
  if (family.meId !== null && !Object.hasOwn(family.people, family.meId)) problems.push('I6: meId is not a person');
  return problems;
}

function expectValidFamily(family: Family): void {
  // One assertion per family keeps long property runs fast; the message lists every broken invariant.
  const problems = invariantViolations(family);
  if (problems.length > 0) expect(problems).toEqual([]);
}

function expectNoUndefined(value: unknown, path = 'family'): void {
  if (value === undefined) throw new Error(`${path} is undefined`);
  if (typeof value === 'object' && value !== null) {
    for (const [key, child] of Object.entries(value)) expectNoUndefined(child, `${path}.${key}`);
  }
}

/** G5 mapping, written out again here so the test does not trust the implementation's thresholds. */
function expectedDegree(r: number): Exclude<Degree, 'self'> {
  const eps = 1e-9;
  if (r >= 0.5 - eps) return 1;
  if (r >= 0.25 - eps) return 2;
  if (r >= 0.125 - eps) return 3;
  return r > eps ? 'distant' : 'unrelated';
}

function personOf(family: Family, id: PersonId): Person {
  if (!Object.hasOwn(family.people, id)) throw new Error(`missing person ${id}`);
  return family.people[id] as Person;
}

function isDuplicatePair(a: Person, b: Person): boolean {
  const yearsOk = a.birthYear === undefined || b.birthYear === undefined || Math.abs(a.birthYear - b.birthYear) <= 2;
  const placesOk =
    a.birthplace === undefined ||
    b.birthplace === undefined ||
    normalizeForMatch(a.birthplace) === normalizeForMatch(b.birthplace);
  return normalizeForMatch(a.name) === normalizeForMatch(b.name) && yearsOk && placesOk;
}

function comparePairs(x: readonly [string, string], y: readonly [string, string]): number {
  if (x[0] !== y[0]) return x[0] < y[0] ? -1 : 1;
  if (x[1] !== y[1]) return x[1] < y[1] ? -1 : 1;
  return 0;
}

// ---------------------------------------------------------------------------
// Properties
// ---------------------------------------------------------------------------

describe('family-graph correctness properties', () => {
  it('P1 degree symmetry: degree and coefficient are the same for (a, b) and (b, a) — Req 4.6, 5.9', () => {
    fc.assert(
      fc.property(familyArb, (family) => {
        for (const a of ALL_IDS) {
          for (const b of ALL_IDS) {
            expect(relationshipDegree(family, a, b)).toBe(relationshipDegree(family, b, a));
            expect(relationshipCoefficient(family, a, b)).toBe(relationshipCoefficient(family, b, a));
          }
        }
      }),
    );
  });

  it('P2 no sequence of operations can create a cycle or break any invariant — Req 3.1–3.7, 3.13, 7.8', () => {
    fc.assert(
      fc.property(fc.array(opArb, { minLength: 10, maxLength: 80, size: 'max' }), (ops) => {
        let family = createFamily();
        for (const op of ops) {
          const result = run(family, op);
          if (result.ok) {
            if (op.kind === 'addParentLink') {
              expect(result.value.parentLinks).toContainEqual({ parentId: op.parentId, childId: op.childId });
            }
            family = result.value;
          } else {
            if (!ERROR_CODES.includes(result.error.code)) expect(ERROR_CODES).toContain(result.error.code);
            if (result.error.code === 'cycle' && op.kind === 'addParentLink') {
              // Independent confirmation: adding the link really would close a loop.
              const forced = { ...family, parentLinks: [...family.parentLinks, op] };
              expect(hasCycle(forced)).toBe(true);
            }
          }
          expectValidFamily(family);
        }
      }),
      { numRuns: 300 },
    );
  });

  it('P3 export → import round trip returns a deep-equal family — Req 8.1, 8.2, 1.5', () => {
    fc.assert(
      fc.property(familyArb, (family) => {
        expectNoUndefined(family);
        const text = exportFamily(family);
        const imported = importFamily(text);
        expect(imported.ok).toBe(true);
        if (!imported.ok) return;
        expect(imported.value).toEqual(family);
        expectNoUndefined(imported.value);
        expect(exportFamily(imported.value)).toBe(text);
      }),
    );
  });

  it('P4 removing a person leaves no dangling links and nothing else changes — Req 1.9, 1.10, 1.11', () => {
    fc.assert(
      fc.property(familyArb, anyIdArb, (family, id) => {
        const after = removePerson(family, id);
        const mentions = (link: { parentId: PersonId; childId: PersonId }): boolean =>
          link.parentId === id || link.childId === id;

        expect(Object.hasOwn(after.people, id)).toBe(false);
        expect(after.parentLinks.some(mentions)).toBe(false);
        expect(after.meId).toBe(family.meId === id ? null : family.meId);
        expect(after.parentLinks).toEqual(family.parentLinks.filter((link) => !mentions(link)));
        const otherIds = Object.keys(family.people).filter((key) => key !== id);
        expect(Object.keys(after.people).sort()).toEqual(otherIds.sort());
        for (const key of otherIds) expect(personOf(after, key)).toEqual(personOf(family, key));
        expectValidFamily(after);
      }),
    );
  });

  it('P5 no public function mutates its (deep-frozen) inputs — Req 2.1, 2.3, 6.6', () => {
    const argsArb = fc.record({ a: anyIdArb, b: anyIdArb, input: personInputArb, patch: patchArb });
    fc.assert(
      fc.property(familyArb, argsArb, (family, { a, b, input, patch }) => {
        const snapshots = structuredClone({ family, input, patch });
        deepFreeze(family);
        deepFreeze(input);
        deepFreeze(patch);

        const calls: Array<() => unknown> = [
          () => addPerson(family, a, input),
          () => addPerson(family, 'newcomer', input),
          () => updatePerson(family, a, patch),
          () => removePerson(family, a),
          () => setMe(family, a),
          () => addParentLink(family, a, b),
          () => removeParentLink(family, a, b),
          () => parentsOf(family, a),
          () => childrenOf(family, a),
          () => ancestorsOf(family, a),
          () => relationshipCoefficient(family, a, b),
          () => relationshipDegree(family, a, b),
          () => findPossibleDuplicates(family),
          () => mergePeople(family, a, b),
          () => exportFamily(family),
          () => importFamily(exportFamily(family)),
        ];
        for (const call of calls) expect(call).not.toThrow();

        expect({ family, input, patch }).toEqual(snapshots);
      }),
    );
  });

  describe('P6 duplicate pairs — Req 6.1–6.5', () => {
    it('are canonical, sorted, sound and complete', () => {
      fc.assert(
        fc.property(familyArb, (family) => {
          const pairs = findPossibleDuplicates(family);
          for (const [x, y] of pairs) {
            expect(x < y).toBe(true);
            expect(isDuplicatePair(personOf(family, x), personOf(family, y))).toBe(true);
          }
          for (let i = 1; i < pairs.length; i++) {
            expect(comparePairs(pairs[i - 1] as [string, string], pairs[i] as [string, string])).toBe(-1);
          }

          const ids = Object.keys(family.people).sort((p, q) => (p < q ? -1 : p > q ? 1 : 0));
          const expected: Array<[string, string]> = [];
          for (let i = 0; i < ids.length; i++) {
            for (let j = i + 1; j < ids.length; j++) {
              const x = ids[i] as string;
              const y = ids[j] as string;
              if (isDuplicatePair(personOf(family, x), personOf(family, y))) expected.push([x, y]);
            }
          }
          expect(pairs).toEqual(expected.sort(comparePairs));
        }),
      );
    });

    it('do not depend on the order people were added in', () => {
      const peopleArb = fc.uniqueArray(fc.tuple(idArb, personInputArb), {
        selector: ([id]) => id,
        maxLength: ID_POOL.length,
      });
      fc.assert(
        fc.property(peopleArb, (people) => {
          const buildFrom = (list: ReadonlyArray<readonly [PersonId, PersonInput]>): Family =>
            list.reduce((family, [id, input]) => {
              const result = addPerson(family, id, input);
              return result.ok ? result.value : family;
            }, createFamily());
          expect(findPossibleDuplicates(buildFrom([...people].reverse()))).toEqual(
            findPossibleDuplicates(buildFrom(people)),
          );
        }),
      );
    });

    it('find a copy whose name differs only in case, diacritics, punctuation or spacing', () => {
      const variantArb = fc.record({
        name: fc.constantFrom('Mary Smith', 'John Byrne', 'Ann Lee', 'Peter Kane'),
        birthYear: fc.option(fc.integer({ min: 1850, max: 2000 }), { nil: undefined }),
        birthplace: fc.option(fc.constantFrom('Cork Ireland', 'Ohio'), { nil: undefined }),
        upper: fc.boolean(),
        accents: fc.boolean(),
        punctuation: fc.constantFrom('', '.', ',', "'", '"', '-'),
        extraSpaces: fc.boolean(),
        yearDelta: fc.integer({ min: -2, max: 2 }),
        copyYear: fc.constantFrom('shifted', 'missing'),
        copyPlace: fc.constantFrom('same', 'restyled', 'missing'),
      });
      fc.assert(
        fc.property(variantArb, (v) => {
          let copyName: string = v.name;
          if (v.accents) copyName = copyName.replace('a', 'á').replace('e', 'e\u0301');
          copyName = copyName.replace(' ', `${v.punctuation} `);
          if (v.extraSpaces) copyName = `  ${copyName.replace(' ', ' \t  ')} `;
          if (v.upper) copyName = copyName.toUpperCase();

          const original: PersonInput = { name: v.name, sex: 'unknown', living: false };
          if (v.birthYear !== undefined) original.birthYear = v.birthYear;
          if (v.birthplace !== undefined) original.birthplace = v.birthplace;

          const copy: PersonInput = { name: copyName, sex: 'unknown', living: false };
          if (v.birthYear !== undefined && v.copyYear === 'shifted') copy.birthYear = v.birthYear + v.yearDelta;
          if (v.birthplace !== undefined && v.copyPlace === 'same') copy.birthplace = v.birthplace;
          if (v.birthplace !== undefined && v.copyPlace === 'restyled') {
            copy.birthplace = v.birthplace.toUpperCase().replace(' ', ', ');
          }

          let family = createFamily();
          for (const [id, person] of [['orig', original], ['copy', copy]] as const) {
            const result = addPerson(family, id, person);
            expect(result.ok).toBe(true);
            if (result.ok) family = result.value;
          }
          expect(findPossibleDuplicates(family)).toEqual([['copy', 'orig']]);
        }),
      );
    });
  });

  it('P7 degrees follow the coefficient, and every recorded parent/child pair is first degree — Req 4.2, 5.2–5.7', () => {
    fc.assert(
      fc.property(familyArb, (family) => {
        const ids = Object.keys(family.people);
        for (const a of ids) {
          for (const b of ids) {
            if (a === b) continue;
            const r = relationshipCoefficient(family, a, b);
            expect(r).toBeGreaterThanOrEqual(0);
            expect(relationshipDegree(family, a, b)).toBe(expectedDegree(r));
          }
        }
        for (const { parentId, childId } of family.parentLinks) {
          expect(relationshipDegree(family, parentId, childId)).toBe(1);
        }
      }),
    );
  });
});
