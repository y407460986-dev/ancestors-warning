import { describe, expect, it } from 'vitest';
import { addParentLink, addPerson, relationshipCoefficient, relationshipDegree } from './index';
import type { Degree, Family } from './index';
import { degreeForCoefficient } from './relationship';
import { build, input, unwrap } from './test-fixtures';

interface Example {
  relationship: string;
  family: Family;
  a: string;
  b: string;
  r: number;
  degree: Degree;
}

// Every example row of contract G5, built from recorded links only.
const examples: Example[] = [
  {
    relationship: 'parent ↔ child',
    family: build(['p', 'c'], ['p>c']),
    a: 'p',
    b: 'c',
    r: 0.5,
    degree: 1,
  },
  {
    relationship: 'full siblings (share both parents)',
    family: build(['m', 'f', 's1', 's2'], ['m>s1', 'f>s1', 'm>s2', 'f>s2']),
    a: 's1',
    b: 's2',
    r: 0.5,
    degree: 1,
  },
  {
    relationship: 'half siblings (share one parent, other parents differ)',
    family: build(['m', 'f1', 'f2', 's1', 's2'], ['m>s1', 'f1>s1', 'm>s2', 'f2>s2']),
    a: 's1',
    b: 's2',
    r: 0.25,
    degree: 2,
  },
  {
    relationship: 'grandparent ↔ grandchild',
    family: build(['g', 'p', 'c'], ['g>p', 'p>c']),
    a: 'g',
    b: 'c',
    r: 0.25,
    degree: 2,
  },
  {
    relationship: 'aunt/uncle (full sibling of a parent) ↔ niece/nephew',
    family: build(
      ['g1', 'g2', 'p', 'aunt', 'x', 'n'],
      ['g1>p', 'g2>p', 'g1>aunt', 'g2>aunt', 'p>n', 'x>n'],
    ),
    a: 'aunt',
    b: 'n',
    r: 0.25,
    degree: 2,
  },
  {
    relationship: 'first cousins (parents are full siblings)',
    family: build(
      ['g1', 'g2', 'p1', 'p2', 's1', 's2', 'c1', 'c2'],
      ['g1>p1', 'g2>p1', 'g1>p2', 'g2>p2', 'p1>c1', 's1>c1', 'p2>c2', 's2>c2'],
    ),
    a: 'c1',
    b: 'c2',
    r: 0.125,
    degree: 3,
  },
  {
    relationship: 'great-grandparent ↔ great-grandchild',
    family: build(['gg', 'g', 'p', 'c'], ['gg>g', 'g>p', 'p>c']),
    a: 'gg',
    b: 'c',
    r: 0.125,
    degree: 3,
  },
  {
    relationship: 'second cousins',
    family: build(
      ['gg1', 'gg2', 'g1', 'g2', 'p1', 'p2', 'c1', 'c2'],
      ['gg1>g1', 'gg2>g1', 'gg1>g2', 'gg2>g2', 'g1>p1', 'g2>p2', 'p1>c1', 'p2>c2'],
    ),
    a: 'c1',
    b: 'c2',
    r: 1 / 32,
    degree: 'distant',
  },
  {
    relationship: 'spouses (no common ancestor)',
    family: build(['h', 'w', 'k'], ['h>k', 'w>k']),
    a: 'h',
    b: 'w',
    r: 0,
    degree: 'unrelated',
  },
  {
    relationship: 'in-laws (no common ancestor)',
    family: build(['h', 'w', 'wm', 'k'], ['h>k', 'w>k', 'wm>w']),
    a: 'h',
    b: 'wm',
    r: 0,
    degree: 'unrelated',
  },
];

describe('relationship examples (G5 table)', () => {
  describe.each(examples)('$relationship', ({ family, a, b, r, degree }) => {
    it(`has r = ${r} in both directions`, () => {
      expect(relationshipCoefficient(family, a, b)).toBeCloseTo(r, 12);
      expect(relationshipCoefficient(family, b, a)).toBeCloseTo(r, 12);
    });

    it(`has degree ${String(degree)} in both directions`, () => {
      expect(relationshipDegree(family, a, b)).toBe(degree);
      expect(relationshipDegree(family, b, a)).toBe(degree);
    });
  });
});

describe('relationshipCoefficient (G4)', () => {
  it('is 1 for a person with themselves, and the degree is self', () => {
    const family = build(['a']);
    expect(relationshipCoefficient(family, 'a', 'a')).toBe(1);
    expect(relationshipDegree(family, 'a', 'a')).toBe('self');
  });

  it('is 0 when either id is unknown', () => {
    const family = build(['p', 'c'], ['p>c']);
    expect(relationshipCoefficient(family, 'p', 'nobody')).toBe(0);
    expect(relationshipCoefficient(family, 'nobody', 'c')).toBe(0);
    expect(relationshipDegree(family, 'p', 'nobody')).toBe('unrelated');
  });

  it('only counts paths whose two sides share no one but the common ancestor', () => {
    // c is the child of full siblings a and b (children of g1 and g2).
    // r(c, a) = 1/2 (a itself) + 1/8 (g1 via b) + 1/8 (g2 via b) = 0.75.
    const family = build(
      ['g1', 'g2', 'a', 'b', 'c'],
      ['g1>a', 'g2>a', 'g1>b', 'g2>b', 'a>c', 'b>c'],
    );
    expect(relationshipCoefficient(family, 'c', 'a')).toBeCloseTo(0.75, 12);
    expect(relationshipDegree(family, 'c', 'a')).toBe(1);
  });

  it('searches at most 12 generations up', () => {
    // g0 is the youngest; g(i+1) is the parent of g(i).
    const ids = Array.from({ length: 14 }, (_, i) => `g${i}`);
    const links = ids.slice(1).map((parent, i) => `${parent}>g${i}`);
    const family = build(ids, links);
    expect(relationshipCoefficient(family, 'g0', 'g12')).toBe(0.5 ** 12);
    expect(relationshipDegree(family, 'g0', 'g12')).toBe('distant');
    expect(relationshipCoefficient(family, 'g0', 'g13')).toBe(0);
    expect(relationshipDegree(family, 'g0', 'g13')).toBe('unrelated');
  });
});

describe('degree thresholds (G5)', () => {
  it.each<[number, Degree]>([
    [1, 1],
    [0.75, 1],
    [0.5, 1],
    [0.5 - 1e-10, 1],
    [0.5 - 1e-6, 2],
    [0.25, 2],
    [0.25 - 1e-10, 2],
    [0.25 - 1e-6, 3],
    [0.125, 3],
    [0.125 - 1e-10, 3],
    [0.125 - 1e-6, 'distant'],
    [1 / 32, 'distant'],
    [1e-6, 'distant'],
    [1e-10, 'unrelated'],
    [0, 'unrelated'],
  ])('r = %d maps to degree %s (1e-9 tolerance)', (r, degree) => {
    expect(degreeForCoefficient(r)).toBe(degree);
  });
});

describe('known limitation: siblings with one recorded parent (G5)', () => {
  it('reports them as 2nd degree until a placeholder parent is shared', () => {
    let family = build(['m', 's1', 's2'], ['m>s1', 'm>s2']);
    expect(relationshipDegree(family, 's1', 's2')).toBe(2);

    family = unwrap(addPerson(family, 'unknown-father', input({ name: 'Unknown father', placeholder: true })));
    family = unwrap(addParentLink(family, 'unknown-father', 's1'));
    family = unwrap(addParentLink(family, 'unknown-father', 's2'));
    expect(relationshipCoefficient(family, 's1', 's2')).toBe(0.5);
    expect(relationshipDegree(family, 's1', 's2')).toBe(1);
  });
});
