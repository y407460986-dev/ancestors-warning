// Test-only helpers for the insights tests. Families are written as plain data, so ids such as "__proto__" and any
// birth years can be used. All people are fictional. Not exported from index.ts.
import type { Condition, Family, Person, PersonId } from '../graph';

/** A person with the given id and name `Name <id>`: living, sex unknown, no conditions, plus any overrides. */
export function person(id: PersonId, extra: Partial<Omit<Person, 'id'>> = {}): Person {
  return { id, name: `Name ${id}`, sex: 'unknown', living: true, conditions: [], sourceIds: [], ...extra };
}

/** A condition with the given id, confirmed, plus any overrides. */
export function condition(id: string, extra: Partial<Omit<Condition, 'id'>> = {}): Condition {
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

/**
 * A small fictional family around "me". Degrees from me:
 * 1: mum, dad, sister · 2: mgm, mgf (mum's parents), aunt (mum's sister) · 3: cousin (aunt's child)
 * · 'distant': cousinKid · 'unrelated': spouse (no children recorded).
 */
export const STANDARD_LINKS: readonly string[] = [
  'mgm>mum',
  'mgf>mum',
  'mgm>aunt',
  'mgf>aunt',
  'mum>me',
  'dad>me',
  'mum>sister',
  'dad>sister',
  'aunt>cousin',
  'cousin>cousinKid',
];

export const STANDARD_IDS = ['me', 'mum', 'dad', 'sister', 'mgm', 'mgf', 'aunt', 'cousin', 'cousinKid', 'spouse'] as const;
export type StandardId = (typeof STANDARD_IDS)[number];

/** The standard family; every person is living with no conditions unless `overrides` says otherwise. */
export function standardFamily(
  overrides: Partial<Record<StandardId, Partial<Omit<Person, 'id'>>>> = {},
  meId: PersonId | null = 'me',
): Family {
  return family(
    STANDARD_IDS.map((id) => person(id, overrides[id] ?? {})),
    STANDARD_LINKS,
    meId,
  );
}

/** Recursively freezes a value so any write throws (ES modules run in strict mode). */
export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}
