// Wright's coefficient of relationship (path method) over the recorded parent links, and the degree derived
// from it. Common ancestors are assumed not inbred (no (1 + F_C) factor), as the contract states.
import { hasPerson, parentMap } from './graph-utils';
import type { Degree, Family, PersonId } from './types';

/** Upward paths are followed for at most this many parent links from each person. */
export const MAX_GENERATIONS = 12;

const TOLERANCE = 1e-9;

type Path = readonly PersonId[];

/**
 * Every upward path [start, parent, grandparent, ...] of at most MAX_GENERATIONS links, including the trivial
 * path [start], grouped by the person the path ends at. A person already on a path is never revisited.
 */
function upwardPaths(parents: ReadonlyMap<PersonId, readonly PersonId[]>, start: PersonId): Map<PersonId, Path[]> {
  const byEnd = new Map<PersonId, Path[]>();
  const walk = (path: PersonId[], end: PersonId): void => {
    const list = byEnd.get(end);
    if (list === undefined) byEnd.set(end, [path]);
    else list.push(path);
    if (path.length - 1 >= MAX_GENERATIONS) return;
    for (const parent of parents.get(end) ?? []) {
      if (!path.includes(parent)) walk([...path, parent], parent);
    }
  };
  walk([start], start);
  return byEnd;
}

/** True when the two paths (both ending at `ancestor`) share no person except `ancestor`. */
function meetOnlyAt(pathA: Path, pathB: Path, ancestor: PersonId): boolean {
  const onA = new Set(pathA);
  return pathB.every((person) => person === ancestor || !onA.has(person));
}

export function relationshipCoefficient(family: Family, a: PersonId, b: PersonId): number {
  if (!hasPerson(family, a) || !hasPerson(family, b)) return 0;
  if (a === b) return 1;

  const parents = parentMap(family.parentLinks);
  const pathsA = upwardPaths(parents, a);
  const pathsB = upwardPaths(parents, b);

  // Terms are powers of two with exponents ≤ 2 × MAX_GENERATIONS, so the sum is exact in doubles and
  // r(a, b) === r(b, a) bit for bit, whatever order the terms are added in.
  let r = 0;
  for (const [ancestor, fromA] of pathsA) {
    const fromB = pathsB.get(ancestor);
    if (fromB === undefined) continue;
    for (const pathA of fromA) {
      for (const pathB of fromB) {
        if (meetOnlyAt(pathA, pathB, ancestor)) r += 0.5 ** (pathA.length - 1 + pathB.length - 1);
      }
    }
  }
  return r;
}

/** G5 thresholds, each compared with a 1e-9 tolerance. Internal; exported for unit tests. */
export function degreeForCoefficient(r: number): Exclude<Degree, 'self'> {
  if (r >= 0.5 - TOLERANCE) return 1;
  if (r >= 0.25 - TOLERANCE) return 2;
  if (r >= 0.125 - TOLERANCE) return 3;
  if (r > TOLERANCE) return 'distant';
  return 'unrelated';
}

export function relationshipDegree(family: Family, a: PersonId, b: PersonId): Degree {
  if (a === b) return 'self';
  return degreeForCoefficient(relationshipCoefficient(family, a, b));
}
