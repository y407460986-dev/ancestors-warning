import { useState } from 'react';
import type { FormEvent } from 'react';
import { addPerson, setMe } from '../core/graph';
import type { Family } from '../core/graph';
import { familyRecordCopy as copy } from '../content/family-record';
import { familyTreeCopy as treeCopy } from '../content/family-tree';
import { PersonFields } from './PersonFields';
import { emptyPersonForm, readPersonForm } from './person-form';
import type { PersonFormErrors, PersonFormState } from './person-form';
import { alertClass, cardClass, primaryButton, secondaryButton } from './ui-classes';

interface StartFormProps {
  family: Family;
  onStarted: (family: Family, name: string) => void;
  /** Step 07 U5: offered only when the record has no people at all. */
  onShowExample?: () => void;
}

/** U2: "Start with yourself": name (required), sex, birth year. The person is living and becomes "me". */
export function StartForm({ family, onStarted, onShowExample }: StartFormProps) {
  const [form, setForm] = useState<PersonFormState>(() => emptyPersonForm({ living: true }));
  const [errors, setErrors] = useState<PersonFormErrors>({});
  const [problem, setProblem] = useState<string | null>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    const read = readPersonForm({ ...form, living: true, deathYear: '', birthplace: '' });
    if (!read.ok) {
      setErrors(read.errors);
      return;
    }
    const id = crypto.randomUUID();
    const added = addPerson(family, id, { ...read.person, living: true });
    const started = added.ok ? setMe(added.value, id) : added;
    if (!started.ok) {
      setProblem(copy.errorFor(started.error.code));
      return;
    }
    onStarted(started.value, read.person.name);
  }

  return (
    <section aria-labelledby="start-heading" className={cardClass}>
      <h2 id="start-heading" className="font-display text-2xl">
        {copy.start.heading}
      </h2>
      <p className="mt-2 max-w-2xl text-ink-soft">{copy.start.intro}</p>
      <form onSubmit={submit} noValidate className="mt-4 max-w-2xl">
        <PersonFields
          idPrefix="start"
          state={form}
          errors={errors}
          onChange={setForm}
          show={{ sex: true, deathYear: false, living: false, birthplace: false }}
        />
        {problem !== null && (
          <p role="alert" className={`mt-4 ${alertClass}`}>
            {problem}
          </p>
        )}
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
