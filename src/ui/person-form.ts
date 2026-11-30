// Form state for a person's details, and its conversion to the graph's PersonInput. Pure; no React.
// Step 12 D2: living or died is one choice of two. The years decide it when they can (lifeFromYears); otherwise the
// person chooses, and the form asks for it.
import type { Person, PersonInput, Sex } from '../core/graph';
import { familyRecordCopy as copy } from '../content/family-record';
import { lifeFromYears } from './flow';
import type { Life } from './flow';

export interface PersonFormState {
  name: string;
  sex: Sex;
  birthYear: string;
  deathYear: string;
  /** What the person chose; null when nothing was chosen (the years or the form's default may still decide). */
  life: Life | null;
  birthplace: string;
}

export type PersonFormField = 'name' | 'birthYear' | 'deathYear' | 'life';
export type PersonFormErrors = Partial<Record<PersonFormField, string>>;

/** How a form decides living or died beyond the person's own choice. */
export interface LifeRule {
  /** The current year (lifeFromYears). */
  nowYear: number;
  /** Used when neither the choice nor the years decide (a sister of someone living starts as living). */
  fallback?: Life | null;
  /** Not asked at all: "me" is always living, the person a death certificate is about has died. */
  fixed?: Life | null;
}

export function emptyPersonForm(overrides: Partial<PersonFormState> = {}): PersonFormState {
  return { name: '', sex: 'unknown', birthYear: '', deathYear: '', life: null, birthplace: '', ...overrides };
}

/** The form of a recorded person. A placeholder's living or died is not known, so it is asked when it is edited. */
export function personFormFrom(person: PersonInput | Person): PersonFormState {
  return {
    name: person.name,
    sex: person.sex,
    birthYear: person.birthYear === undefined ? '' : String(person.birthYear),
    deathYear: person.deathYear === undefined ? '' : String(person.deathYear),
    life: person.placeholder === true ? null : person.living ? 'living' : 'died',
    birthplace: person.birthplace ?? '',
  };
}

/** Living or died as the form shows it: fixed, else the person's choice, else the years, else the fallback. */
export function effectiveLife(state: PersonFormState, rule: LifeRule): Life | null {
  if (rule.fixed === 'living' || rule.fixed === 'died') return rule.fixed;
  return state.life ?? lifeFromYears(state.birthYear, state.deathYear, rule.nowYear) ?? rule.fallback ?? null;
}

/** A whole number of 1–4 digits: the number; empty: undefined; anything else: null (not valid). */
export function parseWholeNumber(text: string): number | undefined | null {
  const trimmed = text.trim();
  if (trimmed === '') return undefined;
  return /^\d{1,4}$/.test(trimmed) ? Number(trimmed) : null;
}

export type PersonFormResult = { ok: true; person: PersonInput } | { ok: false; errors: PersonFormErrors };

/** The person the form describes. A living person has no death year; an empty birthplace is left out. */
export function readPersonForm(state: PersonFormState, rule: LifeRule): PersonFormResult {
  const errors: PersonFormErrors = {};
  const name = state.name.trim().replace(/\s+/g, ' ');
  if (name === '') errors.name = copy.personFields.nameRequired;
  const birthYear = parseWholeNumber(state.birthYear);
  if (birthYear === null) errors.birthYear = copy.personFields.yearInvalid;
  const life = effectiveLife(state, rule);
  if (life === null) errors.life = copy.personFields.lifeRequired;
  const deathYear = life === 'died' ? parseWholeNumber(state.deathYear) : undefined;
  if (deathYear === null) errors.deathYear = copy.personFields.yearInvalid;
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const person: PersonInput = { name, sex: state.sex, living: life === 'living' };
  if (birthYear !== undefined && birthYear !== null) person.birthYear = birthYear;
  if (deathYear !== undefined && deathYear !== null) person.deathYear = deathYear;
  const birthplace = state.birthplace.trim().replace(/\s+/g, ' ');
  if (birthplace !== '') person.birthplace = birthplace;
  return { ok: true, person };
}

/** A text as the saved person has it: trimmed, with runs of spaces collapsed (as readPersonForm does). */
function tidy(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

/** The fields of a person a form can hand over; a key set to `undefined` clears an optional field. */
export type PersonChanges = Partial<Omit<Person, 'id' | 'conditions' | 'sourceIds'>>;

/**
 * Step 12b R1: only the fields the person changed in the form, compared with what it `opened` with, taken from the
 * validated `read` person. The change then patches the latest person, so every other field keeps the latest value
 * (a death year that a certificate added meanwhile, a name that Undo brought back). Living or died is compared as
 * the form shows it; when it changed, the death year goes with it (a living person has none), and a changed death
 * year goes with "has died". Saving a
 * placeholder's details makes them a recorded person (D2).
 */
export function personChanges(opened: PersonFormState, now: PersonFormState, read: PersonInput, rule: LifeRule, wasPlaceholder = false): PersonChanges {
  const changes: PersonChanges = {};
  if (tidy(now.name) !== tidy(opened.name)) changes.name = read.name;
  if (now.sex !== opened.sex) changes.sex = read.sex;
  if (now.birthYear.trim() !== opened.birthYear.trim()) changes.birthYear = read.birthYear;
  if (tidy(now.birthplace) !== tidy(opened.birthplace)) changes.birthplace = read.birthplace;
  if (effectiveLife(now, rule) !== effectiveLife(opened, rule)) {
    changes.living = read.living;
    changes.deathYear = read.deathYear;
  } else if (!read.living && now.deathYear.trim() !== opened.deathYear.trim()) {
    // GPT review round 2: the form shows "has died" with this year; the latest person may be living again (Undo), so
    // living goes with the year and the record never holds a living person with a death year.
    changes.living = false;
    changes.deathYear = read.deathYear;
  }
  if (wasPlaceholder) changes.placeholder = false;
  return changes;
}

/** The errors without the one of a field that was just changed (N5: an error goes as soon as its field changes). */
export function withoutError<K extends string>(errors: Partial<Record<K, string>>, field: K | null): Partial<Record<K, string>> {
  if (field === null || errors[field] === undefined) return errors;
  const next = { ...errors };
  delete next[field];
  return next;
}
