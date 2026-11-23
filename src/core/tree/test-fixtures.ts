// Test-only helpers for the tree tests. Families are written as plain data, so ids such as "__proto__" and any
// birth years can be used. Not exported from index.ts.
import type { Condition, Family, Person, PersonId } from '../graph';

/** A person with the given id and name `Name <id>`, plus any overrides. */
export function person(id: PersonId, extra: Partial<Omit<Person, 'id'>> = {}): Person {
  return { id, name: `Name ${id}`, sex: 'unknown', living: false, conditions: [], sourceIds: [], ...extra };
}

export function condition(id: string, extra: Partial<Condition> = {}): Condition {
  return { id, originalText: `Illness ${id}`, certainty: 'confirmed', ...extra };
}

/** A family from people and "parent>child" link strings. People are stored as own keys, in the given order. */
export function family(people: readonly Person[], links: readonly string[], meId: PersonId | null): Family {
  return {
    version: 1,
    meId,
    people: Object.fromEntries(people.map((p) => [p.id, p])),
    parentLinks: links.map((link) => {
      const [parentId, childId] = link.split('>');
      if (parentId === undefined || childId === undefined) throw new Error(`Bad link spec: ${link}`);
      return { parentId, childId };
    }),
  };
}

/** People with the given ids, each born in the given year (`undefined` for none). */
export function born(entries: ReadonlyArray<readonly [PersonId, number | undefined]>): Person[] {
  return entries.map(([id, year]) => (year === undefined ? person(id) : person(id, { birthYear: year })));
}

/** Recursively freezes a value so any write throws (ES modules run in strict mode). */
export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}
