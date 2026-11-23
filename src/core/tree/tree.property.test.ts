// Property-based tests P1–P8 of design.md ("Correctness Properties").
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Family, ParentLink, Person, PersonId } from '../graph';
import { comparePeople, layoutTree, registerGenerations } from './index';
import type { TreeLayout, TreePosition, TreeUnion } from './index';
import { condition, deepFreeze } from './test-fixtures';

// ---------------------------------------------------------------------------------------------------------------
// Generators. People get ids from a pool (with "__proto__" and "toString"), names and birth years from small sets so
// that ties happen, and up to two parents among the people before them, so every family is valid and acyclic.
// ---------------------------------------------------------------------------------------------------------------

const ID_POOL = [...'abcdefghijklmn'].concat(['__proto__', 'toString']);
const NAMES = ['Ann', 'ann', 'Bo', 'Émile', 'Eve', 'Unknown father'];

interface PersonSpec {
  name: string;
  birthYear: number | undefined;
  placeholder: boolean | undefined;
  conditions: number;
  living: boolean;
}

const personSpecArb: fc.Arbitrary<PersonSpec> = fc.record({
  name: fc.constantFrom(...NAMES),
  birthYear: fc.option(fc.integer({ min: 1900, max: 1904 }), { nil: undefined }),
  placeholder: fc.option(fc.boolean(), { nil: undefined }),
  conditions: fc.integer({ min: 0, max: 2 }),
  living: fc.boolean(),
});

function makePerson(id: PersonId, spec: PersonSpec): Person {
  const p: Person = {
    id,
    name: spec.name,
    sex: 'unknown',
    living: spec.living,
    conditions: Array.from({ length: spec.conditions }, (_, i) => condition(`${id}-${i}`)),
    sourceIds: [],
  };
  if (spec.birthYear !== undefined) p.birthYear = spec.birthYear;
  if (spec.placeholder !== undefined) p.placeholder = spec.placeholder;
  return p;
}

function makeFamily(people: Person[], parentLinks: ParentLink[], meId: PersonId | null): Family {
  return { version: 1, meId, people: Object.fromEntries(people.map((p) => [p.id, p])), parentLinks };
}

const familyArb: fc.Arbitrary<Family> = fc
  .integer({ min: 0, max: 14 })
  .chain((n) =>
    fc.record({
      ids: fc.shuffledSubarray(ID_POOL, { minLength: n, maxLength: n }),
      specs: fc.array(personSpecArb, { minLength: n, maxLength: n }),
      parentPicks: fc.array(fc.array(fc.nat({ max: 99 }), { maxLength: 2 }), { minLength: n, maxLength: n }),
      me: fc.option(fc.nat({ max: 99 }), { nil: null }),
    }),
  )
  .map(({ ids, specs, parentPicks, me }) => {
    const people = ids.map((id, i) => makePerson(id, specs[i] as PersonSpec));
    const links: ParentLink[] = [];
    ids.forEach((childId, j) => {
      if (j === 0) return;
      const parents = new Set((parentPicks[j] as number[]).map((pick) => pick % j));
      for (const p of parents) links.push({ parentId: ids[p] as PersonId, childId });
    });
    const meId = me === null || ids.length === 0 ? null : (ids[me % ids.length] as PersonId);
    return makeFamily(people, links, meId);
  });

/** Long lines of descent: each generation's child, sometimes with a partner and a brother or sister. */
const deepFamilyArb: fc.Arbitrary<Family> = fc
  .record({
    generations: fc.array(
      fc.record({
        partner: fc.boolean(),
        sibling: fc.boolean(),
        year: fc.option(fc.integer({ min: 1700, max: 1702 }), { nil: undefined }),
      }),
      { minLength: 20, maxLength: 300, size: 'max' },
    ),
    me: fc.nat(),
  })
  .map(({ generations, me }) => {
    const people: Person[] = [];
    const links: ParentLink[] = [];
    const line: PersonId[] = [];
    generations.forEach((g, i) => {
      const id = `c${i}`;
      people.push(makePerson(id, { name: 'Ann', birthYear: g.year, placeholder: undefined, conditions: 0, living: false }));
      line.push(id);
      if (i === 0) return;
      const parents = [`c${i - 1}`];
      if ((generations[i - 1] as { partner: boolean }).partner) parents.push(`s${i - 1}`);
      for (const parentId of parents) links.push({ parentId, childId: id });
      if (g.sibling) {
        people.push(makePerson(`b${i}`, { name: 'Bo', birthYear: g.year, placeholder: undefined, conditions: 0, living: true }));
        for (const parentId of parents) links.push({ parentId, childId: `b${i}` });
      }
      if (g.partner) {
        people.push(makePerson(`s${i}`, { name: 'Eve', birthYear: g.year, placeholder: true, conditions: 0, living: false }));
      }
    });
    if ((generations[0] as { partner: boolean }).partner) {
      people.push(makePerson('s0', { name: 'Eve', birthYear: undefined, placeholder: undefined, conditions: 1, living: false }));
    }
    return makeFamily(people, links, line[me % line.length] as PersonId);
  });

// ---------------------------------------------------------------------------------------------------------------
// Independent helpers.
// ---------------------------------------------------------------------------------------------------------------

function parentsIn(family: Family, id: PersonId): PersonId[] {
  return [...new Set(family.parentLinks.filter((l) => l.childId === id).map((l) => l.parentId))];
}

/** C: me and everyone reachable through parent links in either direction (fixpoint, not breadth-first). */
function treeMembers(family: Family): Set<PersonId> {
  const members = new Set<PersonId>();
  if (family.meId === null) return members;
  members.add(family.meId);
  let grew = true;
  while (grew) {
    grew = false;
    for (const { parentId, childId } of family.parentLinks) {
      if (members.has(parentId) !== members.has(childId)) {
        members.add(parentId);
        members.add(childId);
        grew = true;
      }
    }
  }
  return members;
}

function byId(family: Family, a: PersonId, b: PersonId): number {
  return comparePeople(family.people[a] as Person, family.people[b] as Person);
}

function pos(layout: TreeLayout, id: PersonId): TreePosition {
  expect(Object.hasOwn(layout.position, id), `position of ${id}`).toBe(true);
  return layout.position[id] as TreePosition;
}

function plainOrder(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * The contract's T1–T5 read literally: recursive top, row and visit, written without sharing code with layout.ts.
 * Used on families shallow enough for recursion.
 */
function literalLayout(family: Family): TreeLayout {
  const ids = Object.keys(family.people);
  const person = (id: PersonId) => family.people[id] as Person;
  const order = (a: PersonId, b: PersonId) => {
    const pa = person(a);
    const pb = person(b);
    if (pa.birthYear !== pb.birthYear) {
      if (pa.birthYear === undefined) return 1;
      if (pb.birthYear === undefined) return -1;
      return pa.birthYear - pb.birthYear;
    }
    return plainOrder(pa.name, pb.name) || plainOrder(pa.id, pb.id);
  };
  const sortIds = (list: PersonId[]) => [...list].sort(order);
  if (family.meId === null) return { rows: [], position: {}, unions: [], others: sortIds(ids) };
  const C = treeMembers(family);
  const parentLists = new Map(ids.map((id) => [id, parentsIn(family, id)]));
  const childLists = new Map(
    ids.map((id) => [id, [...new Set(family.parentLinks.filter((l) => l.parentId === id).map((l) => l.childId))]]),
  );
  const parents = (id: PersonId) => parentLists.get(id) as PersonId[];
  const children = (id: PersonId) => childLists.get(id) as PersonId[];
  const topMemo = new Map<PersonId, number>();
  const top = (id: PersonId): number => {
    if (!topMemo.has(id)) topMemo.set(id, parents(id).length === 0 ? 0 : 1 + Math.max(...parents(id).map(top)));
    return topMemo.get(id) as number;
  };
  const rowMemo = new Map<PersonId, number>();
  const row = (id: PersonId): number => {
    if (!rowMemo.has(id)) rowMemo.set(id, children(id).length === 0 ? top(id) : Math.min(...children(id).map(row)) - 1);
    return rowMemo.get(id) as number;
  };
  const rows: PersonId[][] = [];
  const placed = new Set<PersonId>();
  const visited = new Set<PersonId>();
  const partners = (p: PersonId) => sortIds([...new Set(children(p).flatMap(parents).filter((q) => q !== p))]);
  const place = (p: PersonId) => {
    if (placed.has(p)) return;
    placed.add(p);
    (rows[row(p)] ??= []).push(p);
  };
  const visit = (p: PersonId, partnersFirst: boolean): void => {
    if (visited.has(p)) return;
    visited.add(p);
    const same = partners(p).filter((q) => row(q) === row(p));
    if (partnersFirst) {
      same.forEach(place);
      place(p);
    } else {
      place(p);
      same.forEach(place);
    }
    const kids = sortIds(children(p));
    kids.forEach((k, i) => visit(k, i === 0 && kids.length >= 2));
    for (const q of partners(p)) visit(q, false);
  };
  for (const p of [...C].sort((a, b) => row(a) - row(b) || order(a, b))) visit(p, false);
  const position: Record<PersonId, TreePosition> = Object.fromEntries(
    rows.flatMap((r, ri) => r.map((id, i) => [id, { row: ri, x: i - (r.length - 1) / 2 }] as const)),
  );
  const byPos = (a: PersonId, b: PersonId) =>
    (position[a] as TreePosition).row - (position[b] as TreePosition).row || (position[a] as TreePosition).x - (position[b] as TreePosition).x;
  const groups = new Map<string, PersonId[]>();
  for (const id of C) {
    if (parents(id).length === 0) continue;
    const key = JSON.stringify([...parents(id)].sort(plainOrder));
    groups.set(key, [...(groups.get(key) ?? []), id]);
  }
  const unions: TreeUnion[] = [...groups.entries()]
    .sort(([a], [b]) => {
      const la = JSON.parse(a) as string[];
      const lb = JSON.parse(b) as string[];
      for (let i = 0; i < Math.min(la.length, lb.length); i++) {
        const o = plainOrder(la[i] as string, lb[i] as string);
        if (o !== 0) return o;
      }
      return la.length - lb.length;
    })
    .map(([key, kids]) => ({ parentIds: (JSON.parse(key) as string[]).sort(byPos), childIds: kids.sort(byPos) }));
  return { rows, position, unions, others: sortIds(ids.filter((id) => !C.has(id))) };
}

// ---------------------------------------------------------------------------------------------------------------
// Properties.
// ---------------------------------------------------------------------------------------------------------------

const RUNS = 300;
const DEEP_RUNS = 50;
const SLOW = 60_000;

/** Checks a property on random families, then on deep ones. */
function forAllFamilies(check: (family: Family) => void): void {
  fc.assert(fc.property(familyArb, check), { numRuns: RUNS });
  fc.assert(fc.property(deepFamilyArb, check), { numRuns: DEEP_RUNS });
}

describe('tree layout properties', () => {
  // Feature: tree-and-record-page, Property 1: Tree members and others. Validates: Requirements 2.1, 2.2, 2.3, 5.2
  it('P1: everyone in C is in rows once with a matching position, everyone else in others once, sorted', () => {
    fc.assert(
      fc.property(familyArb, (family) => {
        const layout = layoutTree(family);
        const members = treeMembers(family);
        const inRows = layout.rows.flat();
        expect([...inRows].sort()).toEqual([...members].sort());
        expect(new Set(inRows).size).toBe(inRows.length);
        expect(Object.keys(layout.position).sort()).toEqual([...members].sort());
        layout.rows.forEach((row, r) => row.forEach((id, i) => expect(pos(layout, id)).toEqual({ row: r, x: i - (row.length - 1) / 2 })));
        const outside = Object.keys(family.people).filter((id) => !members.has(id));
        expect([...layout.others].sort()).toEqual(outside.sort());
        for (let i = 1; i < layout.others.length; i++) {
          expect(byId(family, layout.others[i - 1] as PersonId, layout.others[i] as PersonId)).toBe(-1);
        }
      }),
      { numRuns: RUNS },
    );
  });

  // Feature: tree-and-record-page, Property 2: Parents above children, no empty row. Validates: Requirements 3.3, 3.4
  it('P2: every parent is in a smaller row than their child, and no row is empty', () => {
    forAllFamilies((family) => {
      const layout = layoutTree(family);
      for (const { parentId, childId } of family.parentLinks) {
        if (!Object.hasOwn(layout.position, childId)) continue;
        expect(pos(layout, parentId).row).toBeLessThan(pos(layout, childId).row);
      }
      for (const row of layout.rows) expect(row.length).toBeGreaterThan(0);
    });
  }, SLOW);

  // Feature: tree-and-record-page, Property 3: Centred rows. Validates: Requirements 5.1
  it('P3: in each row, x = index − (length − 1) / 2', () => {
    fc.assert(
      fc.property(familyArb, (family) => {
        const layout = layoutTree(family);
        layout.rows.forEach((row) => row.forEach((id, i) => expect(pos(layout, id).x).toBe(i - (row.length - 1) / 2)));
      }),
      { numRuns: RUNS },
    );
  });

  // Feature: tree-and-record-page, Property 4: One union per parent set. Validates: Requirements 6.1, 6.2, 6.3
  it('P4: every tree person with a parent is in exactly one union, whose parents are exactly theirs', () => {
    fc.assert(
      fc.property(familyArb, (family) => {
        const layout = layoutTree(family);
        const byPosition = (a: PersonId, b: PersonId) => pos(layout, a).row - pos(layout, b).row || pos(layout, a).x - pos(layout, b).x;
        for (const id of layout.rows.flat()) {
          const parents = parentsIn(family, id);
          const containing = layout.unions.filter((union) => union.childIds.includes(id));
          if (parents.length === 0) {
            expect(containing).toEqual([]);
            continue;
          }
          expect(containing).toHaveLength(1);
          expect([...(containing[0] as TreeUnion).parentIds].sort()).toEqual([...parents].sort());
        }
        for (const union of layout.unions) {
          expect(union.childIds.length).toBeGreaterThan(0);
          expect(union.parentIds).toEqual([...union.parentIds].sort(byPosition));
          expect(union.childIds).toEqual([...union.childIds].sort(byPosition));
        }
        const keys = layout.unions.map((union) => [...union.parentIds].sort(plainOrder));
        for (let i = 1; i < keys.length; i++) {
          const a = keys[i - 1] as string[];
          const b = keys[i] as string[];
          const first = a.findIndex((value, j) => value !== b[j]);
          if (first === -1 || first >= b.length) expect(a.length).toBeLessThan(b.length);
          else expect(plainOrder(a[first] as string, b[first] as string)).toBe(-1);
        }
      }),
      { numRuns: RUNS },
    );
  });

  // Feature: tree-and-record-page, Property 5: Order-independent and pure. Validates: Requirements 8.2, 8.3
  it('P5: the result does not depend on the order people and links were added in, and no input is mutated', () => {
    const reordered = familyArb.chain((family) =>
      fc.record({
        family: fc.constant(family),
        people: fc.shuffledSubarray(Object.keys(family.people), {
          minLength: Object.keys(family.people).length,
          maxLength: Object.keys(family.people).length,
        }),
        links: fc.shuffledSubarray(family.parentLinks, { minLength: family.parentLinks.length, maxLength: family.parentLinks.length }),
      }),
    );
    fc.assert(
      fc.property(reordered, ({ family, people, links }) => {
        const snapshot = JSON.stringify(family);
        const frozen = deepFreeze(family);
        const layout = layoutTree(frozen);
        const generations = registerGenerations(frozen, deepFreeze(layout));
        expect(JSON.stringify(frozen)).toBe(snapshot);

        const other: Family = {
          ...family,
          people: Object.fromEntries(people.map((id) => [id, family.people[id] as Person])),
          parentLinks: links.map((link) => ({ ...link })),
        };
        const otherLayout = layoutTree(other);
        expect(otherLayout).toEqual(layout);
        expect(registerGenerations(other, otherLayout)).toEqual(generations);
      }),
      { numRuns: RUNS },
    );
  });

  // Feature: tree-and-record-page, Property 6: Register generations. Validates: Requirements 7.1, 7.2, 7.3
  it('P6: registerGenerations is the rows top to bottom, offset from me, without empty placeholders or generations', () => {
    forAllFamilies((family) => {
      const layout = layoutTree(family);
      const generations = registerGenerations(family, layout);
      if (family.meId === null) {
        expect(generations).toEqual([]);
        return;
      }
      const meRow = pos(layout, family.meId).row;
      const expected = layout.rows
        .map((row, r) => ({
          offset: meRow - r,
          ids: row.filter((id) => {
            const p = family.people[id] as Person;
            return !(p.placeholder === true && p.conditions.length === 0);
          }),
        }))
        .filter((generation) => generation.ids.length > 0);
      expect(generations).toEqual(expected);
    });
  }, SLOW);

  // Feature: tree-and-record-page, Property 7: comparePeople is a total order. Validates: Requirements 1.1–1.4
  it('P7: comparePeople is a total order on birth year, name and id', () => {
    const personArb = fc
      .record({
        id: fc.constantFrom('a', 'b', 'B'),
        name: fc.constantFrom('Ann', 'ann', 'Bo'),
        birthYear: fc.option(fc.constantFrom(1900, 1901), { nil: undefined }),
      })
      .map(({ id, name, birthYear }) => makePerson(id, { name, birthYear, placeholder: undefined, conditions: 0, living: false }));
    fc.assert(
      fc.property(personArb, personArb, personArb, (a, b, c) => {
        const ab = comparePeople(a, b);
        expect([-1, 0, 1]).toContain(ab);
        expect(comparePeople(b, a)).toBe(-ab || 0);
        const same = a.birthYear === b.birthYear && a.name === b.name && a.id === b.id;
        expect(ab === 0).toBe(same);
        if (ab <= 0 && comparePeople(b, c) <= 0) expect(comparePeople(a, c)).toBeLessThanOrEqual(0);
      }),
    );
  });

  // Feature: tree-and-record-page, Property 8: Same layout as the literal recursive rules. Validates: Requirements 2–6
  it('P8: layoutTree equals a literal recursive reading of T1–T5', () => {
    forAllFamilies((family) => {
      expect(layoutTree(family)).toEqual(literalLayout(family));
    });
  }, SLOW);
});

describe('the generators', () => {
  it('reach families with partners, several children, people not connected, and deep lines', () => {
    const samples = fc.sample(familyArb, { numRuns: 400, seed: 7 });
    const layouts = samples.map(layoutTree);
    expect(layouts.some((l) => l.unions.some((u) => u.parentIds.length === 2 && u.childIds.length >= 2))).toBe(true);
    expect(layouts.some((l) => l.rows.length >= 4)).toBe(true);
    expect(layouts.some((l) => l.rows.length > 0 && l.others.length > 0)).toBe(true);
    expect(samples.some((f) => Object.hasOwn(f.people, '__proto__') && f.meId !== null)).toBe(true);
    const deep = fc.sample(deepFamilyArb, { numRuns: 20, seed: 7 }).map(layoutTree);
    expect(deep.some((l) => l.rows.length >= 100)).toBe(true);
  });
});
