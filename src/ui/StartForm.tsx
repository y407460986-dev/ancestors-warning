import { useState } from 'react';
import type { FormEvent } from 'react';
import { addPerson, setMe } from '../core/graph';
import type { Family } from '../core/graph';
import { familyRecordCopy as copy } from '../content/family-record';
import { PersonFields } from './PersonFields';
import { emptyPersonForm, readPersonForm } from './person-form';
import type { PersonFormErrors, PersonFormState } from './person-form';
import { alertClass, cardClass, primaryButton } from './ui-classes';

interface StartFormProps {
  family: Family;
  onStarted: (family: Family, name: string) => void;
}

/** U2: "Start with yourself": name (required), sex, birth year. The person is living and becomes "me". */
export function StartForm({ family, onStarted }: StartFormProps) {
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
    </section>
  );
}
