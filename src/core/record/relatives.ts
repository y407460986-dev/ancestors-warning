// R3 attachParent and R4 addRelative: building the family one relative at a time. "Unknown father" placeholders let
// brothers and sisters share both parents, and give way when the real parent is recorded.
import { addParentLink, addPerson, mergePeople, parentsOf, updatePerson } from '../graph';
import type { Family, Person, PersonId, PersonInput, Result, Sex } from '../graph';
import { fail, ok, quoteId } from './result';
import { compareIds } from './text';
import type { AddRelativeRequest } from './types';

export const PLACEHOLDER_NAMES: Readonly<Record<Sex, string>> = Object.freeze({
  male: 'Unknown father',
  female: 'Unknown mother',
  unknown: 'Unknown parent',
});

function getPerson(family: Family, id: PersonId): Person | undefined {
  return Object.hasOwn(family.people, id) ? family.people[id] : undefined;
}

/** R3 step 4 rank of a placeholder parent for a new parent, or null when it is not used. */
function placeholderRank(placeholder: Person, parent: Person): number | null {
  if (placeholder.sex === parent.sex) return 0;
  if (placeholder.sex === 'unknown') return 1;
  if (parent.sex === 'unknown') return 2;
  return null;
}

/** R3: makes `parentId` a parent of `childId`, replacing a placeholder parent when the child has two. */
export function attachParent(family: Family, parentId: PersonId, childId: PersonId): Result<Family> {
  const parent = getPerson(family, parentId);
  const child = getPerson(family, childId);
  if (parent === undefined || child === undefined) {
    const missing = parent === undefined ? parentId : childId;
    return fail('unknown-person', `No person with id ${quoteId(missing)} in this family.`);
  }
  if (parentId === childId) return fail('self-link', `${quoteId(parentId)} cannot be their own parent.`);

  if (family.parentLinks.some((link) => link.parentId === parentId && link.childId === childId)) return ok(family);

  const parents = parentsOf(family, childId);
  if (parents.length < 2) return addParentLink(family, parentId, childId);

  const candidates = parents
    .map((id) => family.people[id] as Person)
    .filter((person) => person.placeholder === true)
    .map((person) => ({ id: person.id, rank: placeholderRank(person, parent) }))
    .filter((candidate): candidate is { id: PersonId; rank: number } => candidate.rank !== null)
    .sort((a, b) => a.rank - b.rank || compareIds(a.id, b.id));
  const chosen = candidates[0];
  if (chosen === undefined) {
    return fail('too-many-parents', `${quoteId(childId)} already has two recorded parents and no placeholder to replace.`);
  }

  if (parent.birthYear !== undefined && child.birthYear !== undefined && parent.birthYear >= child.birthYear) {
    return fail('parent-not-older', `${quoteId(parentId)} must be born before ${quoteId(childId)} to be their parent.`);
  }

  const merged = mergePeople(family, parentId, chosen.id);
  if (!merged.ok) return merged;
  // mergePeople fills the parent's missing `placeholder` from the placeholder (true); give back the parent's own
  // value, and remove the key when the parent did not have one (`undefined` clears an optional field).
  return updatePerson(merged.value, parentId, { placeholder: parent.placeholder });
}

function oppositeSex(sex: Sex): Sex {
  return sex === 'male' ? 'female' : sex === 'female' ? 'male' : 'unknown';
}

function placeholderInput(sex: Sex): PersonInput {
  return { name: PLACEHOLDER_NAMES[sex], sex, living: false, placeholder: true };
}

function addSibling(family: Family, request: AddRelativeRequest): Result<Family> {
  const { anchorId, id, person } = request;
  const parents = parentsOf(family, anchorId);
  const missing = 2 - parents.length;

  const offered = Array.isArray(request.placeholderIds) ? request.placeholderIds : [];
  if (offered.length < missing) {
    return fail('invalid-schema', `A sibling of ${quoteId(anchorId)} needs ${missing} placeholder parent ids.`);
  }
  const placeholderIds = offered.slice(0, Math.max(0, missing));
  const seen = new Set<PersonId>();
  for (const placeholderId of placeholderIds) {
    if (Object.hasOwn(family.people, placeholderId) || placeholderId === id || seen.has(placeholderId)) {
      return fail('duplicate-id', `The placeholder id ${quoteId(placeholderId)} is already used.`);
    }
    seen.add(placeholderId);
  }

  const existing = parents[0] === undefined ? undefined : (family.people[parents[0]] as Person);
  const sexes: Sex[] = existing === undefined ? ['male', 'female'] : [oppositeSex(existing.sex)];

  let next = family;
  for (const [index, placeholderId] of placeholderIds.entries()) {
    const added = addPerson(next, placeholderId, placeholderInput(sexes[index] ?? 'unknown'));
    if (!added.ok) return added;
    const linked = attachParent(added.value, placeholderId, anchorId);
    if (!linked.ok) return linked;
    next = linked.value;
  }

  const added = addPerson(next, id, person);
  if (!added.ok) return added;
  next = added.value;

  for (const parentId of parentsOf(next, anchorId)) {
    const linked = attachParent(next, parentId, id);
    if (!linked.ok) return linked;
    next = linked.value;
  }
  return ok(next);
}

/** R4: adds `request.person` as the anchor's parent, child or sibling. */
export function addRelative(family: Family, request: AddRelativeRequest): Result<Family> {
  const { anchorId, relation, id, person } = request;
  if (!Object.hasOwn(family.people, anchorId)) {
    return fail('unknown-person', `No person with id ${quoteId(anchorId)} in this family.`);
  }

  if (relation === 'parent' || relation === 'child') {
    const added = addPerson(family, id, person);
    if (!added.ok) return added;
    return relation === 'parent' ? attachParent(added.value, id, anchorId) : attachParent(added.value, anchorId, id);
  }
  if (relation === 'sibling') return addSibling(family, request);
  return fail('invalid-schema', 'The relation must be parent, child or sibling.');
}
