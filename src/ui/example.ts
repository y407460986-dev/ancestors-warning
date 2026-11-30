// Step 12b R5: the fictional example family is the example only while nobody was added to it. Pure; no React.
import type { Person, PersonId } from '../core/graph';
import type { FamilyRecord } from '../core/record';
import { createFictionalFamily } from '../demo/fictional-family';

/** The ids of the example's own people (the example is invented; none of them carries a source). */
const EXAMPLE_IDS: ReadonlySet<PersonId> = new Set(Object.keys(createFictionalFamily().family.people));

/**
 * The people of this record that were added to the example by the person: anyone who is not one of the example's
 * own people, and an example person who now carries a source (a real certificate was saved for them). An empty
 * placeholder stands for nobody and is not counted (design.md, contract issue 31); a placeholder that carries a
 * source or an illness holds the person's own details and is (GPT review round 2). For a real record that is
 * everyone recorded.
 */
export function addedToExample(record: FamilyRecord): Person[] {
  return Object.values(record.family.people).filter((person) => {
    const ownDetails = person.sourceIds.length > 0 || (person.placeholder === true && person.conditions.length > 0);
    return ownDetails || (person.placeholder !== true && !EXAMPLE_IDS.has(person.id));
  });
}

/** Whether the record holds someone real: someone added to the example, or anyone in a real record (B2). */
export function holdsSomeoneReal(record: FamilyRecord): boolean {
  return addedToExample(record).length > 0;
}
