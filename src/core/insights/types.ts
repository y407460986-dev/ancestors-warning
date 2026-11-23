// Public types of the family insights, exactly as fixed by the Step 08 contract.
import type { PersonId } from '../graph';
import type { Finding, RuleId } from '../rules';

export type ElderQuestionKind =
  | 'missing-parents'
  | 'unknown-person'
  | 'cause-unknown'
  | 'age-unknown'
  | 'unclear-term'
  | 'unconfirmed';

export interface ElderQuestion {
  kind: ElderQuestionKind;
  personId: PersonId; // missing-parents: the person whose parents are missing
  conditionId: string | null; // set for age-unknown, unclear-term, unconfirmed; otherwise null
  degree: 1 | 2 | 3;
  note: string | null; // unclear-term only (I1); otherwise null
}

export interface FamilyLetter {
  recipientId: PersonId;
  degree: 1 | 2 | 3 | 'distant';
  questions: Finding[]; // the recipient's own ask-doctor findings
  reassurance: Finding[]; // the recipient's own R0 findings
}

export interface TimelineEntry {
  ruleId: RuleId;
  fromAge: number | null;
  fromYear: number | null;
  everyYears: number | null;
  due: boolean;
}

export type ConditionGroup = 'heart' | 'cancer' | 'diabetes' | 'not-inherited' | 'other';
