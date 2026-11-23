import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import type { Certainty, Condition } from '../core/graph';
import type { GlossaryEntry } from '../core/glossary';
import { draftConditions } from '../core/record';
import type { NewCondition } from '../core/record';
import { familyRecordCopy as copy } from '../content/family-record';
import { CategorySelect } from './CategorySelect';
import { DraftNotes } from './DraftNotes';
import { conditionFormFrom, preselectedCategory, readConditionForm } from './condition-form';
import type { ConditionFormErrors, ConditionFormState } from './condition-form';
import { errorTextClass, hintClass, inputClass, labelClass, primaryButton, secondaryButton } from './ui-classes';

const CERTAINTIES: readonly Certainty[] = ['confirmed', 'probable', 'possible'];

interface ConditionFormProps {
  idPrefix: string;
  heading: string;
  /** The condition being edited, or null for a new one. */
  initial: Condition | null;
  onSave: (condition: NewCondition) => void;
  onCancel: () => void;
}

/** U6: what was written or remembered, the glossary notes as you type, the category, the ages and how sure. */
export function ConditionForm({ idPrefix, heading, initial, onSave, onCancel }: ConditionFormProps) {
  const [state, setState] = useState<ConditionFormState>(() =>
    conditionFormFrom(initial, initial === null ? [] : draftConditions(initial.originalText)),
  );
  const [errors, setErrors] = useState<ConditionFormErrors>({});
  const drafts = useMemo(() => draftConditions(state.text), [state.text]);
  const id = (name: string) => `${idPrefix}-${name}`;

  function setText(text: string) {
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
    const result = readConditionForm(state, drafts);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    onSave(result.condition);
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
        onChange={(event) => setState((current) => ({ ...current, [name]: event.target.value }))}
      />
      {errors[name] !== undefined && (
        <p id={id(`${name}-error`)} className={errorTextClass}>
          {errors[name]}
        </p>
      )}
    </div>
  );

  return (
    <form onSubmit={submit} noValidate className="mt-3 rounded-lg border border-ghost bg-page p-4" aria-labelledby={id('heading')}>
      <h4 id={id('heading')} className="font-display text-lg">
        {heading}
      </h4>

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
        />
        <p id={id('text-hint')} className={hintClass}>
          {copy.conditions.textHint}
        </p>
        {errors.text !== undefined && (
          <p id={id('text-error')} className={errorTextClass}>
            {errors.text}
          </p>
        )}
        <DraftNotes drafts={drafts} chosenTerm={state.chosenTerm} onChoose={choose} live />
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
        {ageField('ageAtDeath', copy.conditions.ageAtDeath)}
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

      <div className="mt-4 flex flex-wrap gap-3">
        <button type="submit" className={primaryButton}>
          {copy.conditions.save}
        </button>
        <button type="button" className={secondaryButton} onClick={onCancel}>
          {copy.common.cancel}
        </button>
      </div>
    </form>
  );
}
