// The three parts of the certificate review (U7a, U7b, U7c), with Step 12 D3.
import type { Family } from '../core/graph';
import type { CertificateProposal } from '../core/record';
import { familyRecordCopy as copy } from '../content/family-record';
import { CategorySelect } from './CategorySelect';
import { DraftNotes } from './DraftNotes';
import { FieldError } from './FieldError';
import { PersonFields } from './PersonFields';
import type { RelationWord } from './flow';
import { Disclosure } from './motion';
import { withoutError } from './person-form';
import type { LifeRule } from './person-form';
import { causeEntry, optionsWithMatches, withAnchor, withWord, wordsFor } from './review-state';
import type { CauseRow, DeceasedState, ParentState, WordChoice } from './review-state';
import { inputClass, labelClass, noticeClass, secondaryButton } from './ui-classes';

function Choice({ name, value, checked, label, onSelect }: { name: string; value: string; checked: boolean; label: string; onSelect: () => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3">
      <input type="radio" name={name} value={value} checked={checked} className="h-5 w-5 accent-ghost" onChange={onSelect} />
      <span>{label}</span>
    </label>
  );
}

function PersonPicker({ id, family, matches, value, onChange }: { id: string; family: Family; matches: readonly string[]; value: string; onChange: (id: string) => void }) {
  const options = optionsWithMatches(family, matches);
  return (
    <div className="mt-2">
      <label htmlFor={id} className={labelClass}>
        {copy.review.choosePerson}
      </label>
      <select id={id} className={inputClass} value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.match ? copy.review.possibleMatch(option.label) : option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

interface DeceasedPartProps {
  family: Family;
  proposal: CertificateProposal;
  state: DeceasedState;
  onChange: (next: DeceasedState) => void;
  nowYear: number;
}

export function DeceasedPart({ family, proposal, state, onChange, nowYear }: DeceasedPartProps) {
  const people = optionsWithMatches(family, []);
  const anchor = Object.hasOwn(family.people, state.anchorId) ? state.anchorId : (family.meId ?? '');
  // D3: only the words that can be saved for the chosen *of*, for the sex that was read; nothing is preselected;
  // "Not sure yet" last.
  const words = wordsFor(family, anchor, state.form.sex);
  const chosen: WordChoice = state.word ?? null;
  const word = (chosen !== null && chosen !== 'none' && !words.includes(chosen) ? null : chosen) as WordChoice;
  const linked = word !== null && word !== 'none';

  return (
    <fieldset className="rounded-lg border border-rule p-4">
      <legend className="px-1 text-xl font-semibold">{copy.review.whoDied}</legend>
      <Choice name="review-deceased" value="new" checked={state.kind === 'new'} label={copy.review.newPerson} onSelect={() => onChange({ ...state, kind: 'new' })} />
      <Disclosure open={state.kind === 'new'}>
        <div className="mb-3 ml-2 border-l-2 border-ghost pl-4">
          <PersonFields
            idPrefix="review-deceased"
            state={state.form}
            errors={state.errors}
            onChange={(form, changed) => {
              // A word that no longer fits the sex is chosen again, so what is shown is what is saved.
              const fits =
                state.word === undefined || state.word === null || state.word === 'none' || wordsFor(family, anchor, form.sex).includes(state.word);
              onChange({ ...(fits ? state : withWord(state, null)), form, errors: withoutError(state.errors, changed) });
            }}
            life={{ nowYear, fixed: 'died' }}
          />
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="review-relation" className={labelClass}>
                {copy.review.relationQuestion}
              </label>
              <select
                id="review-relation"
                className={inputClass + (state.wordError !== undefined ? ' border-warning' : '')}
                value={word ?? ''}
                aria-invalid={state.wordError !== undefined}
                aria-describedby={state.wordError !== undefined ? 'review-relation-error' : undefined}
                onChange={(event) => {
                  const value = event.target.value;
                  onChange({ ...withWord(state, value === '' ? null : (value as RelationWord | 'none')), anchorId: anchor });
                }}
              >
                <option value="">{copy.review.chooseWord}</option>
                {words.map((value) => (
                  <option key={value} value={value}>
                    {`${copy.review.relation} ${copy.add.words[value].toLowerCase()}`}
                  </option>
                ))}
                <option value="none">{copy.review.notConnectedOption}</option>
              </select>
              <FieldError id="review-relation-error" text={state.wordError} />
            </div>
            {/* Step 12b Q1: *of* shows from the start whenever more than one person is recorded, as in "Add a
                relative", because the words depend on it (a grandmother is the mother of my mother). */}
            {people.length > 1 && (
              <div>
                <label htmlFor="review-anchor" className={labelClass}>
                  {copy.review.of}
                </label>
                <select
                  id="review-anchor"
                  className={inputClass}
                  value={anchor}
                  // A word that cannot be saved for the new person is chosen again (D3: nothing is guessed).
                  onChange={(event) => onChange(withAnchor(family, word === (state.word ?? null) ? state : withWord(state, word), event.target.value))}
                >
                  {people.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
          <Disclosure open={word === 'none'}>
            <p className={`mt-3 text-sm ${noticeClass}`}>{copy.notConnected}</p>
          </Disclosure>
          <Disclosure open={state.relation === 'sibling' && linked}>
            <p className="mt-2 text-sm text-ink-soft">{copy.add.siblingNote}</p>
          </Disclosure>
        </div>
      </Disclosure>
      <Choice name="review-deceased" value="existing" checked={state.kind === 'existing'} label={copy.review.existingPerson} onSelect={() => onChange({ ...state, kind: 'existing' })} />
      <Disclosure open={state.kind === 'existing'}>
        <div className="ml-2 border-l-2 border-ghost pl-4">
          <PersonPicker id="review-deceased-existing" family={family} matches={proposal.matches.deceased} value={state.existingId} onChange={(existingId) => onChange({ ...state, existingId })} />
        </div>
      </Disclosure>
    </fieldset>
  );
}

interface ParentPartProps {
  role: 'father' | 'mother';
  family: Family;
  matches: readonly string[];
  proposed: boolean;
  state: ParentState;
  onChange: (next: ParentState) => void;
  life: LifeRule;
}

export function ParentPart({ role, family, matches, proposed, state, onChange, life }: ParentPartProps) {
  const name = `review-${role}`;
  // D3: a father or mother that was not read is not shown; a small button shows the fields.
  if (!proposed && state.kind === 'none') {
    return (
      <button type="button" className={secondaryButton} onClick={() => onChange({ ...state, kind: 'new' })}>
        {role === 'father' ? copy.review.addFather : copy.review.addMother}
      </button>
    );
  }
  return (
    <fieldset className="motion-appear rounded-lg border border-rule p-4">
      <legend className="px-1 text-lg font-semibold">{role === 'father' ? copy.review.father : copy.review.mother}</legend>
      {!proposed && <p className="text-sm text-ink-soft">{copy.review.notOnCertificate}</p>}
      <Choice name={name} value="new" checked={state.kind === 'new'} label={copy.review.newPerson} onSelect={() => onChange({ ...state, kind: 'new' })} />
      <Disclosure open={state.kind === 'new'}>
        <div className="mb-3 ml-2 border-l-2 border-ghost pl-4">
          <PersonFields
            idPrefix={name}
            state={state.form}
            errors={state.errors}
            onChange={(form, changed) => onChange({ ...state, form, errors: withoutError(state.errors, changed) })}
            life={life}
            show={{ sex: false }}
          />
        </div>
      </Disclosure>
      <Choice name={name} value="existing" checked={state.kind === 'existing'} label={copy.review.existingPerson} onSelect={() => onChange({ ...state, kind: 'existing' })} />
      <Disclosure open={state.kind === 'existing'}>
        <div className="mb-3 ml-2 border-l-2 border-ghost pl-4">
          <PersonPicker id={`${name}-existing`} family={family} matches={matches} value={state.existingId} onChange={(existingId) => onChange({ ...state, existingId })} />
        </div>
      </Disclosure>
      <Choice name={name} value="none" checked={state.kind === 'none'} label={copy.review.dontAdd} onSelect={() => onChange({ ...state, kind: 'none' })} />
    </fieldset>
  );
}

export function CausesPart({ proposal, rows, onChange }: { proposal: CertificateProposal; rows: readonly CauseRow[]; onChange: (rows: CauseRow[]) => void }) {
  const update = (index: number, patch: Partial<CauseRow>) => onChange(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  return (
    <fieldset className="rounded-lg border border-rule p-4">
      <legend className="px-1 text-xl font-semibold">{copy.review.causesHeading}</legend>
      <p className="font-semibold">
        {proposal.ageAtDeath === undefined ? copy.review.ageAtDeathUnknown : copy.review.ageAtDeath(proposal.ageAtDeath)}
      </p>
      {rows.length === 0 ? (
        <p className="mt-2 text-ink-soft">{copy.review.noCauses}</p>
      ) : (
        <ul className="mt-3 space-y-4">
          {rows.map((row, index) => {
            const entry = causeEntry(row);
            return (
              <li key={`${row.field}-${index}`} className="rounded-md border border-rule bg-page p-3">
                <p className="text-sm text-ink-soft">{copy.review.fromField[row.field]}</p>
                <label className="flex min-h-11 cursor-pointer items-center gap-3">
                  <input type="checkbox" className="h-5 w-5 accent-ghost" checked={row.include} onChange={(event) => update(index, { include: event.target.checked })} />
                  <span className="font-semibold">
                    {copy.review.include(row.draft.originalText)}
                    {row.draft.entry !== undefined && row.draft.status === 'exact' ? ` (${row.draft.entry.term})` : ''}
                  </span>
                </label>
                <DraftNotes
                  drafts={[row.draft]}
                  chosenTerm={entry?.term ?? null}
                  onChoose={(chosen) => update(index, { acceptedTerm: chosen.term, category: chosen.category })}
                />
                <div className="mt-3">
                  <CategorySelect id={`review-cause-${index}-category`} value={row.category} onChange={(category) => update(index, { category })} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </fieldset>
  );
}
