import { useState } from 'react';
import type { FormEvent } from 'react';
import { removePerson, updatePerson } from '../core/graph';
import type { Condition, Family, Person, Result } from '../core/graph';
import type { NewCondition } from '../core/record';
import { familyRecordCopy as copy } from '../content/family-record';
import { ConditionForm } from './ConditionForm';
import { ConfirmDialog } from './ConfirmDialog';
import { PersonFields } from './PersonFields';
import { linkedNames, yearsText } from './family-view';
import type { PersonRow } from './family-view';
import { personFormFrom, readPersonForm } from './person-form';
import type { PersonFormErrors, PersonFormState } from './person-form';
import { alertClass, dangerButton, noticeClass, primaryButton, secondaryButton } from './ui-classes';

type Mode =
  | { kind: 'view' }
  | { kind: 'edit-person'; form: PersonFormState; errors: PersonFormErrors }
  | { kind: 'add-condition' }
  | { kind: 'edit-condition'; id: string };

interface PersonCardProps {
  family: Family;
  row: PersonRow;
  /** Stores a changed family and shows the message. */
  onChange: (family: Family, message: string) => void;
}

const smallButton =
  'inline-flex min-h-11 items-center justify-center rounded-md border border-rule bg-page px-3 py-2 text-sm text-ink hover:border-ink';

/** One person in the people list: who they are to me, their years and illnesses, and the edit/delete actions. */
export function PersonCard({ family, row, onChange }: PersonCardProps) {
  const { person, label } = row;
  const [mode, setMode] = useState<Mode>({ kind: 'view' });
  const [confirm, setConfirm] = useState<{ kind: 'person' } | { kind: 'condition'; condition: Condition } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const idPrefix = `person-${person.id.replace(/[^\w-]/g, '_')}`;
  const isMe = family.meId === person.id;

  function finish(result: Result<Family>, message: string): void {
    if (!result.ok) {
      setProblem(copy.errorFor(result.error.code));
      return;
    }
    setProblem(null);
    setMode({ kind: 'view' });
    onChange(result.value, message);
  }

  function saveDetails(event: FormEvent) {
    event.preventDefault();
    if (mode.kind !== 'edit-person') return;
    const read = readPersonForm(mode.form);
    if (!read.ok) {
      setMode({ ...mode, errors: read.errors });
      return;
    }
    const input = read.person;
    // Every field is written; `undefined` clears an optional one. Saving a placeholder's details makes it real.
    const patch: Partial<Omit<Person, 'id'>> = {
      name: input.name,
      sex: input.sex,
      living: input.living,
      birthYear: input.birthYear,
      deathYear: input.deathYear,
      birthplace: input.birthplace,
    };
    if (person.placeholder === true) patch.placeholder = false;
    finish(updatePerson(family, person.id, patch), copy.people.saved(input.name));
  }

  function saveCondition(condition: NewCondition, existing: Condition | null) {
    const saved: Condition = { ...condition, id: existing?.id ?? crypto.randomUUID() };
    if (existing?.sourceId !== undefined) saved.sourceId = existing.sourceId;
    const conditions =
      existing === null ? [...person.conditions, saved] : person.conditions.map((c) => (c.id === existing.id ? saved : c));
    finish(updatePerson(family, person.id, { conditions }), copy.people.saved(person.name));
  }

  function confirmed() {
    if (confirm === null) return;
    if (confirm.kind === 'person') {
      setConfirm(null);
      onChange(removePerson(family, person.id), copy.people.deleted(person.name));
      return;
    }
    const conditions = person.conditions.filter((c) => c.id !== confirm.condition.id);
    setConfirm(null);
    finish(updatePerson(family, person.id, { conditions }), copy.people.saved(person.name));
  }

  const links = linkedNames(family, person.id);
  const cardClass =
    'rounded-lg border bg-card p-4 ' +
    (person.placeholder === true ? 'border-dashed border-rule ' : 'border-rule ') +
    (person.living ? '' : 'border-l-4 border-l-ghost fade-in-photo');

  return (
    <li className={cardClass}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="font-display text-xl">{person.name}</h3>
        <p className="font-display text-ink-soft">{label}</p>
      </div>
      <p className="mt-1 text-sm text-ink-soft">{yearsText(person)}</p>
      {person.birthplace !== undefined && <p className="text-sm text-ink-soft">{person.birthplace}</p>}
      {person.placeholder === true && <p className="mt-2 text-sm italic text-ink-soft">{copy.people.placeholderNote}</p>}

      {problem !== null && (
        <p role="alert" className={`mt-3 ${alertClass}`}>
          {problem}
        </p>
      )}

      {mode.kind === 'edit-person' ? (
        <form onSubmit={saveDetails} noValidate className="mt-3 rounded-lg border border-ghost bg-page p-4" aria-labelledby={`${idPrefix}-edit`}>
          <h4 id={`${idPrefix}-edit`} className="mb-3 font-display text-lg">
            {copy.people.editHeading(person.name)}
          </h4>
          <PersonFields
            idPrefix={`${idPrefix}-edit`}
            state={mode.form}
            errors={mode.errors}
            onChange={(form) => setMode({ ...mode, form })}
          />
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="submit" className={primaryButton}>
              {copy.common.save}
            </button>
            <button type="button" className={secondaryButton} onClick={() => setMode({ kind: 'view' })}>
              {copy.common.cancel}
            </button>
          </div>
        </form>
      ) : (
        <div className="mt-3 flex flex-wrap gap-3">
          <button
            type="button"
            className={secondaryButton}
            aria-label={copy.people.editLabel(person.name)}
            onClick={() => {
              setProblem(null);
              setMode({ kind: 'edit-person', form: personFormFrom(person), errors: {} });
            }}
          >
            {copy.people.edit}
          </button>
          <button
            type="button"
            className={dangerButton}
            aria-label={copy.people.deleteLabel(person.name)}
            onClick={() => setConfirm({ kind: 'person' })}
          >
            {copy.people.delete}
          </button>
        </div>
      )}

      <section className="mt-4 border-t border-rule pt-3" aria-label={`${copy.conditions.heading}: ${person.name}`}>
        <h4 className="font-display text-base">{copy.conditions.heading}</h4>
        {person.living && <p className={`mt-2 text-sm ${noticeClass}`}>{copy.livingReminder}</p>}
        {person.conditions.length === 0 ? (
          <p className="mt-1 text-sm text-ink-soft">{copy.conditions.none}</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {person.conditions.map((condition) => (
              <li key={condition.id}>
                {mode.kind === 'edit-condition' && mode.id === condition.id ? (
                  <ConditionForm
                    idPrefix={`${idPrefix}-condition-${condition.id.replace(/[^\w-]/g, '_')}`}
                    heading={copy.conditions.editHeading}
                    initial={condition}
                    onSave={(saved) => saveCondition(saved, condition)}
                    onCancel={() => setMode({ kind: 'view' })}
                  />
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p>
                      <span className="font-semibold">{condition.originalText}</span>
                      {condition.modernTerm !== undefined && <span> — {copy.conditions.modern(condition.modernTerm)}</span>}
                      {condition.sourceId !== undefined && (
                        <span className="ml-2 text-sm text-ink-soft">({copy.conditions.fromCertificate})</span>
                      )}
                    </p>
                    <span className="flex gap-2">
                      <button
                        type="button"
                        className={smallButton}
                        aria-label={copy.conditions.editLabel(condition.originalText)}
                        onClick={() => {
                          setProblem(null);
                          setMode({ kind: 'edit-condition', id: condition.id });
                        }}
                      >
                        {copy.conditions.edit}
                      </button>
                      <button
                        type="button"
                        className={smallButton}
                        aria-label={copy.conditions.removeLabel(condition.originalText)}
                        onClick={() => setConfirm({ kind: 'condition', condition })}
                      >
                        {copy.conditions.remove}
                      </button>
                    </span>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {mode.kind === 'add-condition' ? (
          <ConditionForm
            idPrefix={`${idPrefix}-new-condition`}
            heading={copy.conditions.addHeading(person.name)}
            initial={null}
            onSave={(saved) => saveCondition(saved, null)}
            onCancel={() => setMode({ kind: 'view' })}
          />
        ) : (
          <button
            type="button"
            className={`mt-3 ${secondaryButton}`}
            aria-label={copy.conditions.addLabel(person.name)}
            onClick={() => {
              setProblem(null);
              setMode({ kind: 'add-condition' });
            }}
          >
            {copy.conditions.add}
          </button>
        )}
      </section>

      <ConfirmDialog
        open={confirm !== null}
        title={
          confirm?.kind === 'condition' ? copy.conditions.removeTitle(confirm.condition.originalText) : copy.people.deleteTitle(person.name)
        }
        confirmLabel={confirm?.kind === 'condition' ? copy.conditions.remove : copy.people.deleteConfirm}
        cancelLabel={copy.people.deleteCancel}
        danger
        onConfirm={confirmed}
        onCancel={() => setConfirm(null)}
      >
        {confirm?.kind === 'condition' ? (
          <p>{copy.conditions.removeText}</p>
        ) : (
          <>
            <p>{copy.people.deleteText(person.name)}</p>
            {links.length > 0 && <p className="font-semibold">{copy.people.deleteLinks(links)}</p>}
            {isMe && <p>{copy.people.deleteYou}</p>}
          </>
        )}
      </ConfirmDialog>
    </li>
  );
}
