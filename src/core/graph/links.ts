import { getPerson, hasPerson, parentMap, quoteId, unique } from './graph-utils';
import { fail, ok } from './result';
import type { Family, PersonId, Result } from './types';

export function parentsOf(family: Family, id: PersonId): PersonId[] {
  return unique(family.parentLinks.filter((link) => link.childId === id).map((link) => link.parentId));
}

export function childrenOf(family: Family, id: PersonId): PersonId[] {
  return unique(family.parentLinks.filter((link) => link.parentId === id).map((link) => link.childId));
}

/** Every ancestor once, nearest generations first, excluding the person. Iterative breadth-first search. */
export function ancestorsOf(family: Family, id: PersonId): PersonId[] {
  if (!hasPerson(family, id)) return [];
  const parents = parentMap(family.parentLinks);
  const seen = new Set<PersonId>([id]);
  const queue: PersonId[] = [id];
  const ancestors: PersonId[] = [];
  for (let i = 0; i < queue.length; i++) {
    for (const parent of parents.get(queue[i] as PersonId) ?? []) {
      if (seen.has(parent)) continue;
      seen.add(parent);
      ancestors.push(parent);
      queue.push(parent);
    }
  }
  return ancestors;
}

/** Checks run in the contract's order; the first failure wins. */
export function addParentLink(family: Family, parentId: PersonId, childId: PersonId): Result<Family> {
  const parent = getPerson(family, parentId);
  const child = getPerson(family, childId);
  if (parent === undefined || child === undefined) {
    const missing = parent === undefined ? parentId : childId;
    return fail('unknown-person', `No person with id ${quoteId(missing)} in this family.`);
  }
  if (parentId === childId) {
    return fail('self-link', `${quoteId(parentId)} cannot be their own parent.`);
  }
  if (family.parentLinks.some((link) => link.parentId === parentId && link.childId === childId)) {
    return fail('duplicate-link', `${quoteId(parentId)} is already a recorded parent of ${quoteId(childId)}.`);
  }
  if (parentsOf(family, childId).length >= 2) {
    return fail('too-many-parents', `${quoteId(childId)} already has two recorded parents.`);
  }
  if (ancestorsOf(family, parentId).includes(childId)) {
    return fail(
      'cycle',
      `${quoteId(childId)} is an ancestor of ${quoteId(parentId)}, so this link would make someone their own ancestor.`,
    );
  }
  if (parent.birthYear !== undefined && child.birthYear !== undefined && parent.birthYear >= child.birthYear) {
    return fail('parent-not-older', `${quoteId(parentId)} must be born before ${quoteId(childId)} to be their parent.`);
  }
  return ok({ ...family, parentLinks: [...family.parentLinks, { parentId, childId }] });
}

export function removeParentLink(family: Family, parentId: PersonId, childId: PersonId): Family {
  const remaining = family.parentLinks.filter((link) => link.parentId !== parentId || link.childId !== childId);
  if (remaining.length === family.parentLinks.length) return family;
  return { ...family, parentLinks: remaining };
}
