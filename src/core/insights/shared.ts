// Small helpers shared by the insights rules. Not part of the public API.
import { relationshipDegree } from '../graph';
import type { Degree, Family, Person, PersonId } from '../graph';

/** Plain string order: UTF-16 code units with `<` and `>`, never `localeCompare`. */
export function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Me, or null when `meId` is null or names nobody. Own keys only, so an id such as "__proto__" works. */
export function meOf(family: Family): Person | null {
  const meId = family.meId;
  if (meId === null || !Object.hasOwn(family.people, meId)) return null;
  return family.people[meId] as Person;
}

/** Every person's id with their degree from me, `relationshipDegree(family, meId, id)`, in key order. */
export function degreesFrom(family: Family, meId: PersonId): Array<[PersonId, Degree]> {
  return Object.keys(family.people).map((id) => [id, relationshipDegree(family, meId, id)]);
}
