import { useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import type { Family, PersonId } from '../core/graph';
import { addRelative } from '../core/record';
import type { AddRelativeRequest } from '../core/record';
import { familyRecordCopy as copy } from '../content/family-record';
import type { ApplyChange } from './changes';
import { PersonFields } from './PersonFields';
import { personOptions } from './family-view';
import { defaultRelation, relationChoices, relationOf } from './flow';
import type { Life, RelationWord } from './flow';
import { FieldError } from './FieldError';
import { focusFirstInvalid } from './focus-invalid';
import { Chevron, Disclosure, scrollBehavior } from './motion';
import { emptyPersonForm, readPersonForm, withoutError } from './person-form';
import type { PersonFormErrors, PersonFormState } from './person-form';
import { wordShown } from './relation-word';
import { alertClass, cardClass, hintClass, inputClass, labelClass, primaryButton, secondaryButton } from './ui-classes';
import { useUnsaved } from './unsaved';
import { thisYear, useSubmitOnce } from './use-submit-once';

interface AddRelativeFormProps {
  family: Family;
  meId: PersonId;
  onApply: ApplyChange;
  /** S1: the other button of the row ("Read a certificate"). */
  beside?: ReactNode;
  /** S4: an elder question opened this form for the parents of this person. */
  request?: { anchorId: PersonId; nonce: number } | null;
}

const chip =
  'inline-flex min-h-11 cursor-pointer items-center rounded-md border-2 border-rule bg-card px-4 py-2 text-ink ' +
  'has-[:checked]:border-ink has-[:checked]:bg-ink has-[:checked]:text-page has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-focus';

/**
 * U4, Step 12 D1: one question, "Who are they?", with only the words that can be saved; the sex comes from the word.
 * "of" shows only when more than one person is recorded. The button stays and the form expands under it (Step 10, D);
 * every open is a new form (G2).
 */
export function AddRelativeForm({ family, meId, onApply, beside, request }: AddRelativeFormProps) {
  const [open, setOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [anchor, setAnchor] = useState<PersonId>(meId);
  const toggleButton = useRef<HTMLButtonElement>(null);
  const section = useRef<HTMLDivElement>(null);

  function show(anchorId: PersonId) {
    setAnchor(Object.hasOwn(family.people, anchorId) ? anchorId : meId);
    setFormKey((key) => key + 1);
    setOpen(true);
  }

  function close() {
    toggleButton.current?.focus({ preventScroll: true });
    setOpen(false);
  }

  // S4: "Write down the answer" for missing parents opens this form with that person as "of".
  const handled = useRef(0);
  useEffect(() => {
    if (request === null || request === undefined || request.nonce === handled.current) return;
    handled.current = request.nonce;
    show(request.anchorId);
    requestAnimationFrame(() => {
      section.current?.scrollIntoView({ block: 'start', behavior: scrollBehavior() });
      section.current?.querySelector<HTMLInputElement>('input[type="text"]')?.focus({ preventScroll: true });
    });
    // Runs once per request (a new request is a new nonce); `show` only uses setters and the current family.
  }, [request]);

  return (
    <div ref={section} className="scroll-mt-4">
      <div className="flex flex-wrap gap-3">
        <button
          ref={toggleButton}
          id="add-relative-toggle"
          type="button"
          className={primaryButton}
          onClick={() => (open ? close() : show(meId))}
          aria-expanded={open}
          aria-controls="add-relative-form"
        >
          {copy.add.heading}
          <Chevron />
        </button>
        {beside}
      </div>
      <Disclosure open={open} id="add-relative-form" onEscape={close}>
        {open && <RelativeForm key={formKey} family={family} meId={meId} initialAnchor={anchor} onApply={onApply} onDone={close} />}
      </Disclosure>
    </div>
  );
}

function RelativeForm({
  family,
  meId,
  initialAnchor,
  onApply,
  onDone,
}: {
  family: Family;
  meId: PersonId;
  initialAnchor: PersonId;
  onApply: ApplyChange;
  onDone: () => void;
}) {
  const [nowYear] = useState(thisYear);
  const [anchorId, setAnchorId] = useState<PersonId>(initialAnchor);
  const anchor = Object.hasOwn(family.people, anchorId) ? anchorId : meId;
  const choices = relationChoices(family, anchor);
  // Step 12b R4: the default is chosen when the form opens. Once the person typed or chose a word, a word that is no
  // longer offered (Redo added that parent) leaves nothing chosen; the form never switches to another word by itself.
  const [chosen, setChosen] = useState<RelationWord | null>(() => defaultRelation(family, anchor));
  const [touched, setTouched] = useState(false);
  const word = wordShown(chosen, choices, touched, () => defaultRelation(family, anchor));
  const [wordError, setWordError] = useState<string | undefined>(undefined);
  const [form, setForm] = useState<PersonFormState>(() => emptyPersonForm());
  const [errors, setErrors] = useState<PersonFormErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const submitOnce = useSubmitOnce();
  const options = personOptions(family, meId);
  const relation = word === null ? null : relationOf(word).relation;
  // D2: brothers, sisters, daughters and sons of someone living start as living.
  const fallback: Life | null = relation !== null && relation !== 'parent' && family.people[anchor]?.living === true ? 'living' : null;
  useUnsaved(form.name.trim() !== '' || form.birthYear !== '' || form.birthplace !== '');

  function changeAnchor(next: PersonId) {
    setAnchorId(next);
    // An untouched form takes the default of its new "of", as if it had opened for them (design.md, issue 30).
    if (!touched) setChosen(defaultRelation(family, next));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    submitOnce(() => {
      const read = readPersonForm(form, { nowYear, fallback });
      setWordError(word === null ? copy.review.chooseWord : undefined);
      if (!read.ok || word === null) {
        setErrors(read.ok ? {} : read.errors);
        requestAnimationFrame(() => focusFirstInvalid(formRef.current));
        return false;
      }
      setErrors({});
      const { relation, sex } = relationOf(word);
      const request: AddRelativeRequest = { anchorId: anchor, relation, id: crypto.randomUUID(), person: { ...read.person, sex } };
      if (relation === 'sibling') request.placeholderIds = [crypto.randomUUID(), crypto.randomUUID()];
      const error = onApply((latest) => addRelative(latest, request), copy.add.added(read.person.name));
      if (error !== null) {
        setProblem(copy.errorFor(error.code));
        return false;
      }
      setProblem(null);
      onDone();
      return true;
    });
  }

  return (
    <section aria-labelledby="add-relative-toggle" className={`mt-4 ${cardClass}`}>
      <form ref={formRef} onSubmit={submit} noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <fieldset
            className={options.length > 1 ? '' : 'sm:col-span-2'}
            aria-describedby={wordError !== undefined ? 'add-relation-error' : undefined}
          >
            <legend className={labelClass}>{copy.add.relation}</legend>
            <div className="mt-1 flex flex-wrap gap-2">
              {choices.map((value, index) => (
                <label key={value} className={chip}>
                  <input
                    type="radio"
                    name="add-relation"
                    value={value}
                    className="sr-only"
                    checked={word === value}
                    aria-invalid={index === 0 && wordError !== undefined ? true : undefined}
                    onChange={() => {
                      setChosen(value);
                      setTouched(true);
                      setWordError(undefined);
                    }}
                  />
                  {copy.add.words[value]}
                </label>
              ))}
            </div>
            <FieldError id="add-relation-error" text={wordError} />
          </fieldset>
          {options.length > 1 && (
            <div>
              <label htmlFor="add-anchor" className={labelClass}>
                {copy.add.of}
              </label>
              <select id="add-anchor" className={inputClass} value={anchor} onChange={(event) => changeAnchor(event.target.value)}>
                {options.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
        <Disclosure open={relation === 'sibling'}>
          <p className={hintClass}>{copy.add.siblingNote}</p>
        </Disclosure>
        <div className="mt-4">
          <PersonFields
            idPrefix="add"
            state={form}
            errors={errors}
            onChange={(next, changed) => {
              setForm(next);
              setTouched(true);
              setErrors((current) => withoutError(current, changed));
            }}
            life={{ nowYear, fallback }}
            show={{ sex: false }}
          />
        </div>
        <Disclosure open={problem !== null}>
          {problem !== null && (
            <p role="alert" className={`mt-4 ${alertClass}`}>
              {problem}
            </p>
          )}
        </Disclosure>
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="submit" className={primaryButton}>
            {copy.add.submit}
          </button>
          <button type="button" className={secondaryButton} onClick={onDone}>
            {copy.common.cancel}
          </button>
        </div>
      </form>
    </section>
  );
}
