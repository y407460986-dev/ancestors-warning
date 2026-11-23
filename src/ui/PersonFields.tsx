import type { Sex } from '../core/graph';
import { familyRecordCopy as copy } from '../content/family-record';
import type { PersonFormErrors, PersonFormState } from './person-form';
import { errorTextClass, hintClass, inputClass, labelClass } from './ui-classes';

const SEXES: readonly Sex[] = ['female', 'male', 'unknown'];

interface PersonFieldsProps {
  idPrefix: string;
  state: PersonFormState;
  errors: PersonFormErrors;
  onChange: (next: PersonFormState) => void;
  /** Which fields to show: the start form shows only name, sex and birth year. */
  show?: { sex?: boolean; deathYear?: boolean; living?: boolean; birthplace?: boolean };
}

function Optional() {
  return <span className="font-body text-sm text-ink-soft"> ({copy.common.optional})</span>;
}

/** Name, sex, birth year, death year or "still living", and place of birth: every input has a visible label. */
export function PersonFields({ idPrefix, state, errors, onChange, show = {} }: PersonFieldsProps) {
  const { sex = true, deathYear = true, living = true, birthplace = true } = show;
  const set = (patch: Partial<PersonFormState>) => onChange({ ...state, ...patch });
  const id = (name: string) => `${idPrefix}-${name}`;
  const describedBy = (name: keyof PersonFormErrors, hint?: string) =>
    [hint, errors[name] !== undefined ? id(`${name}-error`) : undefined].filter(Boolean).join(' ') || undefined;

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label htmlFor={id('name')} className={labelClass}>
          {copy.personFields.name}
        </label>
        <input
          id={id('name')}
          type="text"
          autoComplete="off"
          className={inputClass + (errors.name !== undefined ? ' border-warning' : '')}
          value={state.name}
          required
          aria-invalid={errors.name !== undefined}
          aria-describedby={describedBy('name')}
          onChange={(event) => set({ name: event.target.value })}
        />
        {errors.name !== undefined && (
          <p id={id('name-error')} className={errorTextClass}>
            {errors.name}
          </p>
        )}
      </div>

      {sex && (
        <div>
          <label htmlFor={id('sex')} className={labelClass}>
            {copy.personFields.sex}
          </label>
          <select id={id('sex')} className={inputClass} value={state.sex} onChange={(event) => set({ sex: event.target.value as Sex })}>
            {SEXES.map((value) => (
              <option key={value} value={value}>
                {copy.sexOptions[value]}
              </option>
            ))}
          </select>
        </div>
      )}

      <div>
        <label htmlFor={id('birthYear')} className={labelClass}>
          {copy.personFields.birthYear}
          <Optional />
        </label>
        <input
          id={id('birthYear')}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          className={inputClass + (errors.birthYear !== undefined ? ' border-warning' : '')}
          value={state.birthYear}
          aria-invalid={errors.birthYear !== undefined}
          aria-describedby={describedBy('birthYear', id('year-hint'))}
          onChange={(event) => set({ birthYear: event.target.value })}
        />
        <p id={id('year-hint')} className={hintClass}>
          {copy.personFields.yearHint}
        </p>
        {errors.birthYear !== undefined && (
          <p id={id('birthYear-error')} className={errorTextClass}>
            {errors.birthYear}
          </p>
        )}
      </div>

      {(deathYear || living) && (
        <div>
          {deathYear && (
            <>
              <label htmlFor={id('deathYear')} className={labelClass}>
                {copy.personFields.deathYear}
                <Optional />
              </label>
              <input
                id={id('deathYear')}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                className={inputClass + (errors.deathYear !== undefined ? ' border-warning' : '')}
                value={state.living ? '' : state.deathYear}
                disabled={state.living}
                aria-invalid={errors.deathYear !== undefined}
                aria-describedby={describedBy('deathYear')}
                onChange={(event) => set({ deathYear: event.target.value })}
              />
              {errors.deathYear !== undefined && (
                <p id={id('deathYear-error')} className={errorTextClass}>
                  {errors.deathYear}
                </p>
              )}
            </>
          )}
          {living && (
            <label htmlFor={id('living')} className="mt-2 inline-flex min-h-11 cursor-pointer items-center gap-3">
              <input
                id={id('living')}
                type="checkbox"
                className="h-5 w-5 accent-ghost"
                checked={state.living}
                onChange={(event) => set({ living: event.target.checked })}
              />
              <span>{copy.personFields.stillLiving}</span>
            </label>
          )}
        </div>
      )}

      {birthplace && (
        <div className="sm:col-span-2">
          <label htmlFor={id('birthplace')} className={labelClass}>
            {copy.personFields.birthplace}
            <Optional />
          </label>
          <input
            id={id('birthplace')}
            type="text"
            autoComplete="off"
            className={inputClass}
            value={state.birthplace}
            onChange={(event) => set({ birthplace: event.target.value })}
          />
        </div>
      )}
    </div>
  );
}
