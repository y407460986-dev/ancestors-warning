// Test-only helpers shared by the graph unit and property tests. Not exported from index.ts.
import { addParentLink, addPerson, createFamily } from './index';
import type { Family, PersonId, PersonInput, Result } from './index';

/** Unwraps an ok Result or throws with the error, so test setup failures are loud. */
export function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`Expected ok, got ${result.error.code}: ${result.error.message}`);
  return result.value;
}

/** Minimal valid person input with optional overrides. */
export function input(overrides: Partial<PersonInput> = {}): PersonInput {
  return { name: 'Test Person', sex: 'unknown', living: false, ...overrides };
}

/**
 * Builds a family from people ids and "parent>child" link strings.
 * Example: build(['m', 'f', 'k'], ['m>k', 'f>k'])
 */
export function build(ids: readonly PersonId[], links: readonly string[] = []): Family {
  let family = createFamily();
  for (const id of ids) family = unwrap(addPerson(family, id, input({ name: `Person ${id}` })));
  for (const link of links) {
    const [parentId, childId] = link.split('>');
    if (parentId === undefined || childId === undefined) throw new Error(`Bad link spec: ${link}`);
    family = unwrap(addParentLink(family, parentId, childId));
  }
  return family;
}

/** Recursively freezes a value so any write throws (ES modules run in strict mode). */
export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}
