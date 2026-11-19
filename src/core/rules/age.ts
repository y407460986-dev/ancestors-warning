import type { Condition } from '../graph';

/**
 * True iff the condition was diagnosed before `limit`. When the age at diagnosis is missing, the age at death
 * stands in (a disease is diagnosed no later than death). With neither age the answer is false.
 */
export function effectiveAgeBelow(condition: Condition, limit: number): boolean {
  if (condition.ageAtDiagnosis !== undefined) return condition.ageAtDiagnosis < limit;
  if (condition.ageAtDeath !== undefined) return condition.ageAtDeath < limit;
  return false;
}
