// Family graph: people, biological parent links, relationship degree to "me", cycle checks, JSON export/import.
// Pure TypeScript: no React or browser APIs. Every function is pure and never mutates its inputs.
// Spec: .kiro/specs/family-graph/

export type {
  PersonId,
  Sex,
  Certainty,
  Heritability,
  Condition,
  Person,
  ParentLink,
  Family,
  GraphErrorCode,
  GraphError,
  Result,
  PersonInput,
  Degree,
} from './types';

export { createFamily, addPerson, updatePerson, removePerson, setMe } from './people';
export { addParentLink, removeParentLink, parentsOf, childrenOf, ancestorsOf } from './links';
export { relationshipCoefficient, relationshipDegree } from './relationship';
export { findPossibleDuplicates } from './duplicates';
export { mergePeople } from './merge';
export { exportFamily, importFamily } from './serialize';

// Kept from the Step 01 scaffold; src/core/sanity.test.ts imports it.
export const MODULE_NAME = 'core/graph';
