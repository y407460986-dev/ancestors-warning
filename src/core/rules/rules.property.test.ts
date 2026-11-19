// Property-based tests for the risk rules (design.md, "Correctness Properties" P1–P7). All data is fictional.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  addParentLink,
  addPerson,
  childrenOf,
  createFamily,
  parentsOf,
  relationshipDegree,
  setMe,
} from '../graph';
import type { Certainty, Condition, Degree, Family, Heritability, PersonId, PersonInput, Result, Sex } from '../graph';
import { CITATIONS, CONDITION_CATEGORIES, effectiveAgeBelow, evaluateRules } from './index';
import type { Finding, FindingCertainty } from './index';
import { REASSURANCE } from './copy';
import { bannedPhrasesIn } from './test-fixtures';

// ---------------------------------------------------------------------------
// Generators
// ---------------------------------------------------------------------------

// Names and record text full of banned phrases: they must never reach the generated text.
const NAMES = ['You Have Safe', 'Diagnosis Guaranteed', 'Ann 50% chance', 'You Will Get Byrne', 'Mary Smith'];
const ORIGINAL_TEXTS = ['dropsy', 'you have consumption', 'diagnosis: apoplexy', 'safe', 'you are at high risk'];
const SEXES: readonly Sex[] = ['female', 'male', 'unknown'];
const CERTAINTIES: readonly Certainty[] = ['confirmed', 'probable', 'possible'];
const HERITABILITIES: readonly Heritability[] = ['may_run_in_families', 'unclear', 'not_a_family_risk'];
const BOUNDARY_AGES = [30, 39, 40, 45, 48, 49, 50, 51, 54, 55, 59, 60, 64, 65, 70];

const ageArb = fc.option(fc.oneof(fc.constantFrom(...BOUNDARY_AGES), fc.integer({ min: 0, max: 100 })), {
  nil: undefined,
});

function conditionArb(categoryArb: fc.Arbitrary<string | undefined>): fc.Arbitrary<Condition> {
  return fc.record({
    id: fc.constantFrom('c1', 'c2', 'c3'),
    originalText: fc.constantFrom(...ORIGINAL_TEXTS),
    category: categoryArb,
    heritability: fc.option(fc.constantFrom(...HERITABILITIES), { nil: undefined }),
    ageAtDiagnosis: ageArb,
    ageAtDeath: ageArb,
    certainty: fc.constantFrom(...CERTAINTIES),
  });
}

// Mostly real categories, sometimes unknown strings or none (they must be ignored).
const anyCategoryArb: fc.Arbitrary<string | undefined> = fc.oneof(
  { weight: 8, arbitrary: fc.constantFrom<string>(...CONDITION_CATEGORIES) },
  { weight: 1, arbitrary: fc.constantFrom('cancer', 'heart', 'Colorectal-Cancer') },
  { weight: 1, arbitrary: fc.constant(undefined) },
);
const realCategoryArb: fc.Arbitrary<string | undefined> = fc.constantFrom<string>(...CONDITION_CATEGORIES);

function personArb(categoryArb: fc.Arbitrary<string | undefined>, minConditions: number): fc.Arbitrary<PersonInput> {
  return fc
    .record({
      name: fc.constantFrom(...NAMES),
      sex: fc.constantFrom(...SEXES),
      deathYear: fc.option(fc.oneof(fc.constantFrom(1923, 1949, 1950, 1951), fc.integer({ min: 1890, max: 2020 })), {
        nil: undefined,
      }),
      conditions: fc.uniqueArray(conditionArb(categoryArb), {
        selector: (condition) => condition.id,
        minLength: minConditions,
        maxLength: 2,
      }),
    })
    .map(({ deathYear, ...rest }) => ({
      ...rest,
      living: deathYear === undefined,
      ...(deathYear !== undefined ? { deathYear } : {}),
    }));
}

const anyPersonArb = personArb(anyCategoryArb, 0);
/** A person with at least one condition from CONDITION_CATEGORIES. */
const affectedPersonArb = personArb(realCategoryArb, 1);

function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
  return result.value;
}

const pid = (index: number): PersonId => `p${String(index).padStart(2, '0')}`;

/** Each person may have up to two parents chosen among earlier people, so the graph is always acyclic. */
const familyArb: fc.Arbitrary<Family> = fc
  .record({
    people: fc.array(
      fc.tuple(anyPersonArb, fc.option(fc.nat(), { nil: undefined }), fc.option(fc.nat(), { nil: undefined })),
      { minLength: 1, maxLength: 12 },
    ),
    me: fc.nat(),
  })
  .map(({ people, me }) => {
    let family = createFamily();
    people.forEach(([input], index) => {
      family = unwrap(addPerson(family, pid(index), input));
    });
    people.forEach(([, first, second], index) => {
      if (index === 0) return;
      const parents = new Set([first, second].filter((n): n is number => n !== undefined).map((n) => n % index));
      for (const parent of parents) family = unwrap(addParentLink(family, pid(parent), pid(index)));
    });
    return unwrap(setMe(family, pid(me % people.length)));
  });

// ---------------------------------------------------------------------------
// Independent helpers
// ---------------------------------------------------------------------------

function isBlood(degree: Degree): boolean {
  return degree === 1 || degree === 2 || degree === 3 || degree === 'distant';
}

function meOf(family: Family): PersonId {
  if (family.meId === null) throw new Error('generated family has no me');
  return family.meId;
}

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

function compareRelatives(a: Finding['relatives'][number], b: Finding['relatives'][number]): number {
  if (a.personId !== b.personId) return a.personId < b.personId ? -1 : 1;
  if (a.conditionId !== b.conditionId) return a.conditionId < b.conditionId ? -1 : 1;
  return 0;
}

/** The shared certainty definition, written out again so the test does not trust the implementation. */
function expectedCertainty(family: Family, finding: Finding): { certainty: FindingCertainty; old: boolean } {
  const certainties: Certainty[] = [];
  let old = false;
  for (const { personId, conditionId } of finding.relatives) {
    const person = family.people[personId];
    const condition = person?.conditions.find((c) => c.id === conditionId);
    if (person === undefined || condition === undefined) throw new Error(`unknown trigger ${personId}/${conditionId}`);
    certainties.push(condition.certainty);
    if (person.deathYear !== undefined && person.deathYear < 1950) old = true;
  }
  const base: FindingCertainty = certainties.includes('possible')
    ? 'low'
    : certainties.includes('probable')
      ? 'medium'
      : 'high';
  const lowered: FindingCertainty = base === 'high' ? 'medium' : 'low';
  return { certainty: old ? lowered : base, old };
}

// ---------------------------------------------------------------------------
// Properties
// ---------------------------------------------------------------------------

describe('risk-rules correctness properties', () => {
  it('the family generator exercises every rule (guards against vacuous properties)', () => {
    const fired = new Set(
      fc.sample(familyArb, { numRuns: 1000, seed: 20261119 }).flatMap((family) =>
        evaluateRules(family).map((finding) => finding.ruleId),
      ),
    );
    expect([...fired].sort()).toEqual(['R0', 'R1', 'R2', 'R3', 'R4', 'R5', 'R6']);
  });

  it('P1 monotonicity: adding an affected blood relative never removes a finding — Req 1.2, 3.2, 3.4, 4.2, 5.5, 6.1, 6.2, 7.1, 8.1, 9.1', () => {
    // The newcomer often copies an existing person's conditions (extending a pattern that is already there, e.g.
    // a third affected FDR) and is often attached right next to me, so patterns that already fire get extended.
    const newcomerArb = fc.record({
      person: affectedPersonArb,
      copyConditionsFrom: fc.option(fc.nat(), { nil: undefined }),
      attach: fc.constantFrom('child-of-me', 'parent-of-me', 'child-of-relative', 'parent-of-relative'),
      pick: fc.nat(),
    });
    fc.assert(
      fc.property(familyArb, newcomerArb, (family, { person, copyConditionsFrom, attach, pick }) => {
        const meId = meOf(family);
        const before = evaluateRules(family);
        const relatives = Object.keys(family.people).filter((id) => isBlood(relationshipDegree(family, meId, id)));

        let input = person;
        const donors = Object.values(family.people).filter((p) =>
          p.conditions.some((c) => (CONDITION_CATEGORIES as readonly string[]).includes(c.category ?? '')),
        );
        if (copyConditionsFrom !== undefined && donors.length > 0) {
          input = { ...person, conditions: donors[copyConditionsFrom % donors.length]!.conditions };
        }

        let next = unwrap(addPerson(family, 'zz-new', input));
        const choose = (ids: PersonId[]): PersonId | undefined => ids[pick % Math.max(ids.length, 1)];
        const parentOfMe = attach === 'parent-of-me' && parentsOf(next, meId).length < 2;
        const relativeChild = attach === 'child-of-relative' ? choose(relatives) : undefined;
        const relativeParent =
          attach === 'parent-of-relative' ? choose(relatives.filter((id) => parentsOf(next, id).length < 2)) : undefined;
        if (parentOfMe) next = unwrap(addParentLink(next, 'zz-new', meId));
        else if (relativeParent !== undefined) next = unwrap(addParentLink(next, 'zz-new', relativeParent));
        else next = unwrap(addParentLink(next, relativeChild ?? meId, 'zz-new'));
        fc.pre(isBlood(relationshipDegree(next, meId, 'zz-new')));

        const afterIds = new Set(evaluateRules(next).map((finding) => finding.ruleId));
        for (const finding of before) expect(afterIds.has(finding.ruleId)).toBe(true);
      }),
      { numRuns: 400 },
    );
  });

  it('P2 every finding has at least one real triggering relative and a complete citation — Req 1.5, 1.6, 11.1, 11.2', () => {
    fc.assert(
      fc.property(familyArb, (family) => {
        const meId = meOf(family);
        for (const finding of evaluateRules(family)) {
          expect(finding.relatives.length).toBeGreaterThanOrEqual(1);
          for (const relative of finding.relatives) {
            expect(Object.hasOwn(family.people, relative.personId)).toBe(true);
            const person = family.people[relative.personId];
            expect(person?.conditions.some((c) => c.id === relative.conditionId)).toBe(true);
            expect(relative.degree).toBe(relationshipDegree(family, meId, relative.personId));
          }
          const { title, organization, year, url, section } = finding.citation;
          for (const text of [title, organization, section]) expect(text.trim().length).toBeGreaterThan(0);
          expect(url.startsWith('https://')).toBe(true);
          expect(Number.isInteger(year)).toBe(true);
          expect(finding.citation).toEqual(CITATIONS[finding.ruleId]);
        }
      }),
    );
  });

  it('P3 no banned phrase in any generated text, even with banned words in names and records — Req 10.1, 10.3, 10.6', () => {
    fc.assert(
      fc.property(familyArb, (family) => {
        const findings = evaluateRules(family);
        expect(bannedPhrasesIn(findings)).toEqual([]);
        for (const finding of findings) {
          if (finding.kind === 'ask-doctor') expect(finding.explanation.endsWith(REASSURANCE)).toBe(true);
        }
      }),
    );
  });

  it('P4 spouses and in-laws never trigger anything — Req 1.9', () => {
    fc.assert(
      fc.property(
        familyArb,
        affectedPersonArb,
        affectedPersonArb,
        fc.boolean(),
        fc.nat(),
        (family, spouse, inLaw, recordAsOtherParent, pick) => {
          const meId = meOf(family);
          const before = evaluateRules(family);
          for (const finding of before) {
            for (const relative of finding.relatives) expect(relative.degree).not.toBe('unrelated');
          }

          let next = unwrap(addPerson(family, 'zz-spouse', spouse));
          next = unwrap(addPerson(next, 'zz-in-law', inLaw));
          next = unwrap(addParentLink(next, 'zz-in-law', 'zz-spouse'));
          const children = childrenOf(next, meId).filter((id) => parentsOf(next, id).length < 2);
          if (recordAsOtherParent && children.length > 0) {
            next = unwrap(addParentLink(next, 'zz-spouse', children[pick % children.length] as PersonId));
          }
          expect(relationshipDegree(next, meId, 'zz-spouse')).toBe('unrelated');
          expect(relationshipDegree(next, meId, 'zz-in-law')).toBe('unrelated');

          expect(evaluateRules(next)).toEqual(before);
        },
      ),
      { numRuns: 200 },
    );
  });

  it('P5 evaluateRules is deterministic and does not mutate its (deep-frozen) input — Req 1.12, 12.1', () => {
    fc.assert(
      fc.property(familyArb, (family) => {
        const snapshot = structuredClone(family);
        deepFreeze(family);
        const first = evaluateRules(family);
        const second = evaluateRules(family);
        expect(second).toEqual(first);
        expect(family).toEqual(snapshot);
      }),
    );
  });

  it('P6 output is ordered and shaped, and certainty follows the shared definition — Req 1.3, 1.4, 1.7, 1.8, 2.4–2.8', () => {
    fc.assert(
      fc.property(familyArb, (family) => {
        const findings = evaluateRules(family);
        for (let i = 1; i < findings.length; i++) {
          expect((findings[i - 1] as Finding).ruleId < (findings[i] as Finding).ruleId).toBe(true);
        }
        for (const finding of findings) {
          expect(finding.kind).toBe(finding.ruleId === 'R0' ? 'reassurance' : 'ask-doctor');
          if (finding.kind === 'ask-doctor') expect(finding.question.startsWith('Ask your doctor')).toBe(true);
          for (let i = 1; i < finding.relatives.length; i++) {
            expect(compareRelatives(finding.relatives[i - 1]!, finding.relatives[i]!)).toBe(-1);
          }
          const expected = expectedCertainty(family, finding);
          expect(finding.certainty).toBe(expected.certainty);
          expect(finding.certaintyReason.includes('1950')).toBe(expected.old);
        }
      }),
    );
  });

  it('P7 age boundary: an age equal to the limit is never below it, one year less always is — Req 2.1–2.3', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 120 }), ageArb, (limit, otherAge) => {
        const base: Condition = { id: 'c', originalText: 'x', certainty: 'confirmed' };
        // The age at diagnosis decides whenever it is recorded, whatever the age at death.
        const withDeath = otherAge === undefined ? {} : { ageAtDeath: otherAge };
        expect(effectiveAgeBelow({ ...base, ...withDeath, ageAtDiagnosis: limit }, limit)).toBe(false);
        expect(effectiveAgeBelow({ ...base, ...withDeath, ageAtDiagnosis: limit - 1 }, limit)).toBe(true);
        // Without it, the age at death decides.
        expect(effectiveAgeBelow({ ...base, ageAtDeath: limit }, limit)).toBe(false);
        expect(effectiveAgeBelow({ ...base, ageAtDeath: limit - 1 }, limit)).toBe(true);
        // With neither, never below.
        expect(effectiveAgeBelow(base, limit)).toBe(false);
      }),
    );
  });
});
