// T6 registerGenerations: the generations of the Family Record Page, from the tree's rows.
import type { Family, PersonId } from '../graph';
import type { RegisterGeneration, TreeLayout, TreePosition } from './types';

/** A placeholder ("Unknown father") with nothing recorded is left out of the register. */
function isEmptyPlaceholder(family: Family, id: PersonId): boolean {
  if (!Object.hasOwn(family.people, id)) return false;
  const person = family.people[id];
  return person !== undefined && person.placeholder === true && person.conditions.length === 0;
}

export function registerGenerations(family: Family, layout: TreeLayout): RegisterGeneration[] {
  const meId = family.meId;
  if (meId === null || !Object.hasOwn(layout.position, meId)) return [];
  const meRow = (layout.position[meId] as TreePosition).row;
  const generations: RegisterGeneration[] = [];
  layout.rows.forEach((row, r) => {
    const ids = row.filter((id) => !isEmptyPlaceholder(family, id));
    if (ids.length > 0) generations.push({ offset: meRow - r, ids });
  });
  return generations;
}
