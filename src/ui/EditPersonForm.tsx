import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { updatePerson } from '../core/graph';
import type { Person } from '../core/graph';
import { familyRecordCopy as copy } from '../content/family-record';
import type { ApplyChange } from './changes';
import { PersonFields } from './PersonFields';
import { focusFirstInvalid } from './focus-invalid';
import { Disclosure } from './motion';
import { personChanges, personFormFrom, readPersonForm, withoutError } from './person-form';
import type { LifeRule, PersonFormErrors, PersonFormState } from './person-form';
import { alertClass, dangerButton, primaryButton, secondaryButton } from './ui-classes';
import { useUnsaved } from './unsaved';
import { thisYear, useSubmitOnce } from './use-submit-once';

interface EditPersonFormProps {
  idPrefix: string;
  person: Person;
  isMe: boolean;
  onApply: ApplyChange;
  onDone: () => void;
  /** S2: Delete is at the end of this form. It happens at once, with Undo (B2). */
  onDelete: () => void;
  /** S3: the form was opened from another view: its first field takes the focus. */
  focusOnOpen: boolean;
}

/** The details of one person. Me is always living; a placeholder becomes a recorded person when saved (D2). */
export function EditPersonForm({ idPrefix, person, isMe, onApply, onDone, onDelete, focusOnOpen }: EditPersonFormProps) {
  const [nowYear] = useState(thisYear);
  const [form, setForm] = useState<PersonFormState>(() => personFormFrom(person));
  const [initial] = useState(form);
  const rule: LifeRule = { nowYear, fixed: isMe ? 'living' : null };
  const [errors, setErrors] = useState<PersonFormErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const submitOnce = useSubmitOnce();
  useUnsaved(JSON.stringify(form) !== JSON.stringify(initial));

  useEffect(() => {
    if (focusOnOpen) formRef.current?.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true });
  }, [focusOnOpen]);

  function submit(event: FormEvent) {
    event.preventDefault();
    submitOnce(() => {
      const read = readPersonForm(form, rule);
      if (!read.ok) {
        setErrors(read.errors);
        requestAnimationFrame(() => focusFirstInvalid(formRef.current));
        return false;
      }
      const input = read.person;
      // Step 12b R1: only what the person changed here patches the latest person; `undefined` clears a field.
      const patch = personChanges(initial, form, input, rule, person.placeholder === true);
      const error = onApply((family) => updatePerson(family, person.id, patch), copy.people.saved(input.name));
      if (error !== null) {
        setProblem(copy.errorFor(error.code));
        return false;
      }
      onDone();
      return true;
    });
  }

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="mt-3 rounded-lg border border-ghost bg-page p-4" aria-labelledby={`${idPrefix}-heading`}>
      <h4 id={`${idPrefix}-heading`} className="mb-3 text-lg font-semibold">
        {copy.people.editHeading(person.name)}
      </h4>
      <PersonFields
        idPrefix={idPrefix}
        state={form}
        errors={errors}
        onChange={(next, changed) => {
          setForm(next);
          setErrors((current) => withoutError(current, changed));
        }}
        life={rule}
      />
      <Disclosure open={problem !== null}>
        {problem !== null && (
          <p role="alert" className={`mt-4 ${alertClass}`}>
            {problem}
          </p>
        )}
      </Disclosure>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="submit" className={primaryButton}>
          {copy.common.save}
        </button>
        <button type="button" className={secondaryButton} onClick={onDone}>
          {copy.common.cancel}
        </button>
        <button type="button" className={`ml-auto ${dangerButton}`} aria-label={copy.people.deleteLabel(person.name)} onClick={onDelete}>
          {copy.people.delete}
        </button>
      </div>
    </form>
  );
}
