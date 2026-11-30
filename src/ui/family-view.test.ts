// U3: the people list order and what each row says.
import { describe, expect, it } from 'vitest';
import { addParentLink, addPerson, createFamily, setMe } from '../core/graph';
import type { Family, PersonInput, Result } from '../core/graph';
import { addRelative } from '../core/record';
import { linkedNames, newlyRecordedDead, peopleInOrder, yearsText } from './family-view';

function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(result.error.code);
  return result.value;
}

function person(name: string, extra: Partial<PersonInput> = {}): PersonInput {
  return { name, sex: 'unknown', living: false, ...extra };
}

function family(): Family {
  let f = unwrap(addPerson(createFamily(), 'me', person('Fictional Me', { sex: 'female', living: true })));
  f = unwrap(setMe(f, 'me'));
  f = unwrap(addRelative(f, { anchorId: 'me', relation: 'parent', id: 'mum', person: person('Fictional Mum', { sex: 'female' }) }));
  f = unwrap(addRelative(f, { anchorId: 'mum', relation: 'parent', id: 'gran', person: person('Fictional Gran', { sex: 'female' }) }));
  f = unwrap(addRelative(f, { anchorId: 'gran', relation: 'parent', id: 'ggm', person: person('Fictional Great-gran', { sex: 'female' }) }));
  f = unwrap(addRelative(f, { anchorId: 'me', relation: 'child', id: 'kid', person: person('Fictional Kid', { sex: 'male' }) }));
  f = unwrap(addRelative(f, { anchorId: 'me', relation: 'sibling', id: 'bro', person: person('Fictional Bro', { sex: 'male' }), placeholderIds: ['ph1'] }));
  f = unwrap(addPerson(f, 'spouse', person('Fictional Spouse', { sex: 'male' })));
  f = unwrap(addParentLink(f, 'spouse', 'kid'));
  return f;
}

describe('peopleInOrder (U3)', () => {
  it('lists ancestors first by down − up, then name, then id, with their kinship labels', () => {
    const rows = peopleInOrder(family(), 'me');
    expect(rows.map((row) => [row.person.id, row.label])).toEqual([
      ['ggm', "great-grandmother (mother's side)"],
      ['gran', "grandmother (mother's side)"],
      ['mum', 'mother'],
      ['ph1', 'father'],
      ['bro', 'brother'],
      ['me', 'you'],
      ['spouse', 'not a blood relative'],
      ['kid', 'son'],
    ]);
  });

  it('includes placeholders and shows years or "living"', () => {
    const f = family();
    expect(f.people.ph1).toMatchObject({ name: 'Unknown father', placeholder: true });
    expect(yearsText(f.people.me!)).toBe('living');
    expect(yearsText({ ...f.people.gran!, birthYear: 1880, deathYear: 1950 })).toBe('born 1880 · died 1950');
    expect(yearsText({ ...f.people.gran!, birthYear: 1880 })).toBe('born 1880 · has died');
    expect(yearsText(f.people.gran!)).toBe('years not recorded');
    expect(yearsText({ ...f.people.me!, birthYear: 1990 })).toBe('born 1990 · living');
  });

  it('names the linked people for the delete confirmation', () => {
    expect(linkedNames(family(), 'me').sort()).toEqual(['Fictional Kid', 'Fictional Mum', 'Unknown father']);
  });
});

describe('newlyRecordedDead (Step 11, the blackout)', () => {
  it('finds new dead people and placeholders that now have a name, never the living or new placeholders', () => {
    const before = family();
    let after = unwrap(addRelative(before, { anchorId: 'gran', relation: 'parent', id: 'ggf', person: person('Fictional Great-grandad', { sex: 'male' }) }));
    after = unwrap(addRelative(after, { anchorId: 'me', relation: 'child', id: 'kid2', person: person('Fictional Kid Two', { living: true }) }));
    after = {
      ...after,
      people: {
        ...after.people,
        ph1: { ...(after.people.ph1 as NonNullable<Family['people'][string]>), name: 'Fictional Dad', placeholder: false },
      },
    };
    expect(newlyRecordedDead(before, after)).toEqual(['ph1', 'ggf']);
    expect(newlyRecordedDead(before, before)).toEqual([]);
    expect(newlyRecordedDead(after, after)).toEqual([]);
  });

  it('leaves out a named placeholder who is still living, and people who were already recorded', () => {
    const before = family();
    const ph1 = before.people.ph1 as NonNullable<Family['people'][string]>;
    const living = { ...before, people: { ...before.people, ph1: { ...ph1, placeholder: false, living: true } } };
    expect(newlyRecordedDead(before, living)).toEqual([]);
    const renamed = { ...before, people: { ...before.people, gran: { ...(before.people.gran as typeof ph1), name: 'Fictional Granny' } } };
    expect(newlyRecordedDead(before, renamed)).toEqual([]);
  });
});
