// Internal helpers shared by the graph modules. Not part of the public API.
import type { Family, ParentLink, Person, PersonId } from './types';

/** Own-property check, so ids such as "__proto__" or "constructor" behave like any other id. */
export function hasPerson(family: Family, id: PersonId): boolean {
  return Object.hasOwn(family.people, id);
}

export function getPerson(family: Family, id: PersonId): Person | undefined {
  return hasPerson(family, id) ? family.people[id] : undefined;
}

/** Collision-free key for a link (ids may contain any character). */
export function linkKey(parentId: PersonId, childId: PersonId): string {
  return JSON.stringify([parentId, childId]);
}

/** Quoted id for error messages. Messages name people by id only, never by name or health details. */
export function quoteId(id: PersonId): string {
  return JSON.stringify(id);
}

/** Values in first-seen order without duplicates. */
export function unique<T>(values: readonly T[]): T[] {
  return [...new Set(values)];
}

/** Links in first-seen order without duplicates. */
export function uniqueLinks(links: readonly ParentLink[]): ParentLink[] {
  const seen = new Set<string>();
  const result: ParentLink[] = [];
  for (const link of links) {
    const key = linkKey(link.parentId, link.childId);
    if (!seen.has(key)) {
      seen.add(key);
      result.push(link);
    }
  }
  return result;
}

function appendTo(map: Map<PersonId, PersonId[]>, key: PersonId, value: PersonId): void {
  const list = map.get(key);
  if (list === undefined) {
    map.set(key, [value]);
  } else if (!list.includes(value)) {
    list.push(value);
  }
}

/** child id → unique parent ids, in link order. */
export function parentMap(links: readonly ParentLink[]): Map<PersonId, PersonId[]> {
  const map = new Map<PersonId, PersonId[]>();
  for (const { parentId, childId } of links) appendTo(map, childId, parentId);
  return map;
}

/** parent id → unique child ids, in link order. */
export function childMap(links: readonly ParentLink[]): Map<PersonId, PersonId[]> {
  const map = new Map<PersonId, PersonId[]>();
  for (const { parentId, childId } of links) appendTo(map, parentId, childId);
  return map;
}

/**
 * True when the links contain no cycle (a self-link counts as a cycle).
 * Kahn's algorithm: iterative, so a very deep imported chain cannot overflow the stack.
 */
export function isAcyclic(links: readonly ParentLink[]): boolean {
  const parentCount = new Map<PersonId, number>();
  const children = new Map<PersonId, PersonId[]>();
  for (const { parentId, childId } of links) {
    parentCount.set(childId, (parentCount.get(childId) ?? 0) + 1);
    if (!parentCount.has(parentId)) parentCount.set(parentId, 0);
    const list = children.get(parentId);
    if (list === undefined) children.set(parentId, [childId]);
    else list.push(childId);
  }

  const queue: PersonId[] = [];
  for (const [id, count] of parentCount) if (count === 0) queue.push(id);

  for (let i = 0; i < queue.length; i++) {
    const id = queue[i] as PersonId;
    for (const child of children.get(id) ?? []) {
      const remaining = (parentCount.get(child) ?? 0) - 1;
      parentCount.set(child, remaining);
      if (remaining === 0) queue.push(child);
    }
  }
  return queue.length === parentCount.size;
}
