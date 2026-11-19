// Merges two records the user has confirmed are the same person. Never called automatically.
import { getPerson, isAcyclic, quoteId, unique, uniqueLinks } from './graph-utils';
import { fail, ok } from './result';
import type { Condition, Family, Person, PersonId, Result } from './types';

function mergeRecords(keep: Person, drop: Person): Person {
  const seenConditionIds = new Set<string>();
  const conditions: Condition[] = [];
  for (const condition of [...keep.conditions, ...drop.conditions]) {
    if (seenConditionIds.has(condition.id)) continue;
    seenConditionIds.add(condition.id);
    conditions.push(condition);
  }

  // Keep's fields win; each missing optional field is filled from drop. Fields are written in the same order as
  // the validator writes them, so exporting a merged family gives the same text after an import.
  const merged: Person = {
    id: keep.id,
    name: keep.name,
    sex: keep.sex,
    living: keep.living,
    conditions,
    sourceIds: unique([...keep.sourceIds, ...drop.sourceIds]),
  };
  const birthYear = keep.birthYear ?? drop.birthYear;
  const deathYear = keep.deathYear ?? drop.deathYear;
  const birthplace = keep.birthplace ?? drop.birthplace;
  const placeholder = keep.placeholder ?? drop.placeholder;
  if (birthYear !== undefined) merged.birthYear = birthYear;
  if (deathYear !== undefined) merged.deathYear = deathYear;
  if (birthplace !== undefined) merged.birthplace = birthplace;
  if (placeholder !== undefined) merged.placeholder = placeholder;
  return merged;
}

export function mergePeople(family: Family, keepId: PersonId, dropId: PersonId): Result<Family> {
  const keep = getPerson(family, keepId);
  const drop = getPerson(family, dropId);
  if (keep === undefined || drop === undefined) {
    const missing = keep === undefined ? keepId : dropId;
    return fail('unknown-person', `No person with id ${quoteId(missing)} in this family.`);
  }
  if (keepId === dropId) return fail('self-link', `Cannot merge ${quoteId(keepId)} with themselves.`);

  const rewire = (id: PersonId): PersonId => (id === dropId ? keepId : id);
  const parentLinks = uniqueLinks(
    family.parentLinks.map((link) => ({ parentId: rewire(link.parentId), childId: rewire(link.childId) })),
  );

  const parentCount = new Map<PersonId, number>();
  for (const { childId } of parentLinks) {
    const count = (parentCount.get(childId) ?? 0) + 1;
    if (count > 2) {
      return fail('too-many-parents', `After merging, ${quoteId(childId)} would have more than two parents.`);
    }
    parentCount.set(childId, count);
  }

  // A rewired self-link means keep and drop were parent and child; isAcyclic also reports it as a cycle.
  if (!isAcyclic(parentLinks)) {
    return fail('cycle', `Merging ${quoteId(dropId)} into ${quoteId(keepId)} would make someone their own ancestor.`);
  }

  const merged = mergeRecords(keep, drop);
  const people = Object.fromEntries(
    Object.entries(family.people)
      .filter(([id]) => id !== dropId)
      .map(([id, person]): [PersonId, Person] => [id, id === keepId ? merged : person]),
  );
  return ok({
    ...family,
    meId: family.meId === dropId ? keepId : family.meId,
    people,
    parentLinks,
  });
}
