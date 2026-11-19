// Public types of the risk rules, exactly as fixed by the Step 03 contract.
import type { Degree, PersonId } from '../graph';

export type ConditionCategory =
  | 'colorectal-cancer'
  | 'advanced-adenoma'
  | 'endometrial-cancer'
  | 'small-bowel-cancer'
  | 'ureter-cancer'
  | 'renal-pelvis-cancer'
  | 'breast-cancer'
  | 'ovarian-cancer'
  | 'other-cancer'
  | 'coronary-heart-disease'
  | 'sudden-cardiac-death'
  | 'heart-failure'
  | 'stroke'
  | 'diabetes'
  | 'kidney-disease'
  | 'infection'
  | 'injury'
  | 'other';

export type RuleId = 'R0' | 'R1' | 'R2' | 'R3' | 'R4' | 'R5' | 'R6';
export type FindingKind = 'ask-doctor' | 'reassurance';
export type FindingCertainty = 'high' | 'medium' | 'low';

export interface Citation {
  title: string;
  organization: string;
  year: number;
  url: string;
  section: string;
}

export interface TriggeringRelative {
  personId: PersonId;
  degree: Degree;
  conditionId: string;
}

export interface Finding {
  ruleId: RuleId;
  kind: FindingKind; // 'reassurance' only for R0
  question: string; // ask-doctor findings start with "Ask your doctor"
  explanation: string;
  relatives: TriggeringRelative[];
  certainty: FindingCertainty;
  certaintyReason: string;
  citation: Citation;
}
