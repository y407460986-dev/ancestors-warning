import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { addPerson, setMe } from '../core/graph';
import { familyRecordCopy as copy } from '../content/family-record';
import { familyTreeCopy as treeCopy } from '../content/family-tree';
import type { ApplyChange } from './changes';
import { PersonFields } from './PersonFields';
import { focusFirstInvalid } from './focus-invalid';
import { Disclosure } from './motion';
import { emptyPersonForm, readPersonForm, withoutError } from './person-form';
import type { PersonFormErrors, PersonFormState } from './person-form';
import { alertClass, cardClass, primaryButton, secondaryButton } from './ui-classes';
import { useUnsaved } from './unsaved';
import { thisYear, useSubmitOnce } from './use-submit-once';

interface StartFormProps {
  onApply: ApplyChange;
  /** Step 07 U5: offered only when the record has no people at all. */
  onShowExample?: () => void;
}

/** U2: "Start with yourself": name (required), sex, birth year. The person is living and becomes "me". */
export function StartForm({ onApply, onShowExample }: StartFormProps) {
  const [nowYear] = useState(thisYear);
  const [form, setForm] = useState<PersonFormState>(() => emptyPersonForm({ life: 'living' }));
  const [errors, setErrors] = useState<PersonFormErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const submitOnce = useSubmitOnce();
  useUnsaved(form.name.trim() !== '' || form.birthYear !== '');

  function submit(event: FormEvent) {
    event.preventDefault();
    submitOnce(() => {
      const read = readPersonForm({ ...form, deathYear: '', birthplace: '' }, { nowYear, fixed: 'living' });
      if (!read.ok) {
        setErrors(read.errors);
        requestAnimationFrame(() => focusFirstInvalid(formRef.current));
        return false;
      }
      const id = crypto.randomUUID();
      const error = onApply((family) => {
        const added = addPerson(family, id, { ...read.person, living: true });
        return added.ok ? setMe(added.value, id) : added;
      }, copy.start.started(read.person.name));
      if (error !== null) {
        setProblem(copy.errorFor(error.code));
        return false;
      }
      return true;
    });
  }

  return (
    <section aria-labelledby="start-heading" className={cardClass}>
      <h2 id="start-heading" className="font-display text-2xl">
        {copy.start.heading}
      </h2>
      <p className="mt-2 max-w-2xl text-ink-soft">{copy.start.intro}</p>
      <form ref={formRef} onSubmit={submit} noValidate className="mt-4 max-w-2xl">
        <PersonFields
          idPrefix="start"
          state={form}
          errors={errors}
          onChange={(next, changed) => {
            setForm(next);
            setErrors((current) => withoutError(current, changed));
          }}
          life={{ nowYear, fixed: 'living' }}
          show={{ sex: true, birthplace: false }}
        />
        <Disclosure open={problem !== null}>
          {problem !== null && (
            <p role="alert" className={`mt-4 ${alertClass}`}>
              {problem}
            </p>
          )}
        </Disclosure>
        <button type="submit" className={`mt-4 ${primaryButton}`}>
          {copy.start.submit}
        </button>
      </form>
      {onShowExample !== undefined && (
        <div className="mt-6 max-w-2xl border-t border-rule pt-4">
          <p className="text-ink-soft">{treeCopy.example.offer}</p>
          <button type="button" className={`mt-3 ${secondaryButton}`} onClick={onShowExample}>
            {treeCopy.showExample}
          </button>
        </div>
      )}
    </section>
  );
}
