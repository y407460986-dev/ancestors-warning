// Public types of the family tree layout, exactly as fixed by the Step 07 contract.
import type { PersonId } from '../graph';

export interface TreePosition {
  row: number; // row 0 is the top row
  x: number;
}

export interface TreeUnion {
  parentIds: PersonId[];
  childIds: PersonId[];
}

export interface TreeLayout {
  rows: PersonId[][]; // rows[r]: the people in row r, left to right
  position: Record<PersonId, TreePosition>; // one entry per person in `rows`
  unions: TreeUnion[]; // children grouped by their exact set of parents
  others: PersonId[]; // people not connected to me through parent links
}

export interface RegisterGeneration {
  offset: number; // generations above me (negative = below)
  ids: PersonId[];
}
