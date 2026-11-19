// Guideline rules R0–R6: turn the family graph into "Questions to ask your doctor", each with a citation.
// Pure TypeScript on top of src/core/graph: no React or browser APIs. Never diagnoses; see medical-safety.md.
// Spec: .kiro/specs/risk-rules/

export type {
  ConditionCategory,
  RuleId,
  FindingKind,
  FindingCertainty,
  Citation,
  TriggeringRelative,
  Finding,
} from './types';

export { CONDITION_CATEGORIES } from './categories';
export { BANNED_PHRASES } from './banned-phrases';
export { effectiveAgeBelow } from './age';
export { CITATIONS, evaluateRules } from './evaluate';

// Kept from the Step 01 scaffold; src/core/sanity.test.ts imports it.
export const MODULE_NAME = 'core/rules';
