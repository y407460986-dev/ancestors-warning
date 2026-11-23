// The fictional example family: exactly the contract's data, and what the rules, kinship labels and layout make of it.
import { describe, expect, it } from 'vitest';
import type { Condition, Person } from '../core/graph';
import { exportRecord, importRecord, kinshipOf } from '../core/record';
import { evaluateRules } from '../core/rules';
import { layoutTree, registerGenerations } from '../core/tree';
import { familyRecordCopy } from '../content/family-record';
import { familyTreeCopy } from '../content/family-tree';
import { FICTIONAL_ME_ID, createFictionalFamily, isFictionalFamily } from './fictional-family';

const id = (key: string) => `fictional-${key}`;

/** The contract's people table, written out independently. */
const EXPECTED_PEOPLE: Record<string, Person> = {
  'fictional-josiah': {
    id: 'fictional-josiah', name: 'Josiah Ashdown', sex: 'male', birthYear: 1871, deathYear: 1923, living: false,
    birthplace: 'Cornwall, England', sourceIds: [],
    conditions: [{ id: 'fictional-josiah-1', originalText: 'Dropsy', modernTerm: 'swelling caused by fluid building up in the body', category: 'other', heritability: 'unclear', ageAtDeath: 52, certainty: 'confirmed' }],
  },
  'fictional-hannah': {
    id: 'fictional-hannah', name: 'Hannah Ashdown', sex: 'female', birthYear: 1874, deathYear: 1931, living: false,
    birthplace: 'Ohio', sourceIds: [],
    conditions: [{ id: 'fictional-hannah-1', originalText: 'Consumption', modernTerm: 'tuberculosis of the lungs, an infection caused by bacteria', category: 'infection', heritability: 'not_a_family_risk', ageAtDeath: 57, certainty: 'possible' }],
  },
  'fictional-walter': {
    id: 'fictional-walter', name: 'Walter Ashdown', sex: 'male', birthYear: 1916, deathYear: 1968, living: false, sourceIds: [],
    conditions: [{ id: 'fictional-walter-1', originalText: 'Carcinoma of colon', modernTerm: 'colorectal cancer: cancer of the large bowel', category: 'colorectal-cancer', heritability: 'may_run_in_families', ageAtDiagnosis: 51, ageAtDeath: 52, certainty: 'confirmed' }],
  },
  'fictional-ruth': {
    id: 'fictional-ruth', name: 'Ruth Ashdown', sex: 'female', birthYear: 1919, deathYear: 1990, living: false, sourceIds: [],
    conditions: [{ id: 'fictional-ruth-1', originalText: 'Apoplexy', modernTerm: 'stroke: sudden loss of brain function from a burst or blocked blood vessel in the brain', category: 'stroke', heritability: 'unclear', ageAtDeath: 71, certainty: 'confirmed' }],
  },
  'fictional-edna': {
    id: 'fictional-edna', name: 'Edna Ashdown', sex: 'female', birthYear: 1924, deathYear: 1971, living: false, sourceIds: [],
    conditions: [{ id: 'fictional-edna-1', originalText: 'Carcinoma of corpus uteri', modernTerm: 'cancer of the womb lining (endometrial cancer)', category: 'endometrial-cancer', heritability: 'may_run_in_families', ageAtDeath: 47, certainty: 'confirmed' }],
  },
  'fictional-arthur': {
    id: 'fictional-arthur', name: 'Arthur Ashdown', sex: 'male', birthYear: 1946, living: true, sourceIds: [],
    conditions: [{ id: 'fictional-arthur-1', originalText: 'Cancer of colon', modernTerm: 'colorectal cancer: cancer of the large bowel', category: 'colorectal-cancer', heritability: 'may_run_in_families', ageAtDiagnosis: 49, certainty: 'confirmed' }],
  },
  'fictional-margaret': {
    id: 'fictional-margaret', name: 'Margaret Ashdown', sex: 'female', birthYear: 1948, living: true, sourceIds: [],
    conditions: [{ id: 'fictional-margaret-1', originalText: 'Sugar diabetes', modernTerm: 'diabetes: too much sugar in the blood', category: 'diabetes', heritability: 'may_run_in_families', ageAtDiagnosis: 55, certainty: 'probable' }],
  },
  'fictional-thomas': {
    id: 'fictional-thomas', name: 'Thomas Ashdown', sex: 'male', birthYear: 1950, deathYear: 1984, living: false, sourceIds: [],
    conditions: [{ id: 'fictional-thomas-1', originalText: 'Sudden heart failure', modernTerm: 'sudden death from a heart cause', category: 'sudden-cardiac-death', heritability: 'may_run_in_families', ageAtDeath: 34, certainty: 'confirmed' }],
  },
  'fictional-alex': { id: 'fictional-alex', name: 'Alex Ashdown', sex: 'female', birthYear: 1990, living: true, sourceIds: [], conditions: [] },
  'fictional-lily': { id: 'fictional-lily', name: 'Lily Ashdown', sex: 'female', birthYear: 1993, living: true, sourceIds: [], conditions: [] },
};

const EXPECTED_LINKS = [
  ['josiah', 'walter'], ['hannah', 'walter'], ['josiah', 'edna'], ['hannah', 'edna'],
  ['walter', 'arthur'], ['ruth', 'arthur'], ['walter', 'thomas'], ['ruth', 'thomas'],
  ['arthur', 'alex'], ['margaret', 'alex'], ['arthur', 'lily'], ['margaret', 'lily'],
].map(([parent, child]) => ({ parentId: id(parent as string), childId: id(child as string) }));

describe('createFictionalFamily: the data', () => {
  it('is exactly the contract’s people, conditions and links', () => {
    const record = createFictionalFamily();
    expect(record).toStrictEqual({
      version: 1,
      family: { version: 1, meId: 'fictional-alex', people: EXPECTED_PEOPLE, parentLinks: EXPECTED_LINKS },
      sources: {},
    });
    expect(FICTIONAL_ME_ID).toBe('fictional-alex');
    expect(Object.keys(record.family.people)).toHaveLength(10);
  });

  it('leaves out every key the contract marks with a dash, and has no placeholder key', () => {
    const { people } = createFictionalFamily().family;
    for (const person of Object.values(people)) {
      expect(Object.hasOwn(person, 'placeholder')).toBe(false);
      if (person.living) expect(Object.hasOwn(person, 'deathYear')).toBe(false);
      expect(person.conditions.length).toBeLessThanOrEqual(1);
      for (const condition of person.conditions) {
        expect(Object.hasOwn(condition, 'sourceId')).toBe(false);
        expect(Object.values(condition)).not.toContain(undefined);
      }
    }
    const withBirthplace = Object.values(people).filter((p) => Object.hasOwn(p, 'birthplace')).map((p) => p.id);
    expect(withBirthplace).toEqual(['fictional-josiah', 'fictional-hannah']);
    const hasKey = (key: string, field: keyof Condition) =>
      Object.hasOwn((people[id(key)] as Person).conditions[0] as Condition, field);
    expect(hasKey('josiah', 'ageAtDiagnosis')).toBe(false);
    expect(hasKey('arthur', 'ageAtDeath')).toBe(false);
    expect(hasKey('walter', 'ageAtDiagnosis') && hasKey('walter', 'ageAtDeath')).toBe(true);
  });

  it('returns a new object on every call', () => {
    const a = createFictionalFamily();
    const b = createFictionalFamily();
    expect(a).not.toBe(b);
    expect(a.family.people[FICTIONAL_ME_ID]).not.toBe(b.family.people[FICTIONAL_ME_ID]);
    expect(a.family.parentLinks).not.toBe(b.family.parentLinks);
    (a.family.people['fictional-josiah'] as Person).conditions.push({ id: 'x', originalText: 'x', certainty: 'possible' });
    a.family.parentLinks.pop();
    expect(createFictionalFamily()).toStrictEqual(b);
  });

  it('is a valid family record that survives export and import', () => {
    const record = createFictionalFamily();
    const imported = importRecord(exportRecord(record));
    expect(imported.ok).toBe(true);
    if (imported.ok) expect(imported.value).toStrictEqual(record);
  });

  it('is recognised by isFictionalFamily, and other records are not', () => {
    const record = createFictionalFamily();
    expect(isFictionalFamily(record)).toBe(true);
    expect(isFictionalFamily({ ...record, family: { ...record.family, meId: null } })).toBe(false);
    expect(isFictionalFamily({ ...record, family: { ...record.family, meId: 'fictional-lily' } })).toBe(false);
  });
});

describe('the example family: rules, labels and rows', () => {
  it('produces R0 (Hannah), R1 (Arthur, age 39), R2 (Arthur, Edna, Walter), R5 (Thomas) and R6 (Margaret)', () => {
    const findings = evaluateRules(createFictionalFamily().family);
    expect(findings.map((f) => [f.ruleId, f.kind, f.relatives.map((r) => r.personId)])).toEqual([
      ['R0', 'reassurance', [id('hannah')]],
      ['R1', 'ask-doctor', [id('arthur')]],
      ['R2', 'ask-doctor', [id('arthur'), id('edna'), id('walter')]],
      ['R5', 'ask-doctor', [id('thomas')]],
      ['R6', 'ask-doctor', [id('margaret')]],
    ]);
    expect(findings[1]?.question).toContain('age 39');
  });

  it('gives each person the expected kinship label', () => {
    const { family } = createFictionalFamily();
    const labels = Object.fromEntries(
      Object.values(family.people).map((p) => [p.id, familyRecordCopy.kinshipLabel(kinshipOf(family, FICTIONAL_ME_ID, p.id), p.sex)]),
    );
    expect(labels).toEqual({
      'fictional-josiah': "great-grandfather (father's side)",
      'fictional-hannah': "great-grandmother (father's side)",
      'fictional-walter': "grandfather (father's side)",
      'fictional-ruth': "grandmother (father's side)",
      'fictional-edna': "great-aunt (father's side)",
      'fictional-arthur': 'father',
      'fictional-margaret': 'mother',
      'fictional-thomas': "uncle (father's side)",
      'fictional-alex': 'you',
      'fictional-lily': 'sister',
    });
  });

  it('lays out in the four rows of the contract, with four register generations', () => {
    const { family } = createFictionalFamily();
    const layout = layoutTree(family);
    expect(layout.rows).toEqual([
      [id('josiah'), id('hannah')],
      [id('ruth'), id('walter'), id('edna')],
      [id('margaret'), id('arthur'), id('thomas')],
      [id('alex'), id('lily')],
    ]);
    expect(layout.others).toEqual([]);
    const generations = registerGenerations(family, layout);
    expect(generations.map((g) => [g.offset, familyTreeCopy.generationHeading(g.offset), g.ids])).toEqual([
      [3, "Great-grandparents' generation", layout.rows[0]],
      [2, "Grandparents' generation", layout.rows[1]],
      [1, "Parents' generation", layout.rows[2]],
      [0, 'Your generation', layout.rows[3]],
    ]);
  });
});
