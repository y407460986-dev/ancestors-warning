// R5 kinshipOf: how `to` is related to `from`, from the closest common person of their upward trees.
import { parentsOf } from '../graph';
import type { Family, Person, PersonId } from '../graph';
import type { Kinship, KinshipKey } from './types';

/** The graph's MAX_GENERATIONS (src/core/graph/relationship.ts), which is not part of its public API. */
export const MAX_GENERATIONS = 12;

/** A child id → parent ids map, in link order. */
function parentMap(family: Family): Map<PersonId, PersonId[]> {
  const map = new Map<PersonId, PersonId[]>();
  for (const { parentId, childId } of family.parentLinks) {
    const list = map.get(childId);
    if (list === undefined) map.set(childId, [parentId]);
    else if (!list.includes(parentId)) list.push(parentId);
  }
  return map;
}

/**
 * A(X): X itself (distance 0) and each ancestor of X at most MAX_GENERATIONS up, mapped to the length of the
 * shortest upward path. Breadth-first, so the first visit is the shortest.
 */
function ancestorDistances(parents: ReadonlyMap<PersonId, readonly PersonId[]>, start: PersonId): Map<PersonId, number> {
  const distances = new Map<PersonId, number>([[start, 0]]);
  const queue: PersonId[] = [start];
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i] as PersonId;
    const distance = distances.get(id) as number;
    if (distance >= MAX_GENERATIONS) continue;
    for (const parent of parents.get(id) ?? []) {
      if (distances.has(parent)) continue;
      distances.set(parent, distance + 1);
      queue.push(parent);
    }
  }
  return distances;
}

function sameTwoParents(family: Family, a: PersonId, b: PersonId): boolean {
  const pa = parentsOf(family, a);
  const pb = parentsOf(family, b);
  return pa.length === 2 && pb.length === 2 && pa.every((id) => pb.includes(id));
}

function keyFor(family: Family, from: PersonId, to: PersonId, u: number, d: number): KinshipKey {
  if (d === 0) return u === 1 ? 'parent' : 'grandparent';
  if (u === 0) return d === 1 ? 'child' : 'grandchild';
  if (u === 1 && d === 1) return sameTwoParents(family, from, to) ? 'sibling' : 'half-sibling';
  if (u >= 2 && d === 1) return 'aunt-uncle';
  if (u === 1 && d >= 2) return 'niece-nephew';
  if (u === 2 && d === 2) return 'cousin';
  return 'other-blood';
}

const SIDED_KEYS: ReadonlySet<KinshipKey> = new Set(['grandparent', 'aunt-uncle', 'cousin']);

export function kinshipOf(family: Family, fromId: PersonId, toId: PersonId): Kinship {
  if (!Object.hasOwn(family.people, fromId) || !Object.hasOwn(family.people, toId)) {
    return { key: 'not-blood', up: 0, down: 0 };
  }
  if (fromId === toId) return { key: 'self', up: 0, down: 0 };

  const parents = parentMap(family);
  const fromTree = ancestorDistances(parents, fromId);
  const toTree = ancestorDistances(parents, toId);

  let best: { u: number; d: number } | null = null;
  for (const [person, u] of fromTree) {
    const d = toTree.get(person);
    if (d === undefined) continue;
    if (best === null || u + d < best.u + best.d || (u + d === best.u + best.d && u < best.u)) best = { u, d };
  }
  if (best === null) return { key: 'not-blood', up: 0, down: 0 };

  const { u, d } = best;
  const key = keyFor(family, fromId, toId, u, d);
  const kinship: Kinship = { key, up: u, down: d };
  if (!SIDED_KEYS.has(key)) return kinship;

  // The common persons at exactly (u, d), and the parents of `from` that reach one of them in u − 1 generations.
  const closest = [...fromTree].filter(([person, du]) => du === u && toTree.get(person) === d).map(([person]) => person);
  const side = (parents.get(fromId) ?? []).filter((parentId) => {
    const parentTree = ancestorDistances(parents, parentId);
    return closest.some((person) => parentTree.get(person) === u - 1);
  });
  if (side.length === 1) {
    const sex = (family.people[side[0] as PersonId] as Person).sex;
    if (sex === 'male') kinship.side = 'father';
    else if (sex === 'female') kinship.side = 'mother';
  }
  return kinship;
}
