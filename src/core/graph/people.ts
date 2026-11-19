import { getPerson, hasPerson, quoteId } from './graph-utils';
import { fail, ok } from './result';
import type { Family, Person, PersonId, PersonInput, Result } from './types';
import { OPTIONAL_PERSON_KEYS, PATCHABLE_PERSON_KEYS, checkPerson } from './validate';

const OPTIONAL_KEYS: ReadonlySet<string> = new Set(OPTIONAL_PERSON_KEYS);

export function createFamily(): Family {
  return { version: 1, meId: null, people: {}, parentLinks: [] };
}

export function addPerson(family: Family, id: PersonId, input: PersonInput): Result<Family> {
  if (hasPerson(family, id)) return fail('duplicate-id', `A person with id ${quoteId(id)} already exists.`);

  const source: Partial<PersonInput> = typeof input === 'object' && input !== null ? input : {};
  const checked = checkPerson(
    { ...source, id, conditions: source.conditions ?? [], sourceIds: source.sourceIds ?? [] },
    'person',
  );
  if (!checked.ok) return fail('invalid-schema', checked.message);

  // A computed key creates an own property even for ids such as "__proto__".
  return ok({ ...family, people: { ...family.people, [id]: checked.value } });
}

export function updatePerson(
  family: Family,
  id: PersonId,
  patch: Partial<Omit<Person, 'id'>>,
): Result<Family> {
  const current = getPerson(family, id);
  if (current === undefined) return fail('unknown-person', `No person with id ${quoteId(id)} in this family.`);

  const next: Record<string, unknown> = { ...current };
  const changes: Record<string, unknown> = typeof patch === 'object' && patch !== null ? patch : {};
  for (const key of PATCHABLE_PERSON_KEYS) {
    if (!Object.hasOwn(changes, key)) continue;
    const value = changes[key];
    if (value === undefined) {
      // `undefined` clears an optional field and leaves a required one as it is.
      if (OPTIONAL_KEYS.has(key)) delete next[key];
    } else {
      next[key] = value;
    }
  }
  next.id = id;

  const checked = checkPerson(next, 'person');
  if (!checked.ok) return fail('invalid-schema', checked.message);
  return ok({ ...family, people: { ...family.people, [id]: checked.value } });
}

export function removePerson(family: Family, id: PersonId): Family {
  if (!hasPerson(family, id)) return family;
  return {
    ...family,
    meId: family.meId === id ? null : family.meId,
    people: Object.fromEntries(Object.entries(family.people).filter(([key]) => key !== id)),
    parentLinks: family.parentLinks.filter((link) => link.parentId !== id && link.childId !== id),
  };
}

export function setMe(family: Family, id: PersonId): Result<Family> {
  if (!hasPerson(family, id)) return fail('unknown-person', `No person with id ${quoteId(id)} in this family.`);
  return ok({ ...family, meId: id });
}
