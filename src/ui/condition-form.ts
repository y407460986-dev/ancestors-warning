// The U6 rules for turning what the user typed and chose into a condition. Pure; no React.
import type { Certainty, Condition } from '../core/graph';
import type { GlossaryEntry } from '../core/glossary';
import type { ConditionDraft, NewCondition } from '../core/record';
import { CONDITION_CATEGORIES } from '../core/rules';
import type { ConditionCategory } from '../core/rules';
import { familyRecordCopy as copy } from '../content/family-record';
import { parseWholeNumber } from './person-form';

/** '' stands for "Not sure" (no category). */
export type CategoryChoice = ConditionCategory | '';

export function isCategory(value: unknown): value is ConditionCategory {
  return typeof value === 'string' && (CONDITION_CATEGORIES as readonly string[]).includes(value);
}

/**
 * The glossary entry a condition uses: the chosen exact entry (the first one by default), or a fuzzy entry only
 * once the user accepted it ("Yes, use this"). `chosenTerm` is the term the user picked or accepted.
 */
export function entryFor(drafts: readonly ConditionDraft[], chosenTerm: string | null): GlossaryEntry | undefined {
  const exact = drafts.filter((draft) => draft.status === 'exact' && draft.entry !== undefined);
  if (exact.length > 0) return (exact.find((draft) => draft.entry?.term === chosenTerm) ?? exact[0])?.entry;
  const fuzzy = drafts.find((draft) => draft.status === 'fuzzy' && draft.entry !== undefined);
  return fuzzy !== undefined && fuzzy.entry?.term === chosenTerm ? fuzzy.entry : undefined;
}

/**
 * U6: the category is the user's choice ('' leaves it out). `modernTerm` and `heritability` come from the glossary
 * entry, and are kept only while the chosen category equals that entry's category.
 */
export function withCategoryChoice(base: NewCondition, entry: GlossaryEntry | undefined, category: CategoryChoice): NewCondition {
  const { modernTerm: _modernTerm, category: _category, heritability: _heritability, ...rest } = base;
  const condition: NewCondition = { ...rest };
  if (category !== '') condition.category = category;
  if (entry !== undefined && category !== '' && category === entry.category) {
    const modernTerm = entry.modernMeaning[0];
    if (modernTerm !== undefined) condition.modernTerm = modernTerm;
    condition.heritability = entry.heritability;
  }
  return condition;
}

export interface ConditionFormState {
  text: string;
  category: CategoryChoice;
  /** The user picked a category themselves: typing no longer changes it. */
  categoryTouched: boolean;
  chosenTerm: string | null;
  ageAtDiagnosis: string;
  ageAtDeath: string;
  certainty: Certainty;
}

export type ConditionFormErrors = Partial<Record<'text' | 'ageAtDiagnosis' | 'ageAtDeath', string>>;

export function conditionFormFrom(condition: Condition | null, drafts: readonly ConditionDraft[]): ConditionFormState {
  if (condition === null) {
    return { text: '', category: '', categoryTouched: false, chosenTerm: null, ageAtDiagnosis: '', ageAtDeath: '', certainty: 'possible' };
  }
  // A fuzzy entry counts as accepted when the saved modern term is that entry's.
  const fuzzy = drafts.find((draft) => draft.status === 'fuzzy')?.entry;
  const exact = drafts.filter((draft) => draft.status === 'exact').map((draft) => draft.entry);
  const chosen =
    exact.find((entry) => entry?.modernMeaning[0] === condition.modernTerm)?.term ??
    (fuzzy !== undefined && fuzzy.modernMeaning[0] === condition.modernTerm ? fuzzy.term : null);
  return {
    text: condition.originalText,
    category: isCategory(condition.category) ? condition.category : '',
    categoryTouched: true,
    chosenTerm: chosen ?? null,
    ageAtDiagnosis: condition.ageAtDiagnosis === undefined ? '' : String(condition.ageAtDiagnosis),
    ageAtDeath: condition.ageAtDeath === undefined ? '' : String(condition.ageAtDeath),
    certainty: condition.certainty,
  };
}

/** The category to pre-select for these drafts: the glossary entry's, only for an exact or accepted fuzzy match. */
export function preselectedCategory(drafts: readonly ConditionDraft[], chosenTerm: string | null): CategoryChoice {
  return entryFor(drafts, chosenTerm)?.category ?? '';
}

export type ConditionFormResult = { ok: true; condition: NewCondition } | { ok: false; errors: ConditionFormErrors };

export function readConditionForm(state: ConditionFormState, drafts: readonly ConditionDraft[]): ConditionFormResult {
  const errors: ConditionFormErrors = {};
  const originalText = state.text.trim();
  if (originalText === '') errors.text = copy.conditions.textRequired;
  const ageAtDiagnosis = parseWholeNumber(state.ageAtDiagnosis);
  if (ageAtDiagnosis === null) errors.ageAtDiagnosis = copy.personFields.ageInvalid;
  const ageAtDeath = parseWholeNumber(state.ageAtDeath);
  if (ageAtDeath === null) errors.ageAtDeath = copy.personFields.ageInvalid;
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const base: NewCondition = { originalText, certainty: state.certainty };
  if (ageAtDiagnosis !== undefined && ageAtDiagnosis !== null) base.ageAtDiagnosis = ageAtDiagnosis;
  if (ageAtDeath !== undefined && ageAtDeath !== null) base.ageAtDeath = ageAtDeath;
  return { ok: true, condition: withCategoryChoice(base, entryFor(drafts, state.chosenTerm), state.category) };
}
