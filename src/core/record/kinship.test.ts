import { describe, expect, it } from 'vitest';
import { kinshipOf } from './index';
import { familyOf } from './test-fixtures';

/**
 * A fictional family. Me's mother is mum (parents mgm, mgf), father is dad (parents pgm, pgf).
 * sis shares mum and dad; half is mum's child with step; aunt is mum's sister; uncle is dad's brother; cousin is aunt's
 * child; cousinKid is cousin's child; kid and grandkid are below me; niece is sis's child; spouse is unrelated;
 * ggm is mgm's mother.
 */
const FAMILY = familyOf(
  {
    me: { sex: 'female' },
    mum: { sex: 'female' },
    dad: { sex: 'male' },
    mgm: { sex: 'female' },
    mgf: { sex: 'male' },
    pgm: { sex: 'female' },
    pgf: { sex: 'male' },
    ggm: { sex: 'female' },
    gggm: { sex: 'female' },
    sis: { sex: 'female' },
    half: { sex: 'male' },
    step: { sex: 'male' },
    aunt: { sex: 'female' },
    uncle: { sex: 'male' },
    cousin: { sex: 'unknown' },
    cousinKid: { sex: 'male' },
    kid: { sex: 'male' },
    grandkid: { sex: 'female' },
    niece: { sex: 'female' },
    grandniece: { sex: 'female' },
    spouse: { sex: 'male' },
  },
  [
    'gggm>ggm',
    'ggm>mgm',
    'mgm>mum',
    'mgf>mum',
    'mgm>aunt',
    'mgf>aunt',
    'pgm>dad',
    'pgf>dad',
    'pgm>uncle',
    'pgf>uncle',
    'mum>me',
    'dad>me',
    'mum>sis',
    'dad>sis',
    'mum>half',
    'step>half',
    'aunt>cousin',
    'cousin>cousinKid',
    'me>kid',
    'spouse>kid',
    'kid>grandkid',
    'sis>niece',
    'niece>grandniece',
  ],
  'me',
);

const of = (to: string, from = 'me') => kinshipOf(FAMILY, from, to);

describe('R5 kinshipOf', () => {
  it('returns not-blood for unknown ids and self for the same person', () => {
    expect(kinshipOf(FAMILY, 'me', 'nobody')).toStrictEqual({ key: 'not-blood', up: 0, down: 0 });
    expect(kinshipOf(FAMILY, 'nobody', 'me')).toStrictEqual({ key: 'not-blood', up: 0, down: 0 });
    expect(kinshipOf(FAMILY, 'nobody', 'nobody')).toStrictEqual({ key: 'not-blood', up: 0, down: 0 });
    expect(of('me')).toStrictEqual({ key: 'self', up: 0, down: 0 });
  });

  it('returns not-blood when there is no common person', () => {
    expect(of('spouse')).toStrictEqual({ key: 'not-blood', up: 0, down: 0 });
    expect(of('step')).toStrictEqual({ key: 'not-blood', up: 0, down: 0 });
  });

  it('names parents, grandparents and great-grandparents (d = 0), with a side', () => {
    expect(of('mum')).toStrictEqual({ key: 'parent', up: 1, down: 0 });
    expect(of('dad')).toStrictEqual({ key: 'parent', up: 1, down: 0 });
    expect(of('mgm')).toStrictEqual({ key: 'grandparent', up: 2, down: 0, side: 'mother' });
    expect(of('pgf')).toStrictEqual({ key: 'grandparent', up: 2, down: 0, side: 'father' });
    expect(of('ggm')).toStrictEqual({ key: 'grandparent', up: 3, down: 0, side: 'mother' });
    expect(of('gggm')).toStrictEqual({ key: 'grandparent', up: 4, down: 0, side: 'mother' });
  });

  it('names children and grandchildren (u = 0) without a side', () => {
    expect(of('kid')).toStrictEqual({ key: 'child', up: 0, down: 1 });
    expect(of('grandkid')).toStrictEqual({ key: 'grandchild', up: 0, down: 2 });
    expect(of('me', 'ggm')).toStrictEqual({ key: 'grandchild', up: 0, down: 3 });
  });

  it('tells siblings (same two recorded parents) from half-siblings', () => {
    expect(of('sis')).toStrictEqual({ key: 'sibling', up: 1, down: 1 });
    expect(of('half')).toStrictEqual({ key: 'half-sibling', up: 1, down: 1 });
    // One recorded parent each, the same one: still a half-sibling.
    const family = familyOf({ a: {}, b: {}, p: {} }, ['p>a', 'p>b']);
    expect(kinshipOf(family, 'a', 'b').key).toBe('half-sibling');
  });

  it('names aunts and uncles (u ≥ 2, d = 1) with a side', () => {
    expect(of('aunt')).toStrictEqual({ key: 'aunt-uncle', up: 2, down: 1, side: 'mother' });
    expect(of('uncle')).toStrictEqual({ key: 'aunt-uncle', up: 2, down: 1, side: 'father' });
    // From kid, mum's sister is a great-aunt reached through kid's mother (me).
    expect(of('aunt', 'kid')).toStrictEqual({ key: 'aunt-uncle', up: 3, down: 1, side: 'mother' });
  });

  it('names nieces and nephews (u = 1, d ≥ 2) without a side', () => {
    expect(of('niece')).toStrictEqual({ key: 'niece-nephew', up: 1, down: 2 });
    expect(of('grandniece')).toStrictEqual({ key: 'niece-nephew', up: 1, down: 3 });
    expect(of('me', 'aunt')).toStrictEqual({ key: 'niece-nephew', up: 1, down: 2 });
  });

  it('names first cousins (2, 2) with a side, and everything else other-blood', () => {
    expect(of('cousin')).toStrictEqual({ key: 'cousin', up: 2, down: 2, side: 'mother' });
    // From cousin, the only recorded parent (aunt) leads to the shared grandparents.
    expect(of('me', 'cousin')).toStrictEqual({ key: 'cousin', up: 2, down: 2, side: 'mother' });
    expect(of('cousinKid')).toStrictEqual({ key: 'other-blood', up: 2, down: 3 });
    expect(of('grandniece', 'kid')).toStrictEqual({ key: 'other-blood', up: 2, down: 3 });
  });

  it('leaves the side out when both parents lead there or the parent\'s sex is unknown', () => {
    // Double first cousins: both of me's parents lead to the shared grandparents.
    const double = familyOf(
      { me: {}, cousin: {}, p1: { sex: 'male' }, p2: { sex: 'female' }, q1: {}, q2: {}, g1: {}, g2: {}, h1: {}, h2: {} },
      ['g1>p1', 'g2>p1', 'g1>q1', 'g2>q1', 'h1>p2', 'h2>p2', 'h1>q2', 'h2>q2', 'p1>me', 'p2>me', 'q1>cousin', 'q2>cousin'],
    );
    expect(kinshipOf(double, 'me', 'cousin')).toStrictEqual({ key: 'cousin', up: 2, down: 2 });
    const unknownSex = familyOf({ me: {}, p: { sex: 'unknown' }, g: {} }, ['g>p', 'p>me']);
    expect(kinshipOf(unknownSex, 'me', 'g')).toStrictEqual({ key: 'grandparent', up: 2, down: 0 });
  });

  it('chooses the smallest u + d, then the smallest u', () => {
    // b is both a's parent (1, 0) and a's grandparent (2, 0) through p: the shortest path wins.
    const collapse = familyOf({ a: {}, p: { sex: 'female' }, b: { sex: 'male' } }, ['b>p', 'p>a', 'b>a']);
    expect(kinshipOf(collapse, 'a', 'b')).toStrictEqual({ key: 'parent', up: 1, down: 0 });
    // From a, b has the aunt shape through g (u 2, d 1) and the niece shape through q (u 1, d 2): same sum, the
    // smaller u wins.
    const tie = familyOf({ a: {}, b: {}, g: {}, x: {}, q: {}, y: {} }, ['g>x', 'x>a', 'q>a', 'g>b', 'q>y', 'y>b']);
    expect(kinshipOf(tie, 'a', 'b')).toStrictEqual({ key: 'niece-nephew', up: 1, down: 2 });
    expect(kinshipOf(tie, 'b', 'a')).toStrictEqual({ key: 'niece-nephew', up: 1, down: 2 });
  });

  it('only counts ancestors at most 12 generations up', () => {
    const people: Record<string, { sex: 'female' }> = {};
    const links: string[] = [];
    for (let i = 0; i <= 14; i++) people[`g${i}`] = { sex: 'female' };
    for (let i = 0; i < 14; i++) links.push(`g${i + 1}>g${i}`);
    const chain = familyOf(people, links);
    expect(kinshipOf(chain, 'g0', 'g12')).toStrictEqual({ key: 'grandparent', up: 12, down: 0, side: 'mother' });
    expect(kinshipOf(chain, 'g0', 'g13')).toStrictEqual({ key: 'not-blood', up: 0, down: 0 });
    expect(kinshipOf(chain, 'g13', 'g0')).toStrictEqual({ key: 'not-blood', up: 0, down: 0 });
    expect(kinshipOf(chain, 'g12', 'g0')).toStrictEqual({ key: 'grandchild', up: 0, down: 12 });
  });
});
