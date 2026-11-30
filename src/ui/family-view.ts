// What the family screens show about each person: the U3 order, kinship labels, years, links. Pure; no React.
import { childrenOf, parentsOf } from '../core/graph';
import type { Family, Person, PersonId } from '../core/graph';
import { kinshipOf } from '../core/record';
import type { Kinship } from '../core/record';
import { familyRecordCopy as copy } from '../content/family-record';

export interface PersonRow {
  person: Person;
  kinship: Kinship;
  label: string;
}

function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** The person's kinship label from me, e.g. "grandmother (mother's side)". */
export function kinshipLabelFor(family: Family, meId: PersonId | null, id: PersonId): string {
  const person = family.people[id];
  if (person === undefined || !Object.hasOwn(family.people, id)) return '';
  return copy.kinshipLabel(kinshipOf(family, meId ?? '', id), person.sex);
}

/** U3: every person, ancestors first (`down − up` ascending), then name, then id. */
export function peopleInOrder(family: Family, meId: PersonId | null): PersonRow[] {
  return Object.values(family.people)
    .map((person) => {
      const kinship = kinshipOf(family, meId ?? '', person.id);
      return { person, kinship, label: copy.kinshipLabel(kinship, person.sex) };
    })
    .sort(
      (a, b) =>
        a.kinship.down - a.kinship.up - (b.kinship.down - b.kinship.up) ||
        a.person.name.localeCompare(b.person.name, 'en') ||
        compareIds(a.person.id, b.person.id),
    );
}

/** "born 1846 · died 1912", "born 1990 · living", "living", "died 1912", or "years not recorded". */
export function yearsText(person: Person): string {
  const parts: string[] = [];
  if (person.birthYear !== undefined) parts.push(copy.people.born(person.birthYear));
  if (person.living) parts.push(copy.people.living);
  else if (person.deathYear !== undefined) parts.push(copy.people.died(person.deathYear));
  else if (parts.length > 0) parts.push(copy.people.deceased);
  return parts.length === 0 ? copy.people.yearsUnknown : parts.join(' · ');
}

/** Names of the people linked to this person as parents or children (for the delete confirmation). */
export function linkedNames(family: Family, id: PersonId): string[] {
  return [...parentsOf(family, id), ...childrenOf(family, id)]
    .filter((other, index, all) => all.indexOf(other) === index)
    .map((other) => family.people[other]?.name ?? '')
    .filter((name) => name !== '');
}

export interface PersonOption {
  id: PersonId;
  label: string;
}

/** Everyone, as "Name (kinship label)", in the U3 order. */
export function personOptions(family: Family, meId: PersonId | null): PersonOption[] {
  return peopleInOrder(family, meId).map(({ person, label }) => ({ id: person.id, label: `${person.name} (${label})` }));
}

/**
 * Step 11: the people a change newly recorded as dead, in the order of `Object.keys(after.people)`: someone new who
 * is neither living nor a placeholder, or a placeholder that now is a recorded person who died. The blackout reveals
 * their faces.
 */
export function newlyRecordedDead(before: Family, after: Family): PersonId[] {
  return Object.keys(after.people).filter((id) => {
    const person = after.people[id];
    if (person === undefined || person.living || person.placeholder === true) return false;
    if (!Object.hasOwn(before.people, id)) return true;
    return before.people[id]?.placeholder === true;
  });
}

export function hasMe(family: Family): boolean {
  return family.meId !== null && Object.hasOwn(family.people, family.meId);
}
