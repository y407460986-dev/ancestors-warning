// Unit tests for the tree layout: one describe per rule of the Step 07 contract (T0–T6).
import { describe, expect, it } from 'vitest';
import { MODULE_NAME, comparePeople, layoutTree, registerGenerations } from './index';
import { born, condition, deepFreeze, family, person } from './test-fixtures';

/** The example family's shape (four generations), with short ids. */
const ASHDOWN_PEOPLE = born([
  ['josiah', 1871],
  ['hannah', 1874],
  ['walter', 1916],
  ['ruth', 1919],
  ['edna', 1924],
  ['arthur', 1946],
  ['margaret', 1948],
  ['thomas', 1950],
  ['alex', 1990],
  ['lily', 1993],
]);
const ASHDOWN_LINKS = [
  'josiah>walter', 'hannah>walter', 'josiah>edna', 'hannah>edna',
  'walter>arthur', 'ruth>arthur', 'walter>thomas', 'ruth>thomas',
  'arthur>alex', 'margaret>alex', 'arthur>lily', 'margaret>lily',
];
const ashdowns = () => family(ASHDOWN_PEOPLE, ASHDOWN_LINKS, 'alex');

/** A married-in father's line: gf + gm → f; f + m → me. m has no parents. */
const marriedIn = () =>
  family(born([['gf', 1920], ['gm', 1922], ['f', 1950], ['m', 1952], ['me', 1980]]), ['gf>f', 'gm>f', 'f>me', 'm>me'], 'me');

/** p has c1 with q1 and c2 with b2; b2 descends from g1 through g2, so b2 stands two rows below p. */
const partnersInOtherRows = () =>
  family(
    born([['g1', 1850], ['g2', 1875], ['p', 1880], ['q1', 1882], ['b2', 1900], ['c1', 1910], ['c2', 1925]]),
    ['g1>g2', 'g2>b2', 'p>c1', 'q1>c1', 'p>c2', 'b2>c2'],
    'c1',
  );

/** Full siblings in different rows: s2's partner z has a longer ancestry (zzz → zz → z). */
const siblingsInOtherRows = () =>
  family(
    born([['a', 1890], ['b', 1892], ['s1', 1930], ['s2', 1925], ['z', 1927], ['zz', 1900], ['zzz', 1870], ['k', 1950]]),
    ['a>s1', 'b>s1', 'a>s2', 'b>s2', 's2>k', 'z>k', 'zz>z', 'zzz>zz'],
    's1',
  );

describe('T0 comparePeople', () => {
  it('orders by birth year ascending', () => {
    const [a, b] = born([['a', 1900], ['b', 1901]]) as [ReturnType<typeof person>, ReturnType<typeof person>];
    expect(comparePeople(a, b)).toBe(-1);
    expect(comparePeople(b, a)).toBe(1);
  });

  it('puts a person without a birth year after everyone who has one, whatever their name or id', () => {
    const young = person('z', { name: 'Zed', birthYear: 2020 });
    const unknown = person('a', { name: 'Aaron' });
    expect(comparePeople(young, unknown)).toBe(-1);
    expect(comparePeople(unknown, young)).toBe(1);
  });

  it('then compares names in plain string order, not locale order', () => {
    expect(comparePeople(person('2', { name: 'Zed' }), person('1', { name: 'ann' }))).toBe(-1); // 'Z' < 'a'
    expect(comparePeople(person('1', { name: 'Émile' }), person('2', { name: 'Eve' }))).toBe(1); // 'É' > 'E'
    expect(comparePeople(person('1', { name: 'Ann', birthYear: 1900 }), person('2', { name: 'Bo', birthYear: 1900 }))).toBe(-1);
  });

  it('then compares ids in plain string order, and gives 0 only for equal people', () => {
    expect(comparePeople(person('b', { name: 'Same' }), person('a', { name: 'Same' }))).toBe(1);
    expect(comparePeople(person('B', { name: 'Same' }), person('a', { name: 'Same' }))).toBe(-1);
    expect(comparePeople(person('a', { name: 'Same', birthYear: 1 }), person('a', { name: 'Same', birthYear: 1 }))).toBe(0);
  });
});

describe('T1 who is in the tree', () => {
  it('without me: no rows, positions or unions, and everyone in others, sorted', () => {
    const f = family([person('c', { birthYear: 1950 }), person('a', { birthYear: 1900 }), person('b')], ['a>c'], null);
    expect(layoutTree(f)).toEqual({ rows: [], position: {}, unions: [], others: ['a', 'c', 'b'] });
  });

  it('holds me and everyone reachable up and down, including a spouse through a shared child', () => {
    // me's mother m, her parents mp1 and mp2, her sister aunt; the aunt's husband through their child cousin.
    const f = family(
      born([['me', 1990], ['m', 1960], ['mp1', 1930], ['mp2', 1932], ['aunt', 1962], ['husband', 1961], ['cousin', 1992]]),
      ['m>me', 'mp1>m', 'mp2>m', 'mp1>aunt', 'mp2>aunt', 'aunt>cousin', 'husband>cousin'],
      'me',
    );
    const layout = layoutTree(f);
    expect(layout.rows.flat().sort()).toEqual(['aunt', 'cousin', 'husband', 'm', 'me', 'mp1', 'mp2']);
    expect(layout.others).toEqual([]);
  });

  it('puts people not connected to me in others, sorted, even when they are linked to each other', () => {
    const f = family(
      [person('me', { birthYear: 1990 }), person('y', { birthYear: 1950 }), person('x', { birthYear: 1920 }), person('n')],
      ['x>y'],
      'me',
    );
    expect(layoutTree(f)).toEqual({
      rows: [['me']],
      position: { me: { row: 0, x: 0 } },
      unions: [],
      others: ['x', 'y', 'n'],
    });
  });

  it('treats a meId that names nobody like null (design.md C1)', () => {
    const f = family([person('a')], [], 'ghost');
    expect(layoutTree(f)).toEqual({ rows: [], position: {}, unions: [], others: ['a'] });
  });
});

describe('T2 rows', () => {
  it('puts a person who married into the family one row above their child, not at the top', () => {
    const layout = layoutTree(marriedIn());
    expect(layout.position.m).toEqual({ row: 1, x: 0.5 });
    expect(layout.rows).toEqual([['gf', 'gm'], ['f', 'm'], ['me']]);
  });

  it('gives a person with children min(row(child)) − 1, which may be below their top', () => {
    const layout = layoutTree(partnersInOtherRows());
    // b2: top 2, row 2. p: top 0 and children in rows 1 and 3, so row 0. c2: top 3.
    expect(Object.fromEntries(Object.entries(layout.position).map(([id, p]) => [id, p.row]))).toEqual({
      g1: 0, p: 0, q1: 0, g2: 1, c1: 1, b2: 2, c2: 3,
    });
  });

  it('uses every row from 0 to the last', () => {
    const layout = layoutTree(siblingsInOtherRows());
    expect(layout.rows.map((row) => row.length)).toEqual([3, 2, 2, 1]);
  });
});

describe('T3 order within a row', () => {
  it('lays out the example family as the contract shows', () => {
    expect(layoutTree(ashdowns()).rows).toEqual([
      ['josiah', 'hannah'],
      ['ruth', 'walter', 'edna'],
      ['margaret', 'arthur', 'thomas'],
      ['alex', 'lily'],
    ]);
  });

  it('places a partner on the outer side of the first child of two or more, and right after the person otherwise', () => {
    // Walter is the first of two children: Ruth stands before him. Alex is a leaf. With one child, m stands after f.
    expect(layoutTree(ashdowns()).rows[1]).toEqual(['ruth', 'walter', 'edna']);
    expect(layoutTree(marriedIn()).rows[1]).toEqual(['f', 'm']);
  });

  it('places every same-row partner of a person with two partners right after them', () => {
    const f = family(
      born([['p', 1900], ['q1', 1901], ['q2', 1905], ['c1', 1930], ['c2', 1935]]),
      ['p>c1', 'q1>c1', 'p>c2', 'q2>c2'],
      'c1',
    );
    expect(layoutTree(f).rows).toEqual([['p', 'q1', 'q2'], ['c1', 'c2']]);
  });

  it('places partners in another row only when they are visited', () => {
    expect(layoutTree(partnersInOtherRows()).rows).toEqual([['g1', 'p', 'q1'], ['g2', 'c1'], ['b2'], ['c2']]);
    expect(layoutTree(siblingsInOtherRows()).rows).toEqual([['zzz', 'a', 'b'], ['zz', 's1'], ['z', 's2'], ['k']]);
  });

  it('starts from each person by row and then sorted, with missing birth years last', () => {
    // Two unrelated founders of me's two parents: the one with a birth year starts first.
    const f = family(
      [person('dad', { name: 'Dad' }), person('mum', { name: 'Mum', birthYear: 1960 }), person('me', { birthYear: 1990 })],
      ['dad>me', 'mum>me'],
      'me',
    );
    expect(layoutTree(f).rows).toEqual([['mum', 'dad'], ['me']]);
  });
});

describe('T4 positions', () => {
  it('centres each row on 0, one unit apart', () => {
    const { position } = layoutTree(ashdowns());
    expect(position).toEqual({
      josiah: { row: 0, x: -0.5 }, hannah: { row: 0, x: 0.5 },
      ruth: { row: 1, x: -1 }, walter: { row: 1, x: 0 }, edna: { row: 1, x: 1 },
      margaret: { row: 2, x: -1 }, arthur: { row: 2, x: 0 }, thomas: { row: 2, x: 1 },
      alex: { row: 3, x: -0.5 }, lily: { row: 3, x: 0.5 },
    });
  });

  it('holds any id as an own key, including "__proto__" and "constructor"', () => {
    const f = family([person('__proto__', { birthYear: 1990 }), person('constructor', { birthYear: 1960 })], ['constructor>__proto__'], '__proto__');
    const layout = layoutTree(f);
    expect(Object.getPrototypeOf(layout.position)).toBe(Object.prototype);
    expect(Object.keys(layout.position).sort()).toEqual(['__proto__', 'constructor']);
    expect(Object.hasOwn(layout.position, '__proto__')).toBe(true);
    expect(layout.position['__proto__']).toEqual({ row: 1, x: 0 });
    expect(layout.position['constructor']).toEqual({ row: 0, x: 0 });
    expect(layout.unions).toEqual([{ parentIds: ['constructor'], childIds: ['__proto__'] }]);
  });
});

describe('T5 unions', () => {
  it('groups children by their exact set of parents', () => {
    expect(layoutTree(ashdowns()).unions).toEqual([
      { parentIds: ['margaret', 'arthur'], childIds: ['alex', 'lily'] },
      { parentIds: ['josiah', 'hannah'], childIds: ['walter', 'edna'] },
      { parentIds: ['ruth', 'walter'], childIds: ['arthur', 'thomas'] },
    ]);
  });

  it('sorts parents and children by row, then x, and the unions by their parent ids in plain string order', () => {
    // {b2, p}: p is in row 0 and b2 in row 2, so p comes first, but the union sorts by ['b2', 'p'].
    expect(layoutTree(partnersInOtherRows()).unions).toEqual([
      { parentIds: ['p', 'b2'], childIds: ['c2'] },
      { parentIds: ['g1'], childIds: ['g2'] },
      { parentIds: ['g2'], childIds: ['b2'] },
      { parentIds: ['p', 'q1'], childIds: ['c1'] },
    ]);
    // s1 (row 1) before its older sister s2 (row 2).
    expect(layoutTree(siblingsInOtherRows()).unions).toEqual([
      { parentIds: ['a', 'b'], childIds: ['s1', 's2'] },
      { parentIds: ['z', 's2'], childIds: ['k'] },
      { parentIds: ['zz'], childIds: ['z'] },
      { parentIds: ['zzz'], childIds: ['zz'] },
    ]);
  });

  it('puts a parent list that is a prefix of another first, and keeps single-parent groups apart', () => {
    const f = family(born([['a', 1900], ['b', 1902], ['x', 1930], ['y', 1932], ['w', 1934]]), ['a>x', 'a>y', 'b>y', 'b>w'], 'y');
    expect(layoutTree(f).unions).toEqual([
      { parentIds: ['a'], childIds: ['x'] },
      { parentIds: ['a', 'b'], childIds: ['y'] },
      { parentIds: ['b'], childIds: ['w'] },
    ]);
  });
});

describe('T6 registerGenerations', () => {
  it('gives each row top to bottom, offset from me', () => {
    const f = siblingsInOtherRows();
    expect(registerGenerations(f, layoutTree(f))).toEqual([
      { offset: 1, ids: ['zzz', 'a', 'b'] },
      { offset: 0, ids: ['zz', 's1'] },
      { offset: -1, ids: ['z', 's2'] },
      { offset: -2, ids: ['k'] },
    ]);
  });

  it('leaves out placeholders without conditions, keeps those with one, and drops rows that end up empty', () => {
    const f = family(
      [
        person('ph1', { placeholder: true, name: 'Unknown father' }),
        person('ph2', { placeholder: true, name: 'Unknown mother' }),
        person('me', { birthYear: 1990 }),
        person('gp', { placeholder: true, name: 'Unknown parent', conditions: [condition('c1')] }),
        person('dad', { birthYear: 1960, placeholder: false }),
        person('kid', { birthYear: 2020 }),
      ],
      ['ph1>me', 'ph2>me', 'gp>dad', 'dad>kid', 'me>kid'],
      'me',
    );
    const layout = layoutTree(f);
    expect(layout.rows).toEqual([['ph1', 'ph2', 'gp'], ['me', 'dad'], ['kid']]);
    expect(registerGenerations(f, layout)).toEqual([
      { offset: 1, ids: ['gp'] },
      { offset: 0, ids: ['me', 'dad'] },
      { offset: -1, ids: ['kid'] },
    ]);
    const onlyPlaceholders = family([person('ph', { placeholder: true }), person('me')], ['ph>me'], 'me');
    expect(registerGenerations(onlyPlaceholders, layoutTree(onlyPlaceholders))).toEqual([{ offset: 0, ids: ['me'] }]);
  });

  it('returns [] without me, or when me has no position in the layout', () => {
    const f = ashdowns();
    expect(registerGenerations({ ...f, meId: null }, layoutTree(f))).toEqual([]);
    expect(registerGenerations(f, layoutTree({ ...f, meId: null }))).toEqual([]);
  });
});

describe('the tree core', () => {
  it('lays out a family of 5,000 generations without overflowing the call stack', () => {
    const depth = 5000;
    const people = [];
    const links: string[] = [];
    for (let i = 0; i < depth; i++) {
      people.push(person(`p${i}`, { birthYear: i }), person(`q${i}`, { birthYear: i }));
      if (i > 0) links.push(`p${i - 1}>p${i}`, `q${i - 1}>p${i}`);
    }
    const f = family(people, links, `p${depth - 1}`);
    const layout = layoutTree(f);
    expect(layout.rows).toHaveLength(depth);
    expect(layout.rows[0]).toEqual(['p0', 'q0']);
    expect(layout.rows[depth - 1]).toEqual([`p${depth - 1}`]);
    expect(layout.others).toEqual([`q${depth - 1}`]);
    expect(registerGenerations(f, layout)[0]).toEqual({ offset: depth - 1, ids: ['p0', 'q0'] });
  });

  it('never mutates its input', () => {
    const f = deepFreeze(ashdowns());
    const copy = JSON.parse(JSON.stringify(f));
    const layout = deepFreeze(layoutTree(f));
    registerGenerations(f, layout);
    expect(f).toEqual(copy);
  });

  it('exports its module name', () => {
    expect(MODULE_NAME).toBe('core/tree');
  });
});
