// Everything the rules need to know about "me", computed once per evaluation.
import { relationshipDegree } from '../graph';
import type { Degree, Family, Person, PersonId } from '../graph';

export interface RuleContext {
  readonly family: Family;
  readonly meId: PersonId;
  readonly me: Person;
  /** Degree from me to the person (cached `relationshipDegree(family, meId, id)`). */
  degreeOf(id: PersonId): Degree;
  /** Blood relatives of me: degree 1, 2, 3 or 'distant', excluding me, sorted by id. Never 'unrelated'. */
  readonly bloodRelatives: readonly Person[];
}

export function isBloodDegree(degree: Degree): boolean {
  return degree === 1 || degree === 2 || degree === 3 || degree === 'distant';
}

/** Plain UTF-16 code-unit order, independent of locale. */
export function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Returns null when the family has no "me" (then no rule can apply). */
export function createRuleContext(family: Family): RuleContext | null {
  const meId = family.meId;
  if (meId === null || !Object.hasOwn(family.people, meId)) return null;

  const degrees = new Map<PersonId, Degree>();
  for (const id of Object.keys(family.people)) degrees.set(id, relationshipDegree(family, meId, id));

  const bloodRelatives = Object.keys(family.people)
    .filter((id) => isBloodDegree(degrees.get(id) ?? 'unrelated'))
    .sort(compareStrings)
    .map((id) => family.people[id] as Person);

  return {
    family,
    meId,
    me: family.people[meId] as Person,
    degreeOf: (id) => degrees.get(id) ?? relationshipDegree(family, meId, id),
    bloodRelatives,
  };
}
