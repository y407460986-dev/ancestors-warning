// Families for the flow tests, built with the core functions only (every person invented).
import { addPerson, createFamily, setMe } from '../../core/graph';
import type { Family, PersonId, PersonInput } from '../../core/graph';
import { addRelative, createRecord } from '../../core/record';
import type { FamilyRecord } from '../../core/record';
import { relationOf } from './index';
import type { RelationWord } from './index';

function must(result: { ok: true; value: Family } | { ok: false; error: { code: string; message: string } }): Family {
  if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
  return result.value;
}

/** A family with only "me" (living, id `me`). */
export function meOnly(person: Partial<PersonInput> = {}): Family {
  const added = must(addPerson(createFamily(), 'me', { name: 'Alex Fictional', sex: 'unknown', living: true, ...person }));
  return must(setMe(added, 'me'));
}

/** Adds `word` of `anchorId` with the given id (placeholder ids `<id>-a`, `<id>-b`); throws when it cannot. */
export function withRelative(family: Family, anchorId: PersonId, word: RelationWord, id: PersonId, person: Partial<PersonInput> = {}): Family {
  const { relation, sex } = relationOf(word);
  return must(
    addRelative(family, {
      anchorId,
      relation,
      id,
      person: { name: `Fictional ${id}`, sex, living: false, ...person },
      placeholderIds: [`${id}-a`, `${id}-b`],
    }),
  );
}

/** A record around a family. */
export function recordOf(family: Family): FamilyRecord {
  return { ...createRecord(), family };
}

/** A person who is not connected to anyone. */
export function withStranger(family: Family, id: PersonId, person: Partial<PersonInput> = {}): Family {
  return must(addPerson(family, id, { name: `Fictional ${id}`, sex: 'unknown', living: false, ...person }));
}
