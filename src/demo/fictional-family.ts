// The fictional example family (the Ashdowns, four generations) for the demo, exactly as the Step 07 contract lists
// it. Every name, date and illness here is invented: none of these people are real, and no certificate is used.
// It is only stored when the user chooses "Show a fictional example family".
import type { Certainty, Condition, Heritability, Person, Sex } from '../core/graph';
import type { FamilyRecord } from '../core/record';

export const FICTIONAL_ME_ID = 'fictional-alex';

interface ConditionRow {
  originalText: string;
  modernTerm: string;
  category: string;
  heritability: Heritability;
  ageAtDiagnosis?: number;
  ageAtDeath?: number;
  certainty: Certainty;
}

interface PersonRow {
  key: string;
  name: string;
  sex: Sex;
  born: number;
  died?: number;
  living: boolean;
  birthplace?: string;
  condition?: ConditionRow;
}

function people(): PersonRow[] {
  return [
    {
      key: 'josiah',
      name: 'Josiah Ashdown',
      sex: 'male',
      born: 1871,
      died: 1923,
      living: false,
      birthplace: 'Cornwall, England',
      condition: {
        originalText: 'Dropsy',
        modernTerm: 'swelling caused by fluid building up in the body',
        category: 'other',
        heritability: 'unclear',
        ageAtDeath: 52,
        certainty: 'confirmed',
      },
    },
    {
      key: 'hannah',
      name: 'Hannah Ashdown',
      sex: 'female',
      born: 1874,
      died: 1931,
      living: false,
      birthplace: 'Ohio',
      condition: {
        originalText: 'Consumption',
        modernTerm: 'tuberculosis of the lungs, an infection caused by bacteria',
        category: 'infection',
        heritability: 'not_a_family_risk',
        ageAtDeath: 57,
        certainty: 'possible',
      },
    },
    {
      key: 'walter',
      name: 'Walter Ashdown',
      sex: 'male',
      born: 1916,
      died: 1968,
      living: false,
      condition: {
        originalText: 'Carcinoma of colon',
        modernTerm: 'colorectal cancer: cancer of the large bowel',
        category: 'colorectal-cancer',
        heritability: 'may_run_in_families',
        ageAtDiagnosis: 51,
        ageAtDeath: 52,
        certainty: 'confirmed',
      },
    },
    {
      key: 'ruth',
      name: 'Ruth Ashdown',
      sex: 'female',
      born: 1919,
      died: 1990,
      living: false,
      condition: {
        originalText: 'Apoplexy',
        modernTerm: 'stroke: sudden loss of brain function from a burst or blocked blood vessel in the brain',
        category: 'stroke',
        heritability: 'unclear',
        ageAtDeath: 71,
        certainty: 'confirmed',
      },
    },
    {
      key: 'edna',
      name: 'Edna Ashdown',
      sex: 'female',
      born: 1924,
      died: 1971,
      living: false,
      condition: {
        originalText: 'Carcinoma of corpus uteri',
        modernTerm: 'cancer of the womb lining (endometrial cancer)',
        category: 'endometrial-cancer',
        heritability: 'may_run_in_families',
        ageAtDeath: 47,
        certainty: 'confirmed',
      },
    },
    {
      key: 'arthur',
      name: 'Arthur Ashdown',
      sex: 'male',
      born: 1946,
      living: true,
      condition: {
        originalText: 'Cancer of colon',
        modernTerm: 'colorectal cancer: cancer of the large bowel',
        category: 'colorectal-cancer',
        heritability: 'may_run_in_families',
        ageAtDiagnosis: 49,
        certainty: 'confirmed',
      },
    },
    {
      key: 'margaret',
      name: 'Margaret Ashdown',
      sex: 'female',
      born: 1948,
      living: true,
      condition: {
        originalText: 'Sugar diabetes',
        modernTerm: 'diabetes: too much sugar in the blood',
        category: 'diabetes',
        heritability: 'may_run_in_families',
        ageAtDiagnosis: 55,
        certainty: 'probable',
      },
    },
    {
      key: 'thomas',
      name: 'Thomas Ashdown',
      sex: 'male',
      born: 1950,
      died: 1984,
      living: false,
      condition: {
        originalText: 'Sudden heart failure',
        modernTerm: 'sudden death from a heart cause',
        category: 'sudden-cardiac-death',
        heritability: 'may_run_in_families',
        ageAtDeath: 34,
        certainty: 'confirmed',
      },
    },
    { key: 'alex', name: 'Alex Ashdown', sex: 'female', born: 1990, living: true },
    { key: 'lily', name: 'Lily Ashdown', sex: 'female', born: 1993, living: true },
  ];
}

/** Parent links (parent key → child key), in the contract's order. */
const LINKS: ReadonlyArray<readonly [string, string]> = [
  ['josiah', 'walter'],
  ['hannah', 'walter'],
  ['josiah', 'edna'],
  ['hannah', 'edna'],
  ['walter', 'arthur'],
  ['ruth', 'arthur'],
  ['walter', 'thomas'],
  ['ruth', 'thomas'],
  ['arthur', 'alex'],
  ['margaret', 'alex'],
  ['arthur', 'lily'],
  ['margaret', 'lily'],
];

function toCondition(key: string, row: ConditionRow): Condition {
  const condition: Condition = {
    id: `fictional-${key}-1`,
    originalText: row.originalText,
    modernTerm: row.modernTerm,
    category: row.category,
    heritability: row.heritability,
    certainty: row.certainty,
  };
  if (row.ageAtDiagnosis !== undefined) condition.ageAtDiagnosis = row.ageAtDiagnosis;
  if (row.ageAtDeath !== undefined) condition.ageAtDeath = row.ageAtDeath;
  return condition;
}

function toPerson(row: PersonRow): Person {
  const person: Person = {
    id: `fictional-${row.key}`,
    name: row.name,
    sex: row.sex,
    birthYear: row.born,
    living: row.living,
    conditions: row.condition === undefined ? [] : [toCondition(row.key, row.condition)],
    sourceIds: [],
  };
  if (row.died !== undefined) person.deathYear = row.died;
  if (row.birthplace !== undefined) person.birthplace = row.birthplace;
  return person;
}

/** A new record on every call, so the caller may keep or change it freely. */
export function createFictionalFamily(): FamilyRecord {
  return {
    version: 1,
    family: {
      version: 1,
      meId: FICTIONAL_ME_ID,
      people: Object.fromEntries(people().map((row) => [`fictional-${row.key}`, toPerson(row)])),
      parentLinks: LINKS.map(([parent, child]) => ({ parentId: `fictional-${parent}`, childId: `fictional-${child}` })),
    },
    sources: {},
  };
}

export function isFictionalFamily(record: FamilyRecord): boolean {
  return record.family.meId === FICTIONAL_ME_ID;
}
