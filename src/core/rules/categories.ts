import type { Condition } from '../graph';
import type { ConditionCategory } from './types';

/** All 18 condition categories, in the contract's order. */
export const CONDITION_CATEGORIES: readonly ConditionCategory[] = Object.freeze([
  'colorectal-cancer',
  'advanced-adenoma',
  'endometrial-cancer',
  'small-bowel-cancer',
  'ureter-cancer',
  'renal-pelvis-cancer',
  'breast-cancer',
  'ovarian-cancer',
  'other-cancer',
  'coronary-heart-disease',
  'sudden-cardiac-death',
  'heart-failure',
  'stroke',
  'diabetes',
  'kidney-disease',
  'infection',
  'injury',
  'other',
] as const);

/** True when the condition's category is one of `categories`. Unknown or missing categories never match. */
export function hasCategory(condition: Condition, categories: readonly ConditionCategory[]): boolean {
  return condition.category !== undefined && (categories as readonly string[]).includes(condition.category);
}
