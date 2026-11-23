// Public types of the family record, exactly as fixed by the Step 06 contract.
import type { Certainty, Condition, Family, PersonId, PersonInput } from '../graph';
import type { FieldKey } from '../certificate';
import type { GlossaryEntry, LookupStatus } from '../glossary';

export type SourceId = string;

export interface CertificateSource {
  id: SourceId;
  kind: 'certificate';
  fileName: string; // '' when unknown. The image itself is never stored.
  fields: Record<FieldKey, string>; // the 12 field texts exactly as the user confirmed them
}

export interface FamilyRecord {
  version: 1;
  family: Family;
  sources: Record<SourceId, CertificateSource>;
}

export type Relation = 'parent' | 'child' | 'sibling';

export interface AddRelativeRequest {
  anchorId: PersonId; // the person the new relative is related to
  relation: Relation; // the new person is the anchor's parent / child / sibling
  id: PersonId; // id of the new person
  person: PersonInput;
  placeholderIds?: PersonId[]; // ids for placeholder parents ('sibling' only), used in order
}

export type KinshipKey =
  | 'self'
  | 'parent'
  | 'child'
  | 'sibling'
  | 'half-sibling'
  | 'grandparent'
  | 'grandchild'
  | 'aunt-uncle'
  | 'niece-nephew'
  | 'cousin'
  | 'other-blood'
  | 'not-blood';

export interface Kinship {
  key: KinshipKey;
  up: number; // generations from `from` up to the closest common ancestor
  down: number; // generations from that ancestor down to `to`
  side?: 'father' | 'mother';
}

export interface ConditionDraft {
  originalText: string;
  status: LookupStatus; // 'exact' | 'fuzzy' | 'unknown'
  entry?: GlossaryEntry; // present for 'exact' and 'fuzzy'
}

export type NewCondition = Omit<Condition, 'id' | 'sourceId'>;

export interface ConditionExtra {
  certainty: Certainty;
  ageAtDiagnosis?: number;
  ageAtDeath?: number;
}

export interface CertificatePeople {
  deceased: PersonInput;
  father: PersonInput | null;
  mother: PersonInput | null;
  ageAtDeath?: number;
}

export type CauseField = 'causeOfDeath' | 'contributoryCause';

export interface CertificateProposal extends CertificatePeople {
  conditions: Array<{ field: CauseField; draft: ConditionDraft; condition: NewCondition }>;
  matches: { deceased: PersonId[]; father: PersonId[]; mother: PersonId[] };
}

export type PersonChoice = { kind: 'existing'; id: PersonId } | { kind: 'new'; id: PersonId; person: PersonInput };

export interface CertificatePlan {
  sourceId: SourceId;
  fileName: string;
  fields: Record<FieldKey, string>;
  deceased: PersonChoice & { link?: { anchorId: PersonId; relation: Relation; placeholderIds?: PersonId[] } };
  father: PersonChoice | null; // null = do not record
  mother: PersonChoice | null;
  conditions: Array<NewCondition & { id: string }>; // added to the deceased
}
