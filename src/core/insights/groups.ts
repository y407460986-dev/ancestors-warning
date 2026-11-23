// I4 conditionGroup and personGroups: five simple illness groups for the tree colours.
import type { Condition, Person } from '../graph';
import type { ConditionGroup } from './types';

/** The five groups, in the contract's order (the legend and chip order). */
export const CONDITION_GROUPS: readonly ConditionGroup[] = Object.freeze([
  'heart',
  'cancer',
  'diabetes',
  'not-inherited',
  'other',
] as const);

const HEART: ReadonlySet<string> = new Set(['coronary-heart-disease', 'sudden-cardiac-death', 'heart-failure', 'stroke']);
const CANCER: ReadonlySet<string> = new Set([
  'colorectal-cancer',
  'advanced-adenoma',
  'endometrial-cancer',
  'small-bowel-cancer',
  'ureter-cancer',
  'renal-pelvis-cancer',
  'breast-cancer',
  'ovarian-cancer',
  'other-cancer',
]);
const NOT_INHERITED: ReadonlySet<string> = new Set(['infection', 'injury']);

/** I4: the first matching group wins. Categories are matched exactly; unknown or missing ones fall through. */
export function conditionGroup(condition: Pick<Condition, 'category' | 'heritability'>): ConditionGroup {
  const category = typeof condition.category === 'string' ? condition.category : undefined;
  if (category !== undefined && HEART.has(category)) return 'heart';
  if (category !== undefined && CANCER.has(category)) return 'cancer';
  if (category === 'diabetes') return 'diabetes';
  if ((category !== undefined && NOT_INHERITED.has(category)) || condition.heritability === 'not_a_family_risk') {
    return 'not-inherited';
  }
  return 'other';
}

/** The distinct groups of the person's conditions, in CONDITION_GROUPS order. */
export function personGroups(person: Person): ConditionGroup[] {
  const found = new Set(person.conditions.map(conditionGroup));
  return CONDITION_GROUPS.filter((group) => found.has(group));
}
