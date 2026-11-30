import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { Family, Person, PersonId } from '../core/graph';
import { familyRecordCopy as copy } from '../content/family-record';
import type { ApplyChange } from './changes';
import { FieldError } from './FieldError';
import { personOptions } from './family-view';
import { connectPerson, relationChoices, wordsForSex } from './flow';
import type { RelationWord } from './flow';
import { focusFirstInvalid } from './focus-invalid';
import { Disclosure } from './motion';
import { alertClass, inputClass, labelClass, primaryButton, secondaryButton } from './ui-classes';
import { useSubmitOnce } from './use-submit-once';

interface ConnectFormProps {
  idPrefix: string;
  family: Family;
  person: Person;
  onApply: ApplyChange;
  onDone: () => void;
}

/**
 * Step 12 S5: "They are the [word] of [person]" for someone who is not connected yet. Only the words that can be saved
 * for that person's sex are offered (relationChoices, wordsForSex); nothing is preselected. Saved with connectPerson,
 * which keeps everything the person had.
 */
export function ConnectForm({ idPrefix, family, person, onApply, onDone }: ConnectFormProps) {
  const options = personOptions(family, family.meId).filter((option) => option.id !== person.id);
  const [anchorId, setAnchorId] = useState<PersonId>(() => (family.meId !== null && family.meId !== person.id ? family.meId : (options[0]?.id ?? '')));
  const [word, setWord] = useState<RelationWord | ''>('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [problem, setProblem] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const submitOnce = useSubmitOnce();
  const words = wordsForSex(relationChoices(family, anchorId), person.sex);
  const chosen = word !== '' && words.includes(word) ? word : '';
  const id = (name: string) => `${idPrefix}-${name}`;

  function submit(event: FormEvent) {
    event.preventDefault();
    submitOnce(() => {
      if (chosen === '') {
        setError(copy.review.chooseWord);
        requestAnimationFrame(() => focusFirstInvalid(formRef.current));
        return false;
      }
      const ids = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()] as const;
      const failed = onApply((latest) => connectPerson(latest, person.id, anchorId, chosen, ids), copy.people.saved(person.name));
      if (failed !== null) {
        setProblem(copy.errorFor(failed.code));
        return false;
      }
      onDone();
      return true;
    });
  }

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="mt-3 rounded-lg border border-ghost bg-page p-4" aria-labelledby={id('heading')}>
      <h4 id={id('heading')} className="text-lg font-semibold">
        {copy.people.connectHeading(person.name)}
      </h4>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={id('word')} className={labelClass}>
            {copy.review.relation}
          </label>
          <select
            id={id('word')}
            className={inputClass + (error !== undefined ? ' border-warning' : '')}
            value={chosen}
            aria-invalid={error !== undefined}
            aria-describedby={error !== undefined ? id('word-error') : undefined}
            onChange={(event) => {
              setWord(event.target.value as RelationWord | '');
              setError(undefined);
            }}
          >
            <option value="">{copy.review.chooseWord}</option>
            {words.map((value) => (
              <option key={value} value={value}>
                {copy.add.words[value].toLowerCase()}
              </option>
            ))}
          </select>
          <FieldError id={id('word-error')} text={error} />
        </div>
        <div>
          <label htmlFor={id('anchor')} className={labelClass}>
            {copy.review.of}
          </label>
          <select id={id('anchor')} className={inputClass} value={anchorId} onChange={(event) => setAnchorId(event.target.value)}>
            {options.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <Disclosure open={problem !== null}>
        {problem !== null && (
          <p role="alert" className={`mt-3 ${alertClass}`}>
            {problem}
          </p>
        )}
      </Disclosure>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="submit" className={primaryButton}>
          {copy.common.save}
        </button>
        <button type="button" className={secondaryButton} onClick={onDone}>
          {copy.common.cancel}
        </button>
      </div>
    </form>
  );
}
