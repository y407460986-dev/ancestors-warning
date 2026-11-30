import type { Sex } from '../core/graph';
import { familyRecordCopy as copy } from '../content/family-record';
import type { Life } from './flow';
import { FieldError } from './FieldError';
import { Disclosure } from './motion';
import { effectiveLife } from './person-form';
import type { LifeRule, PersonFormErrors, PersonFormField, PersonFormState } from './person-form';
import { hintClass, inputClass, labelClass } from './ui-classes';

const SEXES: readonly Sex[] = ['female', 'male', 'unknown'];
const LIVES: readonly Life[] = ['living', 'died'];

interface PersonFieldsProps {
  idPrefix: string;
  state: PersonFormState;
  errors: PersonFormErrors;
  /** `changed` is the field whose error should go now (N5). */
  onChange: (next: PersonFormState, changed: PersonFormField | null) => void;
  /** D2: how living or died is decided; `fixed` hides the choice. */
  life: LifeRule;
  /** Which fields to show (D1: "Add a relative" takes the sex from the word). */
  show?: { sex?: boolean; birthplace?: boolean };
}

function Optional() {
  return <span className="font-body text-sm text-ink-soft"> ({copy.common.optional})</span>;
}

/**
 * Name, sex, birth year, living or died, the death year (only for someone who has died) and the place of birth.
 * Every input has a visible label. D2: the choice is above the death year; the years choose it when they can, and
 * typing a death year chooses "Has died".
 */
export function PersonFields({ idPrefix, state, errors, onChange, life: rule, show = {} }: PersonFieldsProps) {
  const { sex = true, birthplace = true } = show;
  const set = (patch: Partial<PersonFormState>, changed: PersonFormField | null) => onChange({ ...state, ...patch }, changed);
  const id = (name: string) => `${idPrefix}-${name}`;
  const describedBy = (name: PersonFormField, hint?: string) =>
    [hint, errors[name] !== undefined ? id(`${name}-error`) : undefined].filter(Boolean).join(' ') || undefined;
  const life = effectiveLife(state, rule);
  const asked = rule.fixed !== 'living' && rule.fixed !== 'died';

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
          onChange={(event) => set({ name: event.target.value }, 'name')}
        />
        <FieldError id={id('name-error')} text={errors.name} />
      </div>

      {sex && (
        <div>
          <label htmlFor={id('sex')} className={labelClass}>
            {copy.personFields.sex}
          </label>
          <select id={id('sex')} className={inputClass} value={state.sex} onChange={(event) => set({ sex: event.target.value as Sex }, null)}>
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
          onChange={(event) => set({ birthYear: event.target.value }, 'birthYear')}
        />
        <p id={id('year-hint')} className={hintClass}>
          {copy.personFields.yearHint}
        </p>
        <FieldError id={id('birthYear-error')} text={errors.birthYear} />
      </div>

      {asked && (
        <fieldset className="sm:col-span-2" aria-describedby={errors.life !== undefined ? id('life-error') : undefined}>
          <legend className={labelClass}>{copy.personFields.life}</legend>
          <div className="mt-1 flex flex-wrap gap-x-6">
            {LIVES.map((value, index) => (
              <label key={value} className="flex min-h-11 cursor-pointer items-center gap-3">
                <input
                  type="radio"
                  name={id('life')}
                  value={value}
                  className="h-5 w-5 accent-ghost"
                  checked={life === value}
                  aria-invalid={index === 0 && errors.life !== undefined ? true : undefined}
                  onChange={() => set({ life: value }, 'life')}
                />
                <span>{value === 'living' ? copy.personFields.living : copy.personFields.died}</span>
              </label>
            ))}
          </div>
          <FieldError id={id('life-error')} text={errors.life} />
        </fieldset>
      )}

      <Disclosure open={life === 'died'} className="sm:col-span-2">
        {life === 'died' && (
          <div className="sm:w-1/2 sm:pr-2">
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
              value={state.deathYear}
              aria-invalid={errors.deathYear !== undefined}
              aria-describedby={describedBy('deathYear')}
              // D2: typing a death year chooses "Has died".
              onChange={(event) => set({ deathYear: event.target.value, life: asked && event.target.value.trim() !== '' ? 'died' : state.life }, 'deathYear')}
            />
            <FieldError id={id('deathYear-error')} text={errors.deathYear} />
          </div>
        )}
      </Disclosure>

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
            onChange={(event) => set({ birthplace: event.target.value }, null)}
          />
        </div>
      )}
    </div>
  );
}
