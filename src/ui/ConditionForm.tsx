import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { Certainty, Condition } from '../core/graph';
import type { GlossaryEntry } from '../core/glossary';
import { draftConditions } from '../core/record';
import type { NewCondition } from '../core/record';
import { familyRecordCopy as copy } from '../content/family-record';
import { CategorySelect } from './CategorySelect';
import { DraftNotes } from './DraftNotes';
import { conditionChanges, conditionFormChanged, conditionFormFrom, entryFor, preselectedCategory, readConditionForm } from './condition-form';
import type { ConditionChanges, ConditionFormErrors, ConditionFormState } from './condition-form';
import { FieldError } from './FieldError';
import { focusFirstInvalid } from './focus-invalid';
import { withoutError } from './person-form';
import { dangerButton, hintClass, inputClass, labelClass, noticeClass, primaryButton, secondaryButton } from './ui-classes';
import { useUnsaved } from './unsaved';
import { mayShowUnknown, useSettledText } from './use-typing-pause';
import { useSubmitOnce } from './use-submit-once';

const CERTAINTIES: readonly Certainty[] = ['confirmed', 'probable', 'possible'];

interface ConditionFormProps {
  idPrefix: string;
  heading: string;
  /** The condition being edited, or null for a new one. */
  initial: Condition | null;
  /**
   * Saves the condition; true once it is saved (the form is then done, G2). Step 12b R1: for an illness that is
   * already recorded, `changes` holds only the fields the person changed here (null for a new illness).
   */
  onSave: (condition: NewCondition, changes: ConditionChanges | null) => boolean;
  onCancel: () => void;
  /** D5: a living person has no age at death. */
  living: boolean;
  /** D6: the permission reminder, at the top of the form (a living person who is not me). */
  reminder: boolean;
  /** S2: "Remove" at the end of the form of an illness that is already recorded. */
  onRemove?: () => void;
  removeLabel?: string;
  /** S4: opened from another view: its first field takes the focus. */
  focusOnOpen?: boolean;
}

/** U6: what was written or remembered, the glossary notes as you type, the category, the ages and how it is known. */
export function ConditionForm({ idPrefix, heading, initial, onSave, onCancel, living, reminder, onRemove, removeLabel, focusOnOpen = false }: ConditionFormProps) {
  const [opened] = useState<ConditionFormState>(() =>
    conditionFormFrom(initial, initial === null ? [] : draftConditions(initial.originalText)),
  );
  const [state, setState] = useState<ConditionFormState>(opened);
  const [errors, setErrors] = useState<ConditionFormErrors>({});
  const drafts = useMemo(() => draftConditions(state.text), [state.text]);
  const { settled, settle } = useSettledText(state.text);
  const formRef = useRef<HTMLFormElement>(null);
  const submitOnce = useSubmitOnce();
  const id = (name: string) => `${idPrefix}-${name}`;
  // Step 12b R8: every field counts as unsaved work (N3), not only the text.
  useUnsaved(conditionFormChanged(opened, state));

  useEffect(() => {
    if (focusOnOpen) formRef.current?.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true });
  }, [focusOnOpen]);

  function setText(text: string) {
    setErrors((current) => withoutError(current, 'text'));
    setState((current) => {
      const next = { ...current, text };
      if (!current.categoryTouched) next.category = preselectedCategory(draftConditions(text), current.chosenTerm);
      return next;
    });
  }

  function choose(entry: GlossaryEntry) {
    setState((current) => ({ ...current, chosenTerm: entry.term, category: entry.category, categoryTouched: false }));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    submitOnce(() => {
      const result = readConditionForm(living ? { ...state, ageAtDeath: '' } : state, drafts);
      if (!result.ok) {
        setErrors(result.errors);
        requestAnimationFrame(() => focusFirstInvalid(formRef.current));
        return false;
      }
      setErrors({});
      return onSave(result.condition, initial === null ? null : conditionChanges(opened, state, result.condition, entryFor(drafts, state.chosenTerm)));
    });
  }

  const ageField = (name: 'ageAtDiagnosis' | 'ageAtDeath', label: string) => (
    <div>
      <label htmlFor={id(name)} className={labelClass}>
        {label}
        <span className="font-body text-sm text-ink-soft"> ({copy.common.optional})</span>
      </label>
      <input
        id={id(name)}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        className={inputClass + (errors[name] !== undefined ? ' border-warning' : '')}
        value={state[name]}
        aria-invalid={errors[name] !== undefined}
        aria-describedby={errors[name] !== undefined ? id(`${name}-error`) : undefined}
        onChange={(event) => {
          const value = event.target.value;
          setErrors((current) => withoutError(current, name));
          setState((current) => ({ ...current, [name]: value }));
        }}
      />
      <FieldError id={id(`${name}-error`)} text={errors[name]} />
    </div>
  );

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="mt-3 rounded-lg border border-ghost bg-page p-4" aria-labelledby={id('heading')}>
      <h4 id={id('heading')} className="text-lg font-semibold">
        {heading}
      </h4>
      {reminder && <p className={`mt-2 text-sm ${noticeClass}`}>{copy.livingReminder}</p>}

      <div className="mt-3">
        <label htmlFor={id('text')} className={labelClass}>
          {copy.conditions.textLabel}
        </label>
        <input
          id={id('text')}
          type="text"
          autoComplete="off"
          className={inputClass + (errors.text !== undefined ? ' border-warning' : '')}
          value={state.text}
          required
          aria-invalid={errors.text !== undefined}
          aria-describedby={[id('text-hint'), errors.text !== undefined ? id('text-error') : ''].filter(Boolean).join(' ')}
          onChange={(event) => setText(event.target.value)}
          onBlur={settle}
        />
        <p id={id('text-hint')} className={hintClass}>
          {copy.conditions.textHint}
        </p>
        <FieldError id={id('text-error')} text={errors.text} />
        <DraftNotes drafts={drafts} chosenTerm={state.chosenTerm} onChoose={choose} live unknownReady={mayShowUnknown(state.text, settled)} />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <CategorySelect
            id={id('category')}
            value={state.category}
            onChange={(category) => setState((current) => ({ ...current, category, categoryTouched: true }))}
          />
        </div>
        {ageField('ageAtDiagnosis', copy.conditions.ageAtDiagnosis)}
        {!living && ageField('ageAtDeath', copy.conditions.ageAtDeath)}
      </div>

      <fieldset className="mt-4">
        <legend className={labelClass}>{copy.conditions.certainty}</legend>
        <div className="mt-1 space-y-1">
          {CERTAINTIES.map((certainty) => (
            <label key={certainty} className="flex min-h-11 cursor-pointer items-center gap-3">
              <input
                type="radio"
                name={id('certainty')}
                value={certainty}
                className="h-5 w-5 accent-ghost"
                checked={state.certainty === certainty}
                onChange={() => setState((current) => ({ ...current, certainty }))}
              />
              <span>{copy.conditions.certaintyOptions[certainty]}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="submit" className={primaryButton}>
          {copy.conditions.save}
        </button>
        <button type="button" className={secondaryButton} onClick={onCancel}>
          {copy.common.cancel}
        </button>
        {/* S2: what loses something is at the far end of the form. */}
        {onRemove !== undefined && (
          <button type="button" className={`ml-auto ${dangerButton}`} aria-label={removeLabel} onClick={onRemove}>
            {copy.conditions.remove}
          </button>
        )}
      </div>
    </form>
  );
}
