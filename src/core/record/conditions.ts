// R6 draftConditions and R7 conditionFromDraft: what the glossary recognises in a cause of death. Never guesses:
// a fuzzy match fills nothing until the user accepts it.
import { findTermsInText, lookupTerm } from '../glossary';
import type { GlossaryEntry } from '../glossary';
import type { ConditionDraft, ConditionExtra, NewCondition } from './types';

/** R6. */
export function draftConditions(text: string): ConditionDraft[] {
  const t = typeof text === 'string' ? text.trim() : '';
  if (t === '') return [];

  const entries: GlossaryEntry[] = [];
  for (const result of findTermsInText(t)) {
    const entry = result.entry;
    if (entry !== undefined && !entries.some((seen) => seen.term === entry.term)) entries.push(entry);
  }
  if (entries.length > 0) return entries.map((entry) => ({ originalText: t, status: 'exact', entry }));

  const lookup = lookupTerm(t);
  if ((lookup.status === 'exact' || lookup.status === 'fuzzy') && lookup.entry !== undefined) {
    return [{ originalText: t, status: lookup.status, entry: lookup.entry }];
  }
  return [{ originalText: t, status: 'unknown' }];
}

/** R7. */
export function conditionFromDraft(draft: ConditionDraft, extra: ConditionExtra): NewCondition {
  const condition: NewCondition = { originalText: draft.originalText, certainty: extra.certainty };
  if (extra.ageAtDiagnosis !== undefined) condition.ageAtDiagnosis = extra.ageAtDiagnosis;
  if (extra.ageAtDeath !== undefined) condition.ageAtDeath = extra.ageAtDeath;
  if (draft.status === 'exact' && draft.entry !== undefined) {
    const modernTerm = draft.entry.modernMeaning[0];
    if (modernTerm !== undefined) condition.modernTerm = modernTerm;
    condition.category = draft.entry.category;
    condition.heritability = draft.entry.heritability;
  }
  return condition;
}
