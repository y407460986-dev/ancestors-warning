// Form state for a person's details, and its conversion to the graph's PersonInput. Pure; no React.
import type { Person, PersonInput, Sex } from '../core/graph';
import { familyRecordCopy as copy } from '../content/family-record';

export interface PersonFormState {
  name: string;
  sex: Sex;
  birthYear: string;
  deathYear: string;
  living: boolean;
  birthplace: string;
}

export type PersonFormErrors = Partial<Record<'name' | 'birthYear' | 'deathYear', string>>;

export function emptyPersonForm(overrides: Partial<PersonFormState> = {}): PersonFormState {
  return { name: '', sex: 'unknown', birthYear: '', deathYear: '', living: false, birthplace: '', ...overrides };
}

export function personFormFrom(person: PersonInput | Person): PersonFormState {
  return {
    name: person.name,
    sex: person.sex,
    birthYear: person.birthYear === undefined ? '' : String(person.birthYear),
    deathYear: person.deathYear === undefined ? '' : String(person.deathYear),
    living: person.living,
    birthplace: person.birthplace ?? '',
  };
}

/** A whole number of 1–4 digits: the number; empty: undefined; anything else: null (not valid). */
export function parseWholeNumber(text: string): number | undefined | null {
  const trimmed = text.trim();
  if (trimmed === '') return undefined;
  return /^\d{1,4}$/.test(trimmed) ? Number(trimmed) : null;
}

export type PersonFormResult = { ok: true; person: PersonInput } | { ok: false; errors: PersonFormErrors };

/** The person the form describes. A living person has no death year; an empty birthplace is left out. */
export function readPersonForm(state: PersonFormState): PersonFormResult {
  const errors: PersonFormErrors = {};
  const name = state.name.trim().replace(/\s+/g, ' ');
  if (name === '') errors.name = copy.personFields.nameRequired;
  const birthYear = parseWholeNumber(state.birthYear);
  if (birthYear === null) errors.birthYear = copy.personFields.yearInvalid;
  const deathYear = state.living ? undefined : parseWholeNumber(state.deathYear);
  if (deathYear === null) errors.deathYear = copy.personFields.yearInvalid;
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const person: PersonInput = { name, sex: state.sex, living: state.living };
  if (birthYear !== undefined && birthYear !== null) person.birthYear = birthYear;
  if (deathYear !== undefined && deathYear !== null) person.deathYear = deathYear;
  const birthplace = state.birthplace.trim().replace(/\s+/g, ' ');
  if (birthplace !== '') person.birthplace = birthplace;
  return { ok: true, person };
}
