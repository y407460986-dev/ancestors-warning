// layoutTree: T1 who is in the tree, T2 rows, T3 order within a row, T4 positions, T5 unions.
// Every walk is iterative, so a family of any depth cannot overflow the call stack.
import type { Family, Person, PersonId } from '../graph';
import { comparePeople, compareStrings } from './compare';
import type { TreeLayout, TreePosition, TreeUnion } from './types';

const NONE: readonly PersonId[] = Object.freeze([]);

/** Parent and child lists of every person, from the links between known people, each list without duplicates. */
function linkMaps(family: Family, people: ReadonlyMap<PersonId, Person>) {
  const parents = new Map<PersonId, PersonId[]>();
  const children = new Map<PersonId, PersonId[]>();
  const add = (map: Map<PersonId, PersonId[]>, key: PersonId, value: PersonId) => {
    const list = map.get(key);
    if (list === undefined) map.set(key, [value]);
    else if (!list.includes(value)) list.push(value);
  };
  for (const { parentId, childId } of family.parentLinks) {
    if (parentId === childId || !people.has(parentId) || !people.has(childId)) continue;
    add(parents, childId, parentId);
    add(children, parentId, childId);
  }
  return {
    parentsOf: (id: PersonId): readonly PersonId[] => parents.get(id) ?? NONE,
    childrenOf: (id: PersonId): readonly PersonId[] => children.get(id) ?? NONE,
  };
}

/** T1: me plus everyone reachable from me through parent links in either direction (breadth-first). */
function treeMembers(
  meId: PersonId,
  parentsOf: (id: PersonId) => readonly PersonId[],
  childrenOf: (id: PersonId) => readonly PersonId[],
): Set<PersonId> {
  const members = new Set<PersonId>([meId]);
  const queue: PersonId[] = [meId];
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i] as PersonId;
    for (const next of [...parentsOf(id), ...childrenOf(id)]) {
      if (members.has(next)) continue;
      members.add(next);
      queue.push(next);
    }
  }
  return members;
}

export function layoutTree(family: Family): TreeLayout {
  const people = new Map<PersonId, Person>();
  for (const id of Object.keys(family.people)) people.set(id, family.people[id] as Person);
  const compareIds = (a: PersonId, b: PersonId): number => comparePeople(people.get(a) as Person, people.get(b) as Person);
  const sorted = (ids: Iterable<PersonId>): PersonId[] => [...ids].sort(compareIds);

  const meId = family.meId;
  // C1: a meId that names nobody is treated like null.
  if (meId === null || !people.has(meId)) {
    return { rows: [], position: {}, unions: [], others: sorted(people.keys()) };
  }

  const { parentsOf, childrenOf } = linkMaps(family, people);
  const members = treeMembers(meId, parentsOf, childrenOf);
  const others = sorted([...people.keys()].filter((id) => !members.has(id)));

  // T2.1 top(p) = 0 without parents, else 1 + max(top(parent)): Kahn's algorithm over the tree.
  const top = new Map<PersonId, number>();
  const waiting = new Map<PersonId, number>();
  const ready: PersonId[] = [];
  for (const id of members) {
    const count = parentsOf(id).length;
    waiting.set(id, count);
    top.set(id, 0);
    if (count === 0) ready.push(id);
  }
  for (let i = 0; i < ready.length; i++) {
    const id = ready[i] as PersonId;
    const level = top.get(id) as number;
    for (const child of childrenOf(id)) {
      if ((top.get(child) as number) < level + 1) top.set(child, level + 1);
      const left = (waiting.get(child) as number) - 1;
      waiting.set(child, left);
      if (left === 0) ready.push(child);
    }
  }
  if (ready.length !== members.size) throw new Error('layoutTree: the parent links contain a cycle.');

  // T2.2 In decreasing top: row = top without children, else min(row(child)) − 1.
  const row = new Map<PersonId, number>();
  for (const id of [...members].sort((a, b) => (top.get(b) as number) - (top.get(a) as number))) {
    const kids = childrenOf(id);
    if (kids.length === 0) {
      row.set(id, top.get(id) as number);
    } else {
      let lowest = Infinity;
      for (const kid of kids) lowest = Math.min(lowest, row.get(kid) as number);
      row.set(id, lowest - 1);
    }
  }
  const rowOf = (id: PersonId): number => row.get(id) as number;

  // T3 Order within a row: the contract's recursive visit, run on an explicit stack in the same order.
  let lastRow = 0;
  for (const value of row.values()) lastRow = Math.max(lastRow, value);
  const rows: PersonId[][] = Array.from({ length: lastRow + 1 }, () => []);
  const placed = new Set<PersonId>();
  const visited = new Set<PersonId>();
  const place = (id: PersonId): void => {
    if (placed.has(id)) return;
    placed.add(id);
    (rows[rowOf(id)] as PersonId[]).push(id);
  };
  const partners = (id: PersonId): PersonId[] => {
    const found = new Set<PersonId>();
    for (const kid of childrenOf(id)) for (const parent of parentsOf(kid)) if (parent !== id) found.add(parent);
    return sorted(found);
  };

  interface Task {
    id: PersonId;
    partnersFirst: boolean;
  }
  interface Frame {
    tasks: Task[];
    next: number;
  }
  const stack: Frame[] = [];
  const call = (id: PersonId, partnersFirst: boolean): void => {
    if (visited.has(id)) return;
    visited.add(id);
    const theirPartners = partners(id);
    const same = theirPartners.filter((other) => rowOf(other) === rowOf(id));
    if (partnersFirst) {
      same.forEach(place);
      place(id);
    } else {
      place(id);
      same.forEach(place);
    }
    const kids = sorted(childrenOf(id));
    const tasks: Task[] = kids.map((kid, i) => ({ id: kid, partnersFirst: i === 0 && kids.length >= 2 }));
    for (const other of theirPartners) tasks.push({ id: other, partnersFirst: false });
    stack.push({ tasks, next: 0 });
  };
  const visit = (id: PersonId): void => {
    call(id, false);
    while (stack.length > 0) {
      const frame = stack[stack.length - 1] as Frame;
      if (frame.next >= frame.tasks.length) {
        stack.pop();
        continue;
      }
      const task = frame.tasks[frame.next++] as Task;
      call(task.id, task.partnersFirst);
    }
  };
  for (const id of [...members].sort((a, b) => rowOf(a) - rowOf(b) || compareIds(a, b))) visit(id);

  // T4 Positions: each row centred on 0, one unit apart. Own keys only, so "__proto__" is an ordinary id.
  const entries: Array<[PersonId, TreePosition]> = [];
  rows.forEach((ids, r) => ids.forEach((id, i) => entries.push([id, { row: r, x: i - (ids.length - 1) / 2 }])));
  const position: Record<PersonId, TreePosition> = Object.fromEntries(entries);
  const positions = new Map(entries);
  const byPosition = (a: PersonId, b: PersonId): number => {
    const pa = positions.get(a) as TreePosition;
    const pb = positions.get(b) as TreePosition;
    return pa.row - pb.row || pa.x - pb.x;
  };

  // T5 Unions: children grouped by their exact set of parents.
  const groups = new Map<string, { key: PersonId[]; parentIds: PersonId[]; childIds: PersonId[] }>();
  for (const id of members) {
    const theirParents = parentsOf(id);
    if (theirParents.length === 0) continue;
    const key = [...theirParents].sort(compareStrings);
    const keyText = JSON.stringify(key);
    const group = groups.get(keyText);
    if (group === undefined) groups.set(keyText, { key, parentIds: [...theirParents], childIds: [id] });
    else group.childIds.push(id);
  }
  const unions: TreeUnion[] = [...groups.values()]
    .sort((a, b) => compareIdLists(a.key, b.key))
    .map((group) => ({ parentIds: group.parentIds.sort(byPosition), childIds: group.childIds.sort(byPosition) }));

  return { rows, position, unions, others };
}

/** Element by element in plain string order; a list that is a prefix of the other comes first. */
function compareIdLists(a: readonly PersonId[], b: readonly PersonId[]): number {
  const length = Math.min(a.length, b.length);
  for (let i = 0; i < length; i++) {
    const order = compareStrings(a[i] as PersonId, b[i] as PersonId);
    if (order !== 0) return order;
  }
  return a.length - b.length;
}
