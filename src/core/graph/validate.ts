// Shared validator. addPerson, updatePerson and importFamily all use it, so "what the API can build" and
// "what import accepts" are the same set. Each check returns a canonical copy that holds only schema fields
// and never an `undefined` value, so stored records survive a JSON round trip unchanged.
// Messages name the failing path with quoted ids only (no names, dates or health details).
import { isAcyclic, linkKey, quoteId } from './graph-utils';
import type { Certainty, Condition, Family, Heritability, ParentLink, Person, PersonId, Sex } from './types';

export type Check<T> = { ok: true; value: T } | { ok: false; message: string };

const SEXES: readonly Sex[] = ['female', 'male', 'unknown'];
const CERTAINTIES: readonly Certainty[] = ['confirmed', 'probable', 'possible'];
const HERITABILITIES: readonly Heritability[] = ['may_run_in_families', 'unclear', 'not_a_family_risk'];

/** Optional Person fields: absent means "missing" (used by updatePerson and mergePeople). */
export const OPTIONAL_PERSON_KEYS = ['birthYear', 'deathYear', 'birthplace', 'placeholder'] as const;

/** Person fields a patch may set (everything except `id`). */
export const PATCHABLE_PERSON_KEYS = [
  'name',
  'sex',
  'birthYear',
  'deathYear',
  'birthplace',
  'living',
  'placeholder',
  'conditions',
  'sourceIds',
] as const;

function good<T>(value: T): Check<T> {
  return { ok: true, value };
}

function bad<T>(message: string): Check<T> {
  return { ok: false, message };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isOneOf<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value);
}

function isOptionalString(value: unknown): value is string | undefined {
  return value === undefined || typeof value === 'string';
}

function isOptionalYear(value: unknown): value is number | undefined {
  return value === undefined || (typeof value === 'number' && Number.isInteger(value));
}

function isOptionalAge(value: unknown): value is number | undefined {
  return value === undefined || (typeof value === 'number' && Number.isFinite(value) && value >= 0);
}

/** JSON writes -0 as 0, so store 0 to keep the export → import round trip exact. */
function withoutNegativeZero(value: number): number {
  return value === 0 ? 0 : value;
}

export function checkCondition(value: unknown, path: string): Check<Condition> {
  if (!isRecord(value)) return bad(`${path} must be an object.`);
  const { id, originalText, modernTerm, category, heritability, ageAtDiagnosis, ageAtDeath, certainty, sourceId } =
    value;

  if (typeof id !== 'string' || id === '') return bad(`${path}.id must be a non-empty string.`);
  if (typeof originalText !== 'string') return bad(`${path}.originalText must be a string.`);
  if (!isOneOf(certainty, CERTAINTIES)) return bad(`${path}.certainty must be one of ${CERTAINTIES.join(', ')}.`);
  if (!isOptionalString(modernTerm)) return bad(`${path}.modernTerm must be a string.`);
  if (!isOptionalString(category)) return bad(`${path}.category must be a string.`);
  if (heritability !== undefined && !isOneOf(heritability, HERITABILITIES)) {
    return bad(`${path}.heritability must be one of ${HERITABILITIES.join(', ')}.`);
  }
  if (!isOptionalAge(ageAtDiagnosis)) return bad(`${path}.ageAtDiagnosis must be a finite number ≥ 0.`);
  if (!isOptionalAge(ageAtDeath)) return bad(`${path}.ageAtDeath must be a finite number ≥ 0.`);
  if (!isOptionalString(sourceId)) return bad(`${path}.sourceId must be a string.`);

  const condition: Condition = { id, originalText, certainty };
  if (modernTerm !== undefined) condition.modernTerm = modernTerm;
  if (category !== undefined) condition.category = category;
  if (heritability !== undefined) condition.heritability = heritability;
  if (ageAtDiagnosis !== undefined) condition.ageAtDiagnosis = withoutNegativeZero(ageAtDiagnosis);
  if (ageAtDeath !== undefined) condition.ageAtDeath = withoutNegativeZero(ageAtDeath);
  if (sourceId !== undefined) condition.sourceId = sourceId;
  return good(condition);
}

export function checkPerson(value: unknown, path: string): Check<Person> {
  if (!isRecord(value)) return bad(`${path} must be an object.`);
  const { id, name, sex, birthYear, deathYear, birthplace, living, placeholder, conditions, sourceIds } = value;

  if (typeof id !== 'string' || id === '') return bad(`${path}.id must be a non-empty string.`);
  if (typeof name !== 'string' || name.trim() === '') return bad(`${path}.name must be a non-blank string.`);
  if (!isOneOf(sex, SEXES)) return bad(`${path}.sex must be one of ${SEXES.join(', ')}.`);
  if (typeof living !== 'boolean') return bad(`${path}.living must be true or false.`);
  if (!isOptionalYear(birthYear)) return bad(`${path}.birthYear must be a whole number.`);
  if (!isOptionalYear(deathYear)) return bad(`${path}.deathYear must be a whole number.`);
  if (!isOptionalString(birthplace)) return bad(`${path}.birthplace must be a string.`);
  if (placeholder !== undefined && typeof placeholder !== 'boolean') {
    return bad(`${path}.placeholder must be true or false.`);
  }
  if (!Array.isArray(conditions)) return bad(`${path}.conditions must be an array.`);
  if (!Array.isArray(sourceIds) || !sourceIds.every((s) => typeof s === 'string')) {
    return bad(`${path}.sourceIds must be an array of strings.`);
  }

  const checkedConditions: Condition[] = [];
  for (const [index, raw] of conditions.entries()) {
    const checked = checkCondition(raw, `${path}.conditions[${index}]`);
    if (!checked.ok) return checked;
    checkedConditions.push(checked.value);
  }

  const person: Person = {
    id,
    name,
    sex,
    living,
    conditions: checkedConditions,
    sourceIds: [...(sourceIds as string[])],
  };
  if (birthYear !== undefined) person.birthYear = withoutNegativeZero(birthYear);
  if (deathYear !== undefined) person.deathYear = withoutNegativeZero(deathYear);
  if (birthplace !== undefined) person.birthplace = birthplace;
  if (placeholder !== undefined) person.placeholder = placeholder;
  return good(person);
}

/** Validates a parsed JSON value as a Family (all invariants I1–I6; parent age is deliberately not checked). */
export function checkFamily(value: unknown): Check<Family> {
  if (!isRecord(value)) return bad('The family must be a JSON object.');
  if (value.version !== 1) return bad('version must be 1.');

  if (!Object.hasOwn(value, 'meId')) return bad('meId is missing.');
  const meId = value.meId;
  if (meId !== null && typeof meId !== 'string') return bad('meId must be null or a person id.');

  if (!isRecord(value.people)) return bad('people must be an object.');
  const entries: Array<[PersonId, Person]> = [];
  for (const [key, raw] of Object.entries(value.people)) {
    const path = `people[${quoteId(key)}]`;
    const checked = checkPerson(raw, path);
    if (!checked.ok) return checked;
    if (checked.value.id !== key) return bad(`${path}.id must equal its key in people.`);
    entries.push([key, checked.value]);
  }
  const people: Record<PersonId, Person> = Object.fromEntries(entries);

  if (!Array.isArray(value.parentLinks)) return bad('parentLinks must be an array.');
  const parentLinks: ParentLink[] = [];
  const seen = new Set<string>();
  const parentCount = new Map<PersonId, number>();
  for (const [index, raw] of value.parentLinks.entries()) {
    const path = `parentLinks[${index}]`;
    if (!isRecord(raw) || typeof raw.parentId !== 'string' || typeof raw.childId !== 'string') {
      return bad(`${path} must have a string parentId and childId.`);
    }
    const { parentId, childId } = raw;
    if (!Object.hasOwn(people, parentId)) return bad(`${path}.parentId ${quoteId(parentId)} is not in people.`);
    if (!Object.hasOwn(people, childId)) return bad(`${path}.childId ${quoteId(childId)} is not in people.`);
    if (parentId === childId) return bad(`${path} links ${quoteId(parentId)} to themselves (a cycle).`);
    const key = linkKey(parentId, childId);
    if (seen.has(key)) return bad(`${path} is a duplicate link.`);
    seen.add(key);
    const count = (parentCount.get(childId) ?? 0) + 1;
    if (count > 2) return bad(`${path}: ${quoteId(childId)} has more than two parents.`);
    parentCount.set(childId, count);
    parentLinks.push({ parentId, childId });
  }
  if (!isAcyclic(parentLinks)) return bad('parentLinks contain a cycle (someone would be their own ancestor).');

  if (meId !== null && !Object.hasOwn(people, meId)) return bad(`meId ${quoteId(meId)} is not in people.`);

  return good({ version: 1, meId, people, parentLinks });
}
