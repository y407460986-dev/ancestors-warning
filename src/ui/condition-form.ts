// The U6 rules for turning what the user typed and chose into a condition. Pure; no React.
import { updatePerson } from '../core/graph';
import type { Certainty, Condition, Family, PersonId, Result } from '../core/graph';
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

/**
 * The fields of a recorded illness a form can hand over; a key set to `undefined` clears an optional field.
 * `meaningFrom` (Step 12b, GPT review round 2): the text or the chosen term changed but the category did not, so the
 * modern term and heritability are worked out again from this glossary entry against the latest category.
 */
export type ConditionChanges = Partial<NewCondition> & { meaningFrom?: GlossaryEntry | null };

/**
 * Step 12b R1: only the fields of one illness that the person changed in the form, compared with what it `opened`
 * with, taken from the validated `read` condition. A changed category hands over the meaning as one group (category,
 * modern term, heritability), because the modern term and heritability are kept only while the glossary entry's
 * category is chosen. A changed text or chosen term alone keeps the latest category (it may have changed meanwhile,
 * e.g. by Undo) and works the modern term and heritability out again against it (`meaningFrom`, from `entry`).
 */
export function conditionChanges(
  opened: ConditionFormState,
  now: ConditionFormState,
  read: NewCondition,
  entry?: GlossaryEntry,
): ConditionChanges {
  const changes: ConditionChanges = {};
  const textChanged = now.text.trim() !== opened.text.trim();
  if (textChanged) changes.originalText = read.originalText;
  if (now.category !== opened.category) {
    changes.category = read.category;
    changes.modernTerm = read.modernTerm;
    changes.heritability = read.heritability;
  } else if (textChanged || now.chosenTerm !== opened.chosenTerm) {
    changes.meaningFrom = entry ?? null;
  }
  if (now.ageAtDiagnosis.trim() !== opened.ageAtDiagnosis.trim()) changes.ageAtDiagnosis = read.ageAtDiagnosis;
  if (now.ageAtDeath.trim() !== opened.ageAtDeath.trim()) changes.ageAtDeath = read.ageAtDeath;
  if (now.certainty !== opened.certainty) changes.certainty = read.certainty;
  return changes;
}

/**
 * The latest illness with the changes applied; `undefined` removes a key. The id and the source stay. With
 * `meaningFrom`, the latest category stays and the modern term and heritability follow it (U6, `withCategoryChoice`).
 */
export function patchCondition(latest: Condition, changes: ConditionChanges): Condition {
  const next: Record<string, unknown> = { ...latest };
  for (const [key, value] of Object.entries(changes)) {
    if (key === 'id' || key === 'sourceId' || key === 'meaningFrom') continue;
    if (value === undefined) delete next[key];
    else next[key] = value;
  }
  if (Object.hasOwn(changes, 'meaningFrom') && !Object.hasOwn(changes, 'category')) {
    const category: CategoryChoice = isCategory(latest.category) ? latest.category : '';
    const meaning = withCategoryChoice({ originalText: String(next.originalText ?? ''), certainty: latest.certainty }, changes.meaningFrom ?? undefined, category);
    for (const key of ['modernTerm', 'heritability'] as const) {
      if (meaning[key] === undefined) delete next[key];
      else next[key] = meaning[key];
    }
  }
  return next as unknown as Condition;
}

/**
 * The change that saves one illness of a person, run on the latest family (G1). A new illness (`changes === null`)
 * is added whole. A recorded one is patched with only the fields the person changed (R1) and keeps its source. A
 * person or an illness that is no longer there is refused; an illness is never added again by its edit form
 * (design.md, contract issue 27).
 */
export function conditionChange(
  personId: PersonId,
  conditionId: string,
  condition: NewCondition,
  changes: ConditionChanges | null,
): (family: Family) => Result<Family> {
  return (family) => {
    const person = Object.hasOwn(family.people, personId) ? family.people[personId] : undefined;
    if (person === undefined) return updatePerson(family, personId, {}); // unknown-person
    if (changes === null) return updatePerson(family, personId, { conditions: [...person.conditions, { ...condition, id: conditionId }] });
    if (!person.conditions.some((c) => c.id === conditionId)) {
      return { ok: false, error: { code: 'unknown-person', message: `No illness with id ${JSON.stringify(conditionId)} for this person.` } };
    }
    return updatePerson(family, personId, {
      conditions: person.conditions.map((c) => (c.id === conditionId ? patchCondition(c, changes) : c)),
    });
  };
}

/** Step 12b R8: whether any field of the illness form differs from what it opened with (unsaved work, N3). */
export function conditionFormChanged(opened: ConditionFormState, now: ConditionFormState): boolean {
  return (
    now.text.trim() !== opened.text.trim() ||
    now.category !== opened.category ||
    now.chosenTerm !== opened.chosenTerm ||
    now.ageAtDiagnosis.trim() !== opened.ageAtDiagnosis.trim() ||
    now.ageAtDeath.trim() !== opened.ageAtDeath.trim() ||
    now.certainty !== opened.certainty
  );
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
