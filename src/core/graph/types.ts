// Public types of the family graph, exactly as fixed by the Step 02 contract.

export type PersonId = string;
export type Sex = 'female' | 'male' | 'unknown';
export type Certainty = 'confirmed' | 'probable' | 'possible';
export type Heritability = 'may_run_in_families' | 'unclear' | 'not_a_family_risk';

export interface Condition {
  id: string;
  originalText: string; // exactly as written on the record, e.g. "dropsy"
  modernTerm?: string;
  category?: string;
  heritability?: Heritability;
  ageAtDiagnosis?: number;
  ageAtDeath?: number;
  certainty: Certainty;
  sourceId?: string;
}

export interface Person {
  id: PersonId;
  name: string;
  sex: Sex;
  birthYear?: number;
  deathYear?: number;
  birthplace?: string;
  living: boolean;
  placeholder?: boolean; // e.g. "unknown father" added so siblings can share both parents
  conditions: Condition[];
  sourceIds: string[];
}

export interface ParentLink {
  parentId: PersonId;
  childId: PersonId;
}

export interface Family {
  version: 1;
  meId: PersonId | null;
  people: Record<PersonId, Person>;
  parentLinks: ParentLink[];
}

export type GraphErrorCode =
  | 'unknown-person'
  | 'duplicate-id'
  | 'self-link'
  | 'duplicate-link'
  | 'too-many-parents'
  | 'cycle'
  | 'parent-not-older'
  | 'invalid-json'
  | 'invalid-schema';

export interface GraphError {
  code: GraphErrorCode;
  message: string;
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: GraphError };

export type PersonInput = Omit<Person, 'id' | 'conditions' | 'sourceIds'> &
  Partial<Pick<Person, 'conditions' | 'sourceIds'>>;

export type Degree = 'self' | 1 | 2 | 3 | 'distant' | 'unrelated';
