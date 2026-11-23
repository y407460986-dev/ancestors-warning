// Test-only helpers for the family-record tests. Not exported from index.ts. All people are fictional, except the
// Kane 1912 field texts, which are the OCR output of a public-domain certificate (eval/certificates/SOURCES.md).
import { FIELD_KEYS } from '../certificate';
import type { FieldKey } from '../certificate';
import { addParentLink, addPerson, createFamily, setMe } from '../graph';
import type { Family, PersonId, PersonInput, Result, Sex } from '../graph';

export function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
  return result.value;
}

export function errorCode<T>(result: Result<T>): string | null {
  return result.ok ? null : result.error.code;
}

export interface PersonSpec {
  name?: string;
  sex?: Sex;
  birthYear?: number;
  deathYear?: number;
  living?: boolean;
  placeholder?: boolean;
  birthplace?: string;
}

export function input(spec: PersonSpec = {}, fallbackName = 'Fictional person'): PersonInput {
  const person: PersonInput = { name: spec.name ?? fallbackName, sex: spec.sex ?? 'unknown', living: spec.living ?? false };
  if (spec.birthYear !== undefined) person.birthYear = spec.birthYear;
  if (spec.deathYear !== undefined) person.deathYear = spec.deathYear;
  if (spec.birthplace !== undefined) person.birthplace = spec.birthplace;
  if (spec.placeholder !== undefined) person.placeholder = spec.placeholder;
  return person;
}

/** Builds a family from people, "parent>child" links (added with the graph's addParentLink) and me. */
export function familyOf(
  people: Record<PersonId, PersonSpec>,
  links: readonly string[] = [],
  meId: PersonId | null = null,
): Family {
  let family = createFamily();
  for (const [id, spec] of Object.entries(people)) family = unwrap(addPerson(family, id, input(spec, `Fictional ${id}`)));
  for (const link of links) {
    const [parentId = '', childId = ''] = link.split('>');
    family = unwrap(addParentLink(family, parentId, childId));
  }
  return meId === null ? family : unwrap(setMe(family, meId));
}

export function emptyFields(): Record<FieldKey, string> {
  return Object.fromEntries(FIELD_KEYS.map((key) => [key, ''])) as Record<FieldKey, string>;
}

export function fieldsWith(values: Partial<Record<FieldKey, string>>): Record<FieldKey, string> {
  return { ...emptyFields(), ...values };
}

/** What the reader finds on the 1912 Margaret W. Kane certificate (src/core/certificate/real-forms.test.ts). */
export const KANE_OCR_FIELDS: Readonly<Record<FieldKey, string>> = Object.freeze({
  fullName: 'Koargane Buske',
  sex: 'Female',
  dateOfBirth: 'March 15th 1832',
  age: '80 2',
  birthplace: 'Forland',
  fatherName: 'John Kant',
  fatherBirthplace: 'Jraland',
  motherMaidenName: 'Not Knoon',
  motherBirthplace: 'Jrrland',
  dateOfDeath: '1912',
  causeOfDeath: 'Canli Candiae dilitatin 2ds',
  contributoryCause: '',
});

export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

export function snapshot<T>(value: T): T {
  return structuredClone(value);
}
