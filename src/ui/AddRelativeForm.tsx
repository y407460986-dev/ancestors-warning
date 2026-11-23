import { useState } from 'react';
import type { FormEvent } from 'react';
import type { Family, PersonId } from '../core/graph';
import { addRelative } from '../core/record';
import type { AddRelativeRequest, Relation } from '../core/record';
import { familyRecordCopy as copy } from '../content/family-record';
import { PersonFields } from './PersonFields';
import { personOptions } from './family-view';
import { emptyPersonForm, readPersonForm } from './person-form';
import type { PersonFormErrors, PersonFormState } from './person-form';
import { alertClass, cardClass, hintClass, inputClass, labelClass, primaryButton, secondaryButton } from './ui-classes';

const RELATIONS: readonly Relation[] = ['parent', 'child', 'sibling'];

interface AddRelativeFormProps {
  family: Family;
  meId: PersonId;
  onAdded: (family: Family, name: string) => void;
}

/** U4: a parent, child, or brother or sister of a chosen person (default: me). */
export function AddRelativeForm({ family, meId, onAdded }: AddRelativeFormProps) {
  const [open, setOpen] = useState(false);
  const [relation, setRelation] = useState<Relation>('parent');
  const [anchorId, setAnchorId] = useState<PersonId>(meId);
  const [form, setForm] = useState<PersonFormState>(() => emptyPersonForm());
  const [errors, setErrors] = useState<PersonFormErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const options = personOptions(family, meId);
  const anchor = Object.hasOwn(family.people, anchorId) ? anchorId : meId;

  function submit(event: FormEvent) {
    event.preventDefault();
    const read = readPersonForm(form);
    if (!read.ok) {
      setErrors(read.errors);
      return;
    }
    setErrors({});
    const request: AddRelativeRequest = { anchorId: anchor, relation, id: crypto.randomUUID(), person: read.person };
    if (relation === 'sibling') request.placeholderIds = [crypto.randomUUID(), crypto.randomUUID()];
    const result = addRelative(family, request);
    if (!result.ok) {
      setProblem(copy.errorFor(result.error.code));
      return;
    }
    setProblem(null);
    setForm(emptyPersonForm());
    setOpen(false);
    onAdded(result.value, read.person.name);
  }

  if (!open) {
    return (
      <button type="button" className={primaryButton} onClick={() => setOpen(true)} aria-expanded={false} aria-controls="add-relative-form">
        {copy.add.heading}
      </button>
    );
  }

  return (
    <section aria-labelledby="add-relative-heading" className={cardClass} id="add-relative-form">
      <h2 id="add-relative-heading" className="font-display text-2xl">
        {copy.add.heading}
      </h2>
      <p className="mt-1 text-ink-soft">{copy.add.intro}</p>
      <form onSubmit={submit} noValidate className="mt-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="add-relation" className={labelClass}>
              {copy.add.relation}
            </label>
            <select id="add-relation" className={inputClass} value={relation} onChange={(event) => setRelation(event.target.value as Relation)}>
              {RELATIONS.map((value) => (
                <option key={value} value={value}>
                  {copy.add.relations[value]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="add-anchor" className={labelClass}>
              {copy.add.of}
            </label>
            <select id="add-anchor" className={inputClass} value={anchor} onChange={(event) => setAnchorId(event.target.value)}>
              {options.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        {relation === 'sibling' && <p className={hintClass}>{copy.add.siblingNote}</p>}
        <div className="mt-4">
          <PersonFields idPrefix="add" state={form} errors={errors} onChange={setForm} />
        </div>
        {problem !== null && (
          <p role="alert" className={`mt-4 ${alertClass}`}>
            {problem}
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="submit" className={primaryButton}>
            {copy.add.submit}
          </button>
          <button
            type="button"
            className={secondaryButton}
            onClick={() => {
              setOpen(false);
              setProblem(null);
              setErrors({});
            }}
          >
            {copy.common.cancel}
          </button>
        </div>
      </form>
    </section>
  );
}
