// Test-only helpers for the rules tests. Not exported from index.ts. All data is fictional.
import { addParentLink, addPerson, createFamily, setMe } from '../graph';
import type { Certainty, Condition, Family, Heritability, PersonId, Result, Sex } from '../graph';
import { findBannedPhrases } from './banned-phrases';
import { evaluateRules } from './index';
import type { Finding, RuleId } from './index';

export interface ConditionSpec {
  category?: string;
  ageAtDiagnosis?: number;
  ageAtDeath?: number;
  certainty?: Certainty;
  heritability?: Heritability;
  id?: string;
}

export interface PersonSpec {
  sex?: Sex;
  deathYear?: number;
  conditions?: ConditionSpec[];
}

export function cond(category: string, overrides: Omit<ConditionSpec, 'category'> = {}): ConditionSpec {
  return { category, ...overrides };
}

function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
  return result.value;
}

function toCondition(personId: PersonId, spec: ConditionSpec, index: number): Condition {
  const condition: Condition = {
    id: spec.id ?? `${personId}-c${index + 1}`,
    originalText: spec.category ?? 'not recorded',
    certainty: spec.certainty ?? 'confirmed',
  };
  if (spec.category !== undefined) condition.category = spec.category;
  if (spec.heritability !== undefined) condition.heritability = spec.heritability;
  if (spec.ageAtDiagnosis !== undefined) condition.ageAtDiagnosis = spec.ageAtDiagnosis;
  if (spec.ageAtDeath !== undefined) condition.ageAtDeath = spec.ageAtDeath;
  return condition;
}

/** Builds a family from people, "parent>child" links and the id of "me" (or null). */
export function familyFrom(
  people: Record<PersonId, PersonSpec>,
  links: readonly string[],
  meId: PersonId | null,
): Family {
  let family = createFamily();
  for (const [id, spec] of Object.entries(people)) {
    family = unwrap(
      addPerson(family, id, {
        name: `Fictional ${id}`,
        sex: spec.sex ?? 'unknown',
        living: spec.deathYear === undefined,
        ...(spec.deathYear !== undefined ? { deathYear: spec.deathYear } : {}),
        conditions: (spec.conditions ?? []).map((c, i) => toCondition(id, c, i)),
      }),
    );
  }
  for (const link of links) {
    const [parentId = '', childId = ''] = link.split('>');
    family = unwrap(addParentLink(family, parentId, childId));
  }
  return meId === null ? family : unwrap(setMe(family, meId));
}

/**
 * Standard fictional four-generation family. Degrees from "me":
 * 1: mum, dad, sister, brother, son, daughter · 2: mgm, mgf, pgm, pgf, aunt (mum's sister), uncle (dad's brother),
 * grandson · 3: cousin (aunt's child) · 'distant': cousinKid · 'unrelated': spouse, mil (spouse's mother).
 */
export const STANDARD_SEX = {
  me: 'female',
  mum: 'female',
  dad: 'male',
  sister: 'female',
  brother: 'male',
  son: 'male',
  daughter: 'female',
  grandson: 'male',
  mgm: 'female',
  mgf: 'male',
  pgm: 'female',
  pgf: 'male',
  aunt: 'female',
  uncle: 'male',
  cousin: 'female',
  cousinKid: 'male',
  spouse: 'male',
  mil: 'female',
} as const satisfies Record<string, Sex>;

export type StandardId = keyof typeof STANDARD_SEX;

export const STANDARD_LINKS: readonly string[] = [
  'mgm>mum',
  'mgf>mum',
  'mgm>aunt',
  'mgf>aunt',
  'pgm>dad',
  'pgf>dad',
  'pgm>uncle',
  'pgf>uncle',
  'mum>me',
  'dad>me',
  'mum>sister',
  'dad>sister',
  'mum>brother',
  'dad>brother',
  'me>son',
  'spouse>son',
  'me>daughter',
  'spouse>daughter',
  'son>grandson',
  'aunt>cousin',
  'cousin>cousinKid',
  'mil>spouse',
];

export function standardFamily(
  specs: Partial<Record<StandardId, PersonSpec>> = {},
  meId: PersonId | null = 'me',
): Family {
  const people: Record<PersonId, PersonSpec> = {};
  for (const id of Object.keys(STANDARD_SEX) as StandardId[]) {
    people[id] = { sex: STANDARD_SEX[id], ...specs[id] };
  }
  return familyFrom(people, STANDARD_LINKS, meId);
}

export function findingFor(family: Family, ruleId: RuleId): Finding | undefined {
  return evaluateRules(family).find((finding) => finding.ruleId === ruleId);
}

/** The finding for `ruleId`, failing the test loudly when it is missing. */
export function expectFinding(family: Family, ruleId: RuleId): Finding {
  const finding = findingFor(family, ruleId);
  if (finding === undefined) throw new Error(`Expected a ${ruleId} finding`);
  return finding;
}

/** Banned phrases found in any generated text of the findings, as "R1.question: safe" strings. */
export function bannedPhrasesIn(findings: readonly Finding[]): string[] {
  return findings.flatMap((finding) =>
    (['question', 'explanation', 'certaintyReason'] as const).flatMap((field) =>
      findBannedPhrases(finding[field]).map((phrase) => `${finding.ruleId}.${field}: ${phrase}`),
    ),
  );
}

/** The personIds of a finding's triggering relatives, in output order. */
export function relativeIds(finding: Finding): string[] {
  return finding.relatives.map((relative) => relative.personId);
}
