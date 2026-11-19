import { describe, expect, it } from 'vitest';
import {
  addParentLink,
  addPerson,
  ancestorsOf,
  childrenOf,
  createFamily,
  parentsOf,
  removeParentLink,
} from './index';
import type { Family, GraphErrorCode, Result } from './index';
import { build, input, unwrap } from './test-fixtures';

function expectError(result: Result<Family>, code: GraphErrorCode): void {
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.error.code).toBe(code);
}

function withYears(years: Record<string, number | undefined>): Family {
  let family = createFamily();
  for (const [id, birthYear] of Object.entries(years)) {
    family = unwrap(addPerson(family, id, input({ name: id, birthYear })));
  }
  return family;
}

describe('addParentLink (G3)', () => {
  it('adds the link', () => {
    const family = unwrap(addParentLink(build(['p', 'c']), 'p', 'c'));
    expect(family.parentLinks).toStrictEqual([{ parentId: 'p', childId: 'c' }]);
  });

  it('fails with unknown-person when the parent is missing', () => {
    expectError(addParentLink(build(['c']), 'nobody', 'c'), 'unknown-person');
  });

  it('fails with unknown-person when the child is missing', () => {
    expectError(addParentLink(build(['p']), 'p', 'nobody'), 'unknown-person');
  });

  it('fails with self-link when parent and child are the same person', () => {
    expectError(addParentLink(build(['p']), 'p', 'p'), 'self-link');
  });

  it('fails with duplicate-link when the link exists', () => {
    expectError(addParentLink(build(['p', 'c'], ['p>c']), 'p', 'c'), 'duplicate-link');
  });

  it('fails with too-many-parents when the child already has two parents', () => {
    expectError(addParentLink(build(['m', 'f', 'x', 'c'], ['m>c', 'f>c']), 'x', 'c'), 'too-many-parents');
  });

  it('fails with cycle when the child is the parent of the parent', () => {
    expectError(addParentLink(build(['a', 'b'], ['a>b']), 'b', 'a'), 'cycle');
  });

  it('fails with cycle when the child is a distant ancestor of the parent', () => {
    expectError(addParentLink(build(['a', 'b', 'c', 'd'], ['a>b', 'b>c', 'c>d']), 'd', 'a'), 'cycle');
  });

  it('fails with parent-not-older when the parent is born the same year as the child', () => {
    expectError(addParentLink(withYears({ p: 1900, c: 1900 }), 'p', 'c'), 'parent-not-older');
  });

  it('fails with parent-not-older when the parent is born after the child', () => {
    expectError(addParentLink(withYears({ p: 1950, c: 1920 }), 'p', 'c'), 'parent-not-older');
  });

  it('allows the link when the parent is born one year earlier', () => {
    expect(addParentLink(withYears({ p: 1899, c: 1900 }), 'p', 'c').ok).toBe(true);
  });

  it('allows the link when either birth year is unknown', () => {
    expect(addParentLink(withYears({ p: undefined, c: 1900 }), 'p', 'c').ok).toBe(true);
    expect(addParentLink(withYears({ p: 1950, c: undefined }), 'p', 'c').ok).toBe(true);
  });

  it('reports the first failing check in contract order', () => {
    // The link exists AND the child has two parents: duplicate-link comes first.
    expectError(addParentLink(build(['m', 'f', 'c'], ['m>c', 'f>c']), 'm', 'c'), 'duplicate-link');
    // Same person AND parent.birthYear >= child.birthYear: self-link comes first.
    expectError(addParentLink(withYears({ a: 1900 }), 'a', 'a'), 'self-link');
    // An unknown id is reported before any other check.
    expectError(addParentLink(withYears({ a: 1900 }), 'a', 'nobody'), 'unknown-person');
  });
});

describe('removeParentLink (G3)', () => {
  it('removes an existing link', () => {
    const family = removeParentLink(build(['p', 'c', 'x'], ['p>c', 'x>c']), 'p', 'c');
    expect(family.parentLinks).toStrictEqual([{ parentId: 'x', childId: 'c' }]);
  });

  it('returns an equal family when the link does not exist', () => {
    const family = build(['p', 'c'], ['p>c']);
    expect(removeParentLink(family, 'c', 'p')).toStrictEqual(family);
    expect(removeParentLink(family, 'p', 'nobody')).toStrictEqual(family);
  });
});

describe('parentsOf / childrenOf / ancestorsOf (G3)', () => {
  const family = build(['gm', 'gf', 'm', 'f', 'k1', 'k2'], ['gm>m', 'gf>m', 'm>k1', 'f>k1', 'm>k2']);

  it('returns parents and children in link order', () => {
    expect(parentsOf(family, 'k1')).toEqual(['m', 'f']);
    expect(childrenOf(family, 'm')).toEqual(['k1', 'k2']);
    expect(parentsOf(family, 'gm')).toEqual([]);
    expect(childrenOf(family, 'k2')).toEqual([]);
  });

  it('returns [] for unknown ids', () => {
    expect(parentsOf(family, 'nobody')).toEqual([]);
    expect(childrenOf(family, 'nobody')).toEqual([]);
    expect(ancestorsOf(family, 'nobody')).toEqual([]);
  });

  it('returns every ancestor once, nearest first, excluding the person', () => {
    expect(ancestorsOf(family, 'k1')).toEqual(['m', 'f', 'gm', 'gf']);
    expect(ancestorsOf(family, 'gm')).toEqual([]);
  });

  it('lists a shared ancestor only once (pedigree collapse)', () => {
    // a and b are siblings (children of g); c is the child of a and b.
    const collapsed = build(['g', 'a', 'b', 'c'], ['g>a', 'g>b', 'a>c', 'b>c']);
    expect(ancestorsOf(collapsed, 'c')).toEqual(['a', 'b', 'g']);
  });
});
