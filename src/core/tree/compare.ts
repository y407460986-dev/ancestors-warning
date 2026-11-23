// T0 comparePeople: the order used for "sorted" everywhere in the tree.
import type { Person } from '../graph';

/** Plain string order: UTF-16 code units with `<` and `>`, never `localeCompare`. */
export function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** T0: birth year ascending (people without one last), then name, then id, in plain string order. */
export function comparePeople(a: Person, b: Person): number {
  const ay = a.birthYear;
  const by = b.birthYear;
  if (ay !== undefined && by !== undefined) {
    if (ay < by) return -1;
    if (ay > by) return 1;
  } else if (ay !== undefined) {
    return -1;
  } else if (by !== undefined) {
    return 1;
  }
  return compareStrings(a.name, b.name) || compareStrings(a.id, b.id);
}
