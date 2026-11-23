import { describe, expect, it } from 'vitest';
import { parentsOf } from '../graph';
import type { Family } from '../graph';
import { PLACEHOLDER_NAMES, addRelative, attachParent } from './index';
import { errorCode, familyOf, input, unwrap } from './test-fixtures';

/** A child with a placeholder father and a real mother, plus a brother who shares both. */
function withUnknownFather(): Family {
  return familyOf(
    {
      kid: { birthYear: 1950 },
      brother: { birthYear: 1952 },
      ph: { name: 'Unknown father', sex: 'male', placeholder: true },
      mum: { sex: 'female', birthYear: 1925 },
      dad: { sex: 'male', birthYear: 1920, birthplace: 'Ohio' },
    },
    ['ph>kid', 'mum>kid', 'ph>brother', 'mum>brother'],
  );
}

describe('R3 attachParent', () => {
  it('fails with unknown-person when either id is unknown, before self-link', () => {
    const family = familyOf({ a: {} });
    expect(errorCode(attachParent(family, 'x', 'a'))).toBe('unknown-person');
    expect(errorCode(attachParent(family, 'a', 'x'))).toBe('unknown-person');
    expect(errorCode(attachParent(family, 'x', 'x'))).toBe('unknown-person');
    expect(errorCode(attachParent(family, 'a', 'a'))).toBe('self-link');
  });

  it('returns an equal family when the link already exists', () => {
    const family = familyOf({ p: {}, c: {} }, ['p>c']);
    expect(unwrap(attachParent(family, 'p', 'c'))).toStrictEqual(family);
  });

  it('uses addParentLink when the child has fewer than 2 parents, passing its errors through', () => {
    const family = familyOf({ p: { birthYear: 1900 }, c: { birthYear: 1930 }, g: {} }, ['g>p']);
    expect(unwrap(attachParent(family, 'p', 'c')).parentLinks).toEqual([...family.parentLinks, { parentId: 'p', childId: 'c' }]);
    expect(errorCode(attachParent(family, 'c', 'p'))).toBe('parent-not-older');
    expect(errorCode(attachParent(familyOf({ a: {}, b: {} }, ['a>b']), 'b', 'a'))).toBe('cycle');
  });

  it('replaces a placeholder of the same sex, and the real parent takes all its children', () => {
    const next = unwrap(attachParent(withUnknownFather(), 'dad', 'kid'));
    expect(Object.hasOwn(next.people, 'ph')).toBe(false);
    expect(parentsOf(next, 'kid').sort()).toEqual(['dad', 'mum']);
    expect(parentsOf(next, 'brother').sort()).toEqual(['dad', 'mum']);
    expect(next.people.dad).toStrictEqual({
      id: 'dad',
      name: 'Fictional dad',
      sex: 'male',
      living: false,
      birthYear: 1920,
      birthplace: 'Ohio',
      conditions: [],
      sourceIds: [],
    });
  });

  it('gives the merged person back the parent\'s own placeholder value', () => {
    const base = withUnknownFather();
    const asFalse: Family = { ...base, people: { ...base.people, dad: { ...base.people.dad!, placeholder: false } } };
    expect(unwrap(attachParent(asFalse, 'dad', 'kid')).people.dad!.placeholder).toBe(false);
    const asTrue: Family = { ...base, people: { ...base.people, dad: { ...base.people.dad!, placeholder: true } } };
    expect(unwrap(attachParent(asTrue, 'dad', 'kid')).people.dad!.placeholder).toBe(true);
    expect(Object.hasOwn(unwrap(attachParent(base, 'dad', 'kid')).people.dad!, 'placeholder')).toBe(false);
  });

  it('ranks placeholders: same sex 0, unknown placeholder 1, unknown new parent 2', () => {
    // kid has two placeholders: m (male) and u (unknown).
    const family = familyOf(
      {
        kid: {},
        m: { sex: 'male', placeholder: true },
        u: { sex: 'unknown', placeholder: true },
        dad: { sex: 'male' },
        mum: { sex: 'female' },
        someone: { sex: 'unknown' },
      },
      ['m>kid', 'u>kid'],
    );
    // male → rank 0 for m, rank 1 for u → m is replaced.
    expect(parentsOf(unwrap(attachParent(family, 'dad', 'kid')), 'kid').sort()).toEqual(['dad', 'u']);
    // female → m not usable, u rank 1 → u is replaced.
    expect(parentsOf(unwrap(attachParent(family, 'mum', 'kid')), 'kid').sort()).toEqual(['m', 'mum']);
    // unknown → u rank 0 (same sex), m rank 2 → u is replaced.
    expect(parentsOf(unwrap(attachParent(family, 'someone', 'kid')), 'kid').sort()).toEqual(['m', 'someone']);
  });

  it('breaks rank ties by the smallest id in plain string order', () => {
    const family = familyOf(
      { kid: {}, b: { sex: 'male', placeholder: true }, B: { sex: 'male', placeholder: true }, dad: { sex: 'male' } },
      ['b>kid', 'B>kid'],
    );
    // 'B' (0x42) < 'b' (0x62).
    expect(parentsOf(unwrap(attachParent(family, 'dad', 'kid')), 'kid').sort()).toEqual(['b', 'dad']);
  });

  it('fails with too-many-parents when no placeholder can be used', () => {
    const real = familyOf({ kid: {}, p1: { sex: 'male' }, p2: { sex: 'female' }, x: { sex: 'male' } }, ['p1>kid', 'p2>kid']);
    expect(errorCode(attachParent(real, 'x', 'kid'))).toBe('too-many-parents');
    const female = familyOf(
      { kid: {}, ph: { sex: 'female', placeholder: true }, p2: { sex: 'female' }, x: { sex: 'male' } },
      ['ph>kid', 'p2>kid'],
    );
    expect(errorCode(attachParent(female, 'x', 'kid'))).toBe('too-many-parents');
    const notPlaceholder = familyOf(
      { kid: {}, ph: { sex: 'male', placeholder: false }, p2: { sex: 'female' }, x: { sex: 'male' } },
      ['ph>kid', 'p2>kid'],
    );
    expect(errorCode(attachParent(notPlaceholder, 'x', 'kid'))).toBe('too-many-parents');
  });

  it('fails with parent-not-older before merging when both birth years are known', () => {
    const family = withUnknownFather();
    const young: Family = { ...family, people: { ...family.people, dad: { ...family.people.dad!, birthYear: 1950 } } };
    expect(errorCode(attachParent(young, 'dad', 'kid'))).toBe('parent-not-older');
    const older: Family = { ...family, people: { ...family.people, dad: { ...family.people.dad!, birthYear: 1949 } } };
    expect(attachParent(older, 'dad', 'kid').ok).toBe(true);
  });

  it('passes mergePeople errors through', () => {
    // dad is a child of kid: merging dad into the placeholder parent of kid would make a cycle.
    const family = familyOf(
      { kid: {}, ph: { sex: 'male', placeholder: true }, mum: { sex: 'female' }, dad: { sex: 'male' } },
      ['ph>kid', 'mum>kid', 'kid>dad'],
    );
    expect(errorCode(attachParent(family, 'dad', 'kid'))).toBe('cycle');
  });
});

describe('R4 addRelative', () => {
  const me = () => familyOf({ me: { sex: 'female', birthYear: 1990, living: true } }, [], 'me');

  it('fails with unknown-person for an unknown anchor, and passes addPerson errors through', () => {
    expect(errorCode(addRelative(me(), { anchorId: 'x', relation: 'parent', id: 'p', person: input() }))).toBe(
      'unknown-person',
    );
    expect(errorCode(addRelative(me(), { anchorId: 'me', relation: 'child', id: 'me', person: input() }))).toBe(
      'duplicate-id',
    );
    expect(
      errorCode(addRelative(me(), { anchorId: 'me', relation: 'parent', id: 'p', person: input({ name: '  ' }) })),
    ).toBe('invalid-schema');
  });

  it('adds a parent through attachParent(id, anchor)', () => {
    const next = unwrap(addRelative(me(), { anchorId: 'me', relation: 'parent', id: 'mum', person: input({ sex: 'female' }) }));
    expect(parentsOf(next, 'me')).toEqual(['mum']);
    expect(next.people.mum!.name).toBe('Fictional person');
  });

  it('adds a child through attachParent(anchor, id), passing parent-not-older through', () => {
    const next = unwrap(addRelative(me(), { anchorId: 'me', relation: 'child', id: 'kid', person: input({ birthYear: 2020 }) }));
    expect(parentsOf(next, 'kid')).toEqual(['me']);
    expect(errorCode(addRelative(me(), { anchorId: 'me', relation: 'child', id: 'kid', person: input({ birthYear: 1990 }) }))).toBe(
      'parent-not-older',
    );
  });

  it('a parent added to someone with two placeholder parents replaces the matching placeholder', () => {
    let family = unwrap(addRelative(me(), { anchorId: 'me', relation: 'sibling', id: 'sis', person: input(), placeholderIds: ['p1', 'p2'] }));
    family = unwrap(addRelative(family, { anchorId: 'sis', relation: 'parent', id: 'mum', person: input({ sex: 'female' }) }));
    expect(Object.hasOwn(family.people, 'p2')).toBe(false);
    expect(parentsOf(family, 'me').sort()).toEqual(['mum', 'p1']);
    expect(parentsOf(family, 'sis').sort()).toEqual(['mum', 'p1']);
  });

  it('a sibling of someone with no parents gets placeholder father then mother', () => {
    const next = unwrap(
      addRelative(me(), { anchorId: 'me', relation: 'sibling', id: 'bro', person: input({ sex: 'male' }), placeholderIds: ['f', 'm', 'extra'] }),
    );
    expect(next.people.f).toStrictEqual({
      id: 'f',
      name: PLACEHOLDER_NAMES.male,
      sex: 'male',
      living: false,
      placeholder: true,
      conditions: [],
      sourceIds: [],
    });
    expect(next.people.m).toMatchObject({ name: 'Unknown mother', sex: 'female', placeholder: true, living: false });
    expect(Object.hasOwn(next.people, 'extra')).toBe(false);
    expect(parentsOf(next, 'me')).toEqual(['f', 'm']);
    expect(parentsOf(next, 'bro')).toEqual(['f', 'm']);
    expect(next.parentLinks).toEqual([
      { parentId: 'f', childId: 'me' },
      { parentId: 'm', childId: 'me' },
      { parentId: 'f', childId: 'bro' },
      { parentId: 'm', childId: 'bro' },
    ]);
  });

  it('a sibling of someone with one parent gets one placeholder of the opposite sex', () => {
    for (const [sex, expected] of [
      ['female', 'male'],
      ['male', 'female'],
      ['unknown', 'unknown'],
    ] as const) {
      const family = familyOf({ me: {}, p: { sex } }, ['p>me'], 'me');
      const next = unwrap(addRelative(family, { anchorId: 'me', relation: 'sibling', id: 'sib', person: input(), placeholderIds: ['ph', 'unused'] }));
      expect(next.people.ph).toMatchObject({ sex: expected, name: PLACEHOLDER_NAMES[expected], placeholder: true });
      expect(parentsOf(next, 'me')).toEqual(['p', 'ph']);
      expect(parentsOf(next, 'sib')).toEqual(['p', 'ph']);
      expect(Object.hasOwn(next.people, 'unused')).toBe(false);
    }
  });

  it('a sibling of someone with two parents needs no placeholder ids', () => {
    const family = familyOf({ me: {}, a: {}, b: {} }, ['a>me', 'b>me'], 'me');
    const next = unwrap(addRelative(family, { anchorId: 'me', relation: 'sibling', id: 'sib', person: input() }));
    expect(parentsOf(next, 'sib')).toEqual(['a', 'b']);
    expect(Object.keys(next.people).sort()).toEqual(['a', 'b', 'me', 'sib']);
  });

  it('fails with invalid-schema when there are too few placeholder ids', () => {
    expect(errorCode(addRelative(me(), { anchorId: 'me', relation: 'sibling', id: 's', person: input(), placeholderIds: ['one'] }))).toBe(
      'invalid-schema',
    );
    expect(errorCode(addRelative(me(), { anchorId: 'me', relation: 'sibling', id: 's', person: input() }))).toBe('invalid-schema');
    // Checked before addPerson: an existing id with too few placeholder ids is invalid-schema (design.md C1).
    expect(errorCode(addRelative(me(), { anchorId: 'me', relation: 'sibling', id: 'me', person: input() }))).toBe('invalid-schema');
  });

  it('fails with duplicate-id for a used, repeated or equal-to-id placeholder id', () => {
    const request = (placeholderIds: string[]) => ({ anchorId: 'me', relation: 'sibling' as const, id: 's', person: input(), placeholderIds });
    expect(errorCode(addRelative(me(), request(['me', 'x'])))).toBe('duplicate-id');
    expect(errorCode(addRelative(me(), request(['x', 'x'])))).toBe('duplicate-id');
    expect(errorCode(addRelative(me(), request(['s', 'x'])))).toBe('duplicate-id');
    expect(errorCode(addRelative(me(), request(['x', 's'])))).toBe('duplicate-id');
    // Only the first `missing` ids are checked.
    expect(addRelative(me(), request(['x', 'y', 'me'])).ok).toBe(true);
  });

  it('passes link errors through (parent-not-older for the new sibling)', () => {
    const family = familyOf({ me: { birthYear: 1990 }, mum: { sex: 'female', birthYear: 1960 } }, ['mum>me'], 'me');
    const result = addRelative(family, {
      anchorId: 'me',
      relation: 'sibling',
      id: 'sib',
      person: input({ birthYear: 1960 }),
      placeholderIds: ['ph'],
    });
    expect(errorCode(result)).toBe('parent-not-older');
  });
});
