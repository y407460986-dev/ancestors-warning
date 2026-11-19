import { describe, expect, it } from 'vitest';
import { addPerson, createFamily, removePerson, setMe, updatePerson } from './index';
import type { Family } from './index';
import { build, deepFreeze, input, unwrap } from './test-fixtures';

describe('createFamily (G1)', () => {
  it('returns an empty version-1 family', () => {
    expect(createFamily()).toStrictEqual({ version: 1, meId: null, people: {}, parentLinks: [] });
  });

  it('returns a fresh object each time', () => {
    expect(createFamily()).not.toBe(createFamily());
  });
});

describe('addPerson (G1)', () => {
  it('adds the person and defaults conditions and sourceIds to []', () => {
    const family = unwrap(addPerson(createFamily(), 'p1', { name: 'Ada', sex: 'female', living: true }));
    expect(family.people.p1).toStrictEqual({
      id: 'p1',
      name: 'Ada',
      sex: 'female',
      living: true,
      conditions: [],
      sourceIds: [],
    });
  });

  it('keeps every given field', () => {
    const condition = { id: 'c1', originalText: 'dropsy', certainty: 'probable' as const, ageAtDeath: 61 };
    const family = unwrap(
      addPerson(createFamily(), 'p1', {
        name: 'Abel',
        sex: 'male',
        birthYear: 1862,
        deathYear: 1923,
        birthplace: 'Ohio',
        living: false,
        placeholder: false,
        conditions: [condition],
        sourceIds: ['s1'],
      }),
    );
    expect(family.people.p1).toStrictEqual({
      id: 'p1',
      name: 'Abel',
      sex: 'male',
      birthYear: 1862,
      deathYear: 1923,
      birthplace: 'Ohio',
      living: false,
      placeholder: false,
      conditions: [condition],
      sourceIds: ['s1'],
    });
  });

  it('does not store optional fields passed as undefined', () => {
    const family = unwrap(addPerson(createFamily(), 'p1', input({ birthYear: undefined })));
    expect(Object.hasOwn(family.people.p1 as object, 'birthYear')).toBe(false);
  });

  it('fails with duplicate-id when the id exists', () => {
    const family = build(['p1']);
    const result = addPerson(family, 'p1', input());
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('duplicate-id');
  });

  it.each([
    ['empty id', '', 'Ada'],
    ['empty name', 'p1', ''],
    ['whitespace-only name', 'p1', '   \t '],
  ])('fails with invalid-schema for an %s', (_label, id, name) => {
    const result = addPerson(createFamily(), id, input({ name }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('invalid-schema');
  });

  it('fails with invalid-schema for ill-typed fields', () => {
    const bad = [
      { ...input(), sex: 'other' },
      { ...input(), living: 'yes' },
      { ...input(), birthYear: 1900.5 },
      { ...input(), birthYear: Number.NaN },
      { ...input(), conditions: [{ id: 'c1', originalText: 'x', certainty: 'sure' }] },
      { ...input(), sourceIds: [1] },
    ];
    for (const value of bad) {
      const result = addPerson(createFamily(), 'p1', value as never);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.code).toBe('invalid-schema');
    }
  });

  it('treats ids such as __proto__ and constructor as plain data', () => {
    let family = createFamily();
    for (const id of ['__proto__', 'constructor', 'toString']) {
      family = unwrap(addPerson(family, id, input({ name: id })));
    }
    expect(Object.keys(family.people).sort()).toEqual(['__proto__', 'constructor', 'toString']);
    expect(Object.getPrototypeOf(family.people)).toBe(Object.prototype);
    expect(family.people.__proto__?.name).toBe('__proto__');
  });

  it('reports unknown-person (not a crash) for prototype ids that are not in the family', () => {
    const result = updatePerson(createFamily(), 'constructor', { name: 'X' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('unknown-person');
  });
});

describe('updatePerson (G1)', () => {
  const base = (): Family =>
    unwrap(addPerson(createFamily(), 'p1', input({ name: 'Ada', birthYear: 1900, birthplace: 'Cork' })));

  it('replaces patched fields and keeps the others', () => {
    const family = unwrap(updatePerson(base(), 'p1', { name: 'Ada Byrne', deathYear: 1970 }));
    expect(family.people.p1).toStrictEqual({
      id: 'p1',
      name: 'Ada Byrne',
      sex: 'unknown',
      birthYear: 1900,
      deathYear: 1970,
      birthplace: 'Cork',
      living: false,
      conditions: [],
      sourceIds: [],
    });
  });

  it('never changes the id, even if the patch carries one', () => {
    const family = unwrap(updatePerson(base(), 'p1', { id: 'other' } as never));
    expect(family.people.p1?.id).toBe('p1');
    expect(Object.keys(family.people)).toEqual(['p1']);
  });

  it('clears an optional field set to undefined and ignores undefined for a required field', () => {
    const family = unwrap(updatePerson(base(), 'p1', { birthplace: undefined, name: undefined }));
    expect(Object.hasOwn(family.people.p1 as object, 'birthplace')).toBe(false);
    expect(family.people.p1?.name).toBe('Ada');
  });

  it('fails with unknown-person for a missing id', () => {
    const result = updatePerson(base(), 'nobody', { name: 'X' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('unknown-person');
  });

  it('fails with invalid-schema when the patch makes the name blank', () => {
    const result = updatePerson(base(), 'p1', { name: '  ' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('invalid-schema');
  });
});

describe('removePerson (G1)', () => {
  it('removes the person and every link that mentions them', () => {
    const family = build(['g', 'p', 'k', 'x'], ['g>p', 'p>k', 'x>k']);
    const after = removePerson(family, 'p');
    expect(Object.keys(after.people).sort()).toEqual(['g', 'k', 'x']);
    expect(after.parentLinks).toEqual([{ parentId: 'x', childId: 'k' }]);
  });

  it('sets meId to null when "me" is removed', () => {
    const family = unwrap(setMe(build(['me', 'mum'], ['mum>me']), 'me'));
    expect(removePerson(family, 'me').meId).toBeNull();
  });

  it('keeps meId when someone else is removed', () => {
    const family = unwrap(setMe(build(['me', 'mum'], ['mum>me']), 'me'));
    expect(removePerson(family, 'mum').meId).toBe('me');
  });

  it('returns an equal family for an unknown id', () => {
    const family = build(['a', 'b'], ['a>b']);
    expect(removePerson(family, 'nobody')).toStrictEqual(family);
  });
});

describe('setMe (G1)', () => {
  it('sets meId', () => {
    expect(unwrap(setMe(build(['a']), 'a')).meId).toBe('a');
  });

  it('fails with unknown-person for a missing id', () => {
    const result = setMe(build(['a']), 'b');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('unknown-person');
  });
});

describe('immutability (G2)', () => {
  it('never mutates deep-frozen inputs', () => {
    const family = deepFreeze(build(['a', 'b'], ['a>b']));
    const snapshot = structuredClone(family);
    const frozenInput = deepFreeze(input({ conditions: [{ id: 'c', originalText: 'x', certainty: 'possible' }] }));

    const added = unwrap(addPerson(family, 'c', frozenInput));
    const updated = unwrap(updatePerson(family, 'a', deepFreeze({ name: 'New', birthYear: 1900 })));
    const removed = removePerson(family, 'a');
    const withMe = unwrap(setMe(family, 'b'));

    expect(family).toStrictEqual(snapshot);
    for (const next of [added, updated, removed, withMe]) expect(next).not.toBe(family);
  });
});
