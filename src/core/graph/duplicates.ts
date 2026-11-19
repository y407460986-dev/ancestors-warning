// Suggests pairs of records that may be the same person. Read-only: nothing is ever merged here.
import type { Family, Person, PersonId } from './types';

const COMBINING_MARKS = /\p{M}/gu;
const IGNORED_PUNCTUATION = /[.,'"-]/g;
const WHITESPACE_RUN = /\s+/g;

/**
 * Lower-case, remove Unicode diacritics, remove the characters . , ' " -, collapse whitespace, trim.
 * Internal; exported for unit tests.
 */
export function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(COMBINING_MARKS, '')
    .replace(IGNORED_PUNCTUATION, '')
    .replace(WHITESPACE_RUN, ' ')
    .trim();
}

function birthYearsCompatible(a: Person, b: Person): boolean {
  return a.birthYear === undefined || b.birthYear === undefined || Math.abs(a.birthYear - b.birthYear) <= 2;
}

function birthplacesCompatible(a: Person, b: Person): boolean {
  return (
    a.birthplace === undefined ||
    b.birthplace === undefined ||
    normalizeForMatch(a.birthplace) === normalizeForMatch(b.birthplace)
  );
}

/** Plain UTF-16 code-unit order, independent of locale. */
function compareIds(a: PersonId, b: PersonId): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function findPossibleDuplicates(family: Family): Array<[PersonId, PersonId]> {
  const people = Object.values(family.people).sort((a, b) => compareIds(a.id, b.id));

  const byName = new Map<string, Person[]>();
  for (const person of people) {
    const key = normalizeForMatch(person.name);
    const group = byName.get(key);
    if (group === undefined) byName.set(key, [person]);
    else group.push(person);
  }

  const pairs: Array<[PersonId, PersonId]> = [];
  for (const group of byName.values()) {
    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) {
        const a = group[i] as Person;
        const b = group[j] as Person;
        if (birthYearsCompatible(a, b) && birthplacesCompatible(a, b)) pairs.push([a.id, b.id]);
      }
    }
  }
  return pairs.sort((x, y) => compareIds(x[0], y[0]) || compareIds(x[1], y[1]));
}
