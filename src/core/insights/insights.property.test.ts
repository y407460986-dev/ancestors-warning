// Property-based tests for the insights (design.md, "Correctness Properties" 1–6, which cover the contract's Q1–Q5).
// All data is fictional.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { parentsOf, relationshipDegree } from '../graph';
import type { Condition, Family, Heritability, ParentLink, Person, PersonId } from '../graph';
import { lookupTerm } from '../glossary';
import { CONDITION_CATEGORIES, effectiveAgeBelow, evaluateRules } from '../rules';
import type { Finding } from '../rules';
import { comparePeople } from '../tree';
import {
  CONDITION_GROUPS,
  ELDER_QUESTION_KINDS,
  conditionGroup,
  doctorTimeline,
  elderQuestions,
  familyLetters,
  personGroups,
} from './index';
import type { ConditionGroup, ElderQuestion, FamilyLetter, TimelineEntry } from './index';
import { deepFreeze } from './test-fixtures';

const RUNS = 300;

// ---------------------------------------------------------------------------------------------------------------
// Generators. Ids from a pool (with "__proto__" and "toString"), names and birth years from small sets so that ties
// happen, up to two parents among the people before each person (so every family is valid and acyclic), and
// conditions whose ids are unique within each person (design.md C10).
// ---------------------------------------------------------------------------------------------------------------

const ID_POOL = [...'abcdefghijk'].concat(['__proto__', 'toString']);
const NAMES = ['Ann', 'ann', 'Bo', 'Émile', 'Unknown father'];
const ORIGINALS = [
  'Apoplexy',
  'Dropsy',
  'Dropsey',
  "Bright's disease",
  'Consumption',
  'Carcinoma',
  'Mystery fever',
  'you have safe diagnosis',
  '',
];
const HERITABILITIES: readonly Heritability[] = ['may_run_in_families', 'unclear', 'not_a_family_risk'];
const BOUNDARY_AGES = [0, 9, 10, 39, 49, 50, 59, 60, 61];

const ageArb = fc.option(
  fc.oneof(fc.constantFrom(...BOUNDARY_AGES), fc.integer({ min: 0, max: 100 }), fc.constantFrom(12.25, 49.5)),
  { nil: undefined },
);

const categoryArb: fc.Arbitrary<string | undefined> = fc.oneof(
  { weight: 8, arbitrary: fc.constantFrom<string>(...CONDITION_CATEGORIES) },
  { weight: 1, arbitrary: fc.constantFrom('Stroke', 'cancer', '__proto__') },
  { weight: 1, arbitrary: fc.constant(undefined) },
);

interface ConditionSpec {
  originalText: string;
  category: string | undefined;
  heritability: Heritability | undefined;
  ageAtDiagnosis: number | undefined;
  ageAtDeath: number | undefined;
  certainty: Condition['certainty'];
}

const conditionSpecArb: fc.Arbitrary<ConditionSpec> = fc.record({
  originalText: fc.constantFrom(...ORIGINALS),
  category: categoryArb,
  heritability: fc.option(fc.constantFrom(...HERITABILITIES), { nil: undefined }),
  ageAtDiagnosis: ageArb,
  ageAtDeath: ageArb,
  certainty: fc.constantFrom('confirmed', 'probable', 'possible'),
});

function makeCondition(id: string, spec: ConditionSpec): Condition {
  const c: Condition = { id, originalText: spec.originalText, certainty: spec.certainty };
  if (spec.category !== undefined) c.category = spec.category;
  if (spec.heritability !== undefined) c.heritability = spec.heritability;
  if (spec.ageAtDiagnosis !== undefined) c.ageAtDiagnosis = spec.ageAtDiagnosis;
  if (spec.ageAtDeath !== undefined) c.ageAtDeath = spec.ageAtDeath;
  return c;
}

interface PersonSpec {
  name: string;
  sex: Person['sex'];
  birthYear: number | undefined;
  living: boolean;
  placeholder: boolean | undefined;
  conditions: ConditionSpec[];
}

const personSpecArb: fc.Arbitrary<PersonSpec> = fc.record({
  name: fc.constantFrom(...NAMES),
  sex: fc.constantFrom('female', 'male', 'unknown'),
  birthYear: fc.option(fc.constantFrom(1950, 1951, 1990), { nil: undefined }),
  living: fc.boolean(),
  placeholder: fc.option(fc.boolean(), { nil: undefined }),
  conditions: fc.array(conditionSpecArb, { maxLength: 3 }),
});

function makePerson(id: PersonId, spec: PersonSpec): Person {
  const p: Person = {
    id,
    name: spec.name,
    sex: spec.sex,
    living: spec.living,
    // Ids like "c0" repeat across people on purpose; they are unique within each person.
    conditions: spec.conditions.map((c, i) => makeCondition(`c${i}`, c)),
    sourceIds: [],
  };
  if (spec.birthYear !== undefined) p.birthYear = spec.birthYear;
  if (spec.placeholder !== undefined) p.placeholder = spec.placeholder;
  return p;
}

const familyArb: fc.Arbitrary<Family> = fc
  .integer({ min: 0, max: 10 })
  .chain((n) =>
    fc.record({
      ids: fc.shuffledSubarray(ID_POOL, { minLength: n, maxLength: n }),
      specs: fc.array(personSpecArb, { minLength: n, maxLength: n }),
      parentPicks: fc.array(fc.array(fc.nat({ max: 99 }), { maxLength: 2 }), { minLength: n, maxLength: n }),
      me: fc.oneof(
        { weight: 8, arbitrary: fc.nat({ max: 99 }) },
        { weight: 1, arbitrary: fc.constant(null) },
        { weight: 1, arbitrary: fc.constant('ghost') },
      ),
    }),
  )
  .map(({ ids, specs, parentPicks, me }) => {
    const links: ParentLink[] = [];
    ids.forEach((childId, j) => {
      if (j === 0) return;
      for (const pick of new Set((parentPicks[j] as number[]).map((p) => p % j))) {
        links.push({ parentId: ids[pick] as PersonId, childId });
      }
    });
    const meId = me === null || me === 'ghost' ? me : ids.length === 0 ? null : (ids[me % ids.length] as PersonId);
    return {
      version: 1 as const,
      meId,
      people: Object.fromEntries(ids.map((id, i) => [id, makePerson(id, specs[i] as PersonSpec)])),
      parentLinks: links,
    };
  });

const yearArb = fc.oneof(fc.integer({ min: 1900, max: 2100 }), fc.constantFrom(2026, 2029, 2030));

// ---------------------------------------------------------------------------------------------------------------
// Independent helpers.
// ---------------------------------------------------------------------------------------------------------------

function meOf(family: Family): Person | null {
  return family.meId !== null && Object.hasOwn(family.people, family.meId) ? (family.people[family.meId] as Person) : null;
}

function plain(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function questionOrder(a: ElderQuestion, b: ElderQuestion): number {
  return (
    a.degree - b.degree ||
    ELDER_QUESTION_KINDS.indexOf(a.kind) - ELDER_QUESTION_KINDS.indexOf(b.kind) ||
    plain(a.personId, b.personId) ||
    plain(a.conditionId ?? '', b.conditionId ?? '')
  );
}

const DEGREE_ORDER: ReadonlyArray<FamilyLetter['degree']> = [1, 2, 3, 'distant'];

function letterOrder(family: Family, a: FamilyLetter, b: FamilyLetter): number {
  return (
    DEGREE_ORDER.indexOf(a.degree) - DEGREE_ORDER.indexOf(b.degree) ||
    comparePeople(family.people[a.recipientId] as Person, family.people[b.recipientId] as Person)
  );
}

const askOf = (findings: readonly Finding[]) => findings.filter((f) => f.kind === 'ask-doctor');
const reassuranceOf = (findings: readonly Finding[]) => findings.filter((f) => f.kind === 'reassurance');

// ---------------------------------------------------------------------------------------------------------------
// A deliberately plain reading of I1–I4, written step by step from the contract's text (Property 6).
// ---------------------------------------------------------------------------------------------------------------

function referenceElderQuestions(family: Family): ElderQuestion[] {
  const me = meOf(family);
  if (me === null) return [];
  const out: ElderQuestion[] = [];
  const looked = [me.id, ...parentsOf(family, me.id).filter((id) => family.people[id]?.placeholder !== true)];
  for (const id of looked) {
    if (parentsOf(family, id).length < 2) {
      out.push({ kind: 'missing-parents', personId: id, conditionId: null, degree: id === me.id ? 1 : 2, note: null });
    }
  }
  for (const id of Object.keys(family.people)) {
    if (id === me.id) continue;
    const degree = relationshipDegree(family, me.id, id);
    if (degree !== 1 && degree !== 2 && degree !== 3) continue;
    const p = family.people[id] as Person;
    if (p.placeholder === true) out.push({ kind: 'unknown-person', personId: id, conditionId: null, degree, note: null });
    else if (p.living === false && p.conditions.length === 0) {
      out.push({ kind: 'cause-unknown', personId: id, conditionId: null, degree, note: null });
    }
    for (const c of p.conditions) {
      if (c.heritability === 'may_run_in_families' && c.ageAtDiagnosis === undefined && c.ageAtDeath === undefined) {
        out.push({ kind: 'age-unknown', personId: id, conditionId: c.id, degree, note: null });
      }
      if (c.heritability === 'unclear' || c.heritability === undefined) {
        const found = lookupTerm(c.originalText);
        const notes = found.status === 'exact' || found.status === 'fuzzy' ? found.entry?.notes : undefined;
        out.push({ kind: 'unclear-term', personId: id, conditionId: c.id, degree, note: notes ? notes : null });
      }
      if (c.heritability === 'may_run_in_families' && c.certainty === 'possible') {
        out.push({ kind: 'unconfirmed', personId: id, conditionId: c.id, degree, note: null });
      }
    }
  }
  const key = (x: ElderQuestion) => [x.degree, ELDER_QUESTION_KINDS.indexOf(x.kind), x.personId, x.conditionId ?? ''];
  return out.sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    for (let i = 0; i < ka.length; i++) {
      if ((ka[i] as string | number) < (kb[i] as string | number)) return -1;
      if ((ka[i] as string | number) > (kb[i] as string | number)) return 1;
    }
    return 0;
  });
}

function referenceFamilyLetters(family: Family): FamilyLetter[] {
  const me = meOf(family);
  if (me === null) return [];
  const out: FamilyLetter[] = [];
  for (const id of Object.keys(family.people)) {
    const p = family.people[id] as Person;
    const degree = relationshipDegree(family, me.id, id);
    if (id === me.id || p.living !== true || p.placeholder === true) continue;
    if (degree !== 1 && degree !== 2 && degree !== 3 && degree !== 'distant') continue;
    const findings = evaluateRules({ ...family, meId: id });
    const questions = askOf(findings);
    if (questions.length > 0) out.push({ recipientId: id, degree, questions, reassurance: reassuranceOf(findings) });
  }
  return out.sort((a, b) => letterOrder(family, a, b));
}

function referenceDoctorTimeline(family: Family, currentYear: number): TimelineEntry[] {
  const me = meOf(family);
  if (me === null) return [];
  const entries = askOf(evaluateRules(family)).map((finding): TimelineEntry => {
    let fromAge: number | null = null;
    let everyYears: number | null = null;
    if (finding.ruleId === 'R1') {
      const conditions = finding.relatives.flatMap((r) =>
        (family.people[r.personId] as Person).conditions.filter((c) => c.id === r.conditionId),
      );
      const early =
        new Set(finding.relatives.map((r) => r.personId)).size >= 2 || conditions.some((c) => effectiveAgeBelow(c, 60));
      if (!early) {
        fromAge = 40;
      } else {
        everyYears = 5;
        const ages = conditions.map((c) => c.ageAtDiagnosis ?? c.ageAtDeath).filter((a): a is number => a !== undefined);
        fromAge = ages.length === 0 ? 40 : Math.max(0, Math.min(40, Math.min(...ages) - 10));
      }
    }
    const fromYear = me.birthYear !== undefined && fromAge !== null ? me.birthYear + fromAge : null;
    const due = fromAge === null ? true : me.birthYear !== undefined && currentYear - me.birthYear >= fromAge;
    return { ruleId: finding.ruleId, fromAge, fromYear, everyYears, due };
  });
  const later = entries.filter((e) => !e.due);
  later.sort((a, b) => (a.fromAge as number) - (b.fromAge as number)); // stable: ties keep evaluateRules order
  return [...entries.filter((e) => e.due), ...later];
}

function referenceConditionGroup(c: Pick<Condition, 'category' | 'heritability'>): ConditionGroup {
  const heart = ['coronary-heart-disease', 'sudden-cardiac-death', 'heart-failure', 'stroke'];
  const cancers = [
    'colorectal-cancer',
    'advanced-adenoma',
    'endometrial-cancer',
    'small-bowel-cancer',
    'ureter-cancer',
    'renal-pelvis-cancer',
    'breast-cancer',
    'ovarian-cancer',
    'other-cancer',
  ];
  if (c.category !== undefined && heart.includes(c.category)) return 'heart';
  if (c.category !== undefined && cancers.includes(c.category)) return 'cancer';
  if (c.category === 'diabetes') return 'diabetes';
  if (c.category === 'infection' || c.category === 'injury' || c.heritability === 'not_a_family_risk') return 'not-inherited';
  return 'other';
}

// ---------------------------------------------------------------------------------------------------------------
// Properties.
// ---------------------------------------------------------------------------------------------------------------

describe('Property 1 (Q1): elder questions are about the right people, in order, without repeats', () => {
  // Validates: Requirements 1.1–1.4, 2.1–2.4, 3.1–3.5, 4.2
  it('holds for random families', () => {
    fc.assert(
      fc.property(familyArb, (family) => {
        const questions = elderQuestions(family);
        const me = meOf(family);
        if (me === null) {
          expect(questions).toEqual([]);
          return;
        }
        const parentsOfMe = parentsOf(family, me.id);
        for (const question of questions) {
          expect(Object.hasOwn(family.people, question.personId)).toBe(true);
          const p = family.people[question.personId] as Person;
          if (question.kind === 'missing-parents') {
            if (question.personId === me.id) expect(question.degree).toBe(1);
            else {
              expect(parentsOfMe).toContain(question.personId);
              expect(p.placeholder).not.toBe(true);
              expect(question.degree).toBe(2);
            }
            expect(parentsOf(family, question.personId).length).toBeLessThan(2);
          } else {
            expect(question.personId).not.toBe(me.id);
            expect(relationshipDegree(family, me.id, question.personId)).toBe(question.degree);
          }
          if (question.kind === 'missing-parents' || question.kind === 'unknown-person' || question.kind === 'cause-unknown') {
            expect(question.conditionId).toBeNull();
          } else {
            expect(p.conditions.some((c) => c.id === question.conditionId)).toBe(true);
          }
          if (question.kind !== 'unclear-term') expect(question.note).toBeNull();
        }
        for (let i = 1; i < questions.length; i++) {
          expect(questionOrder(questions[i - 1] as ElderQuestion, questions[i] as ElderQuestion)).toBeLessThanOrEqual(0);
        }
        const keys = questions.map((x) => JSON.stringify([x.kind, x.personId, x.conditionId]));
        expect(new Set(keys).size).toBe(keys.length);
      }),
      { numRuns: RUNS },
    );
  });
});

describe('Property 2 (Q2): letters go to living blood relatives with their own findings', () => {
  // Validates: Requirements 5.1–5.6
  it('holds for random families', () => {
    fc.assert(
      fc.property(familyArb, (family) => {
        const letters = familyLetters(family);
        const me = meOf(family);
        if (me === null) {
          expect(letters).toEqual([]);
          return;
        }
        for (const letter of letters) {
          const recipient = family.people[letter.recipientId] as Person;
          expect(recipient.living).toBe(true);
          expect(recipient.placeholder).not.toBe(true);
          expect(letter.recipientId).not.toBe(me.id);
          expect(relationshipDegree(family, me.id, letter.recipientId)).toBe(letter.degree);
          expect(DEGREE_ORDER).toContain(letter.degree);
          const own = evaluateRules({ ...family, meId: letter.recipientId });
          expect(letter.questions).toEqual(askOf(own));
          expect(letter.reassurance).toEqual(reassuranceOf(own));
          expect(letter.questions.length).toBeGreaterThan(0);
        }
        const eligible = Object.keys(family.people).filter((id) => {
          const p = family.people[id] as Person;
          const degree = relationshipDegree(family, me.id, id);
          return (
            id !== me.id &&
            p.living === true &&
            p.placeholder !== true &&
            DEGREE_ORDER.includes(degree as FamilyLetter['degree']) &&
            askOf(evaluateRules({ ...family, meId: id })).length > 0
          );
        });
        expect(letters.map((l) => l.recipientId).sort(plain)).toEqual(eligible.sort(plain));
        for (let i = 1; i < letters.length; i++) {
          expect(letterOrder(family, letters[i - 1] as FamilyLetter, letters[i] as FamilyLetter)).toBeLessThan(0);
        }
      }),
      { numRuns: RUNS },
    );
  });
});

describe('Property 3 (Q3): the timeline holds the ask-doctor findings, due first', () => {
  // Validates: Requirements 6.1–6.7, 7.1–7.3
  it('holds for random families and years', () => {
    fc.assert(
      fc.property(familyArb, yearArb, (family, year) => {
        const timeline = doctorTimeline(family, year);
        const me = meOf(family);
        if (me === null) {
          expect(timeline).toEqual([]);
          return;
        }
        const askIds = askOf(evaluateRules(family)).map((f) => f.ruleId);
        expect(timeline.map((e) => e.ruleId).sort(plain)).toEqual([...askIds].sort(plain));
        const firstLater = timeline.findIndex((e) => !e.due);
        if (firstLater >= 0) expect(timeline.slice(firstLater).every((e) => !e.due)).toBe(true);
        const dueIds = timeline.filter((e) => e.due).map((e) => e.ruleId);
        expect(dueIds).toEqual(askIds.filter((id) => dueIds.includes(id)));
        const later = timeline.filter((e) => !e.due);
        for (let i = 1; i < later.length; i++) {
          const a = later[i - 1] as TimelineEntry;
          const b = later[i] as TimelineEntry;
          const byAge = (a.fromAge as number) - (b.fromAge as number);
          expect(byAge < 0 || (byAge === 0 && askIds.indexOf(a.ruleId) < askIds.indexOf(b.ruleId))).toBe(true);
        }
        for (const entry of timeline) {
          if (entry.ruleId !== 'R1') {
            expect([entry.fromAge, entry.fromYear, entry.everyYears]).toEqual([null, null, null]);
          } else {
            expect(entry.fromAge).not.toBeNull();
            expect(entry.fromAge as number).toBeGreaterThanOrEqual(0);
            expect(entry.fromAge as number).toBeLessThanOrEqual(40);
            expect([null, 5]).toContain(entry.everyYears);
            if (entry.everyYears === null) expect(entry.fromAge).toBe(40);
          }
          const expectedYear = entry.fromAge !== null && me.birthYear !== undefined ? me.birthYear + entry.fromAge : null;
          expect(entry.fromYear).toBe(expectedYear);
          const expectedDue =
            entry.fromAge === null || (me.birthYear !== undefined && year - me.birthYear >= entry.fromAge);
          expect(entry.due).toBe(expectedDue);
        }
      }),
      { numRuns: RUNS },
    );
  });
});

describe('Property 4 (Q4): person groups are distinct and in CONDITION_GROUPS order', () => {
  // Validates: Requirements 8.1–8.7
  it('holds for random people', () => {
    fc.assert(
      fc.property(fc.constantFrom(...ID_POOL), personSpecArb, (id, spec) => {
        const p = makePerson(id, spec);
        const groups = personGroups(p);
        const positions = groups.map((g) => CONDITION_GROUPS.indexOf(g));
        for (let i = 1; i < positions.length; i++) expect(positions[i - 1] as number).toBeLessThan(positions[i] as number);
        expect(positions.every((i) => i >= 0)).toBe(true);
        expect(new Set(groups)).toEqual(new Set(p.conditions.map(conditionGroup)));
      }),
      { numRuns: RUNS },
    );
  });

  it('puts any category and heritability in one of the five groups', () => {
    fc.assert(
      fc.property(
        fc.option(fc.oneof(fc.string(), fc.constantFrom<string>(...CONDITION_CATEGORIES)), { nil: undefined }),
        fc.option(fc.constantFrom(...HERITABILITIES), { nil: undefined }),
        (category, heritability) => {
          const c: Pick<Condition, 'category' | 'heritability'> = {};
          if (category !== undefined) c.category = category;
          if (heritability !== undefined) c.heritability = heritability;
          expect(CONDITION_GROUPS).toContain(conditionGroup(c));
        },
      ),
      { numRuns: RUNS },
    );
  });
});

describe('Property 5 (Q5): pure and deterministic', () => {
  // Validates: Requirements 9.2, 9.3
  it('never mutates its input, and gives the same output for the same input', () => {
    fc.assert(
      fc.property(familyArb, yearArb, (generated, year) => {
        const before = JSON.stringify(generated);
        const family = deepFreeze(generated);
        const run = () => ({
          questions: elderQuestions(family),
          letters: familyLetters(family),
          timeline: doctorTimeline(family, year),
          groups: Object.values(family.people).map(personGroups),
          conditionGroups: Object.values(family.people).flatMap((p) => p.conditions.map(conditionGroup)),
        });
        const first = run();
        const second = run();
        expect(second).toEqual(first);
        expect(JSON.stringify(family)).toBe(before);
      }),
      { numRuns: RUNS },
    );
  });
});

describe('Property 6 (Q6): same results as a literal reading of I1–I4', () => {
  // Validates: Requirements 1–8
  it('matches the plain reference on random families', () => {
    fc.assert(
      fc.property(familyArb, yearArb, (family, year) => {
        expect(elderQuestions(family)).toEqual(referenceElderQuestions(family));
        expect(familyLetters(family)).toEqual(referenceFamilyLetters(family));
        expect(doctorTimeline(family, year)).toEqual(referenceDoctorTimeline(family, year));
        for (const p of Object.values(family.people)) {
          for (const c of p.conditions) expect(conditionGroup(c)).toBe(referenceConditionGroup(c));
          expect(personGroups(p)).toEqual(CONDITION_GROUPS.filter((g) => p.conditions.some((c) => referenceConditionGroup(c) === g)));
        }
      }),
      { numRuns: RUNS },
    );
  });
});

describe('generator coverage', () => {
  it('reaches every question kind, distant letters, R1 entries due and not due, and every group', () => {
    const kinds = new Set<string>();
    const letterDegrees = new Set<string>();
    const r1Due = new Set<boolean>();
    const groups = new Set<string>();
    const notes = new Set<string>();
    for (const family of fc.sample(familyArb, { numRuns: 3000, seed: 8 })) {
      for (const question of elderQuestions(family)) {
        kinds.add(question.kind);
        if (question.note !== null) notes.add(question.note);
      }
      for (const letter of familyLetters(family)) letterDegrees.add(String(letter.degree));
      for (const entry of doctorTimeline(family, 2026)) if (entry.ruleId === 'R1') r1Due.add(entry.due);
      for (const p of Object.values(family.people)) for (const g of personGroups(p)) groups.add(g);
    }
    expect([...kinds].sort()).toEqual([...ELDER_QUESTION_KINDS].sort());
    expect(notes.size).toBeGreaterThanOrEqual(2);
    expect(letterDegrees.has('1') && letterDegrees.has('2')).toBe(true);
    expect([...r1Due].sort()).toEqual([false, true]);
    expect([...groups].sort()).toEqual([...CONDITION_GROUPS].sort());
  });
});
