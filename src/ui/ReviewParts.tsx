// The three parts of the certificate review (U7a, U7b, U7c).
import type { Family } from '../core/graph';
import type { CertificateProposal } from '../core/record';
import { familyRecordCopy as copy } from '../content/family-record';
import { CategorySelect } from './CategorySelect';
import { DraftNotes } from './DraftNotes';
import { PersonFields } from './PersonFields';
import { causeEntry, optionsWithMatches } from './review-state';
import type { CauseRow, DeceasedState, LinkChoice, ParentState } from './review-state';
import { inputClass, labelClass, noticeClass } from './ui-classes';

const LINK_CHOICES: readonly LinkChoice[] = ['none', 'parent', 'child', 'sibling'];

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

export function DeceasedPart({ family, proposal, state, onChange }: { family: Family; proposal: CertificateProposal; state: DeceasedState; onChange: (next: DeceasedState) => void }) {
  const people = optionsWithMatches(family, []);
  return (
    <fieldset className="rounded-lg border border-rule p-4">
      <legend className="px-1 font-display text-xl">{copy.review.whoDied}</legend>
      <Choice name="review-deceased" value="new" checked={state.kind === 'new'} label={copy.review.newPerson} onSelect={() => onChange({ ...state, kind: 'new' })} />
      {state.kind === 'new' && (
        <div className="mb-3 ml-2 border-l-2 border-ghost pl-4">
          <PersonFields idPrefix="review-deceased" state={state.form} errors={state.errors} onChange={(form) => onChange({ ...state, form })} show={{ living: false }} />
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="review-relation" className={labelClass}>
                {copy.review.relationQuestion}
              </label>
              <select
                id="review-relation"
                className={inputClass}
                value={state.relation}
                onChange={(event) => onChange({ ...state, relation: event.target.value as LinkChoice })}
              >
                {LINK_CHOICES.map((choice) => (
                  <option key={choice} value={choice}>
                    {choice === 'none' ? copy.review.notConnectedOption : `${copy.review.relation} ${copy.add.relations[choice].toLowerCase()}`}
                  </option>
                ))}
              </select>
            </div>
            {state.relation !== 'none' && (
              <div>
                <label htmlFor="review-anchor" className={labelClass}>
                  {copy.review.of}
                </label>
                <select id="review-anchor" className={inputClass} value={state.anchorId} onChange={(event) => onChange({ ...state, anchorId: event.target.value })}>
                  {people.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
          {state.relation === 'none' && <p className={`mt-3 text-sm ${noticeClass}`}>{copy.notConnected}</p>}
          {state.relation === 'sibling' && <p className="mt-2 text-sm text-ink-soft">{copy.add.siblingNote}</p>}
        </div>
      )}
      <Choice name="review-deceased" value="existing" checked={state.kind === 'existing'} label={copy.review.existingPerson} onSelect={() => onChange({ ...state, kind: 'existing' })} />
      {state.kind === 'existing' && (
        <div className="ml-2 border-l-2 border-ghost pl-4">
          <PersonPicker id="review-deceased-existing" family={family} matches={proposal.matches.deceased} value={state.existingId} onChange={(existingId) => onChange({ ...state, existingId })} />
        </div>
      )}
    </fieldset>
  );
}

export function ParentPart({ role, family, matches, proposed, state, onChange }: { role: 'father' | 'mother'; family: Family; matches: readonly string[]; proposed: boolean; state: ParentState; onChange: (next: ParentState) => void }) {
  const name = `review-${role}`;
  return (
    <fieldset className="rounded-lg border border-rule p-4">
      <legend className="px-1 font-display text-lg">{role === 'father' ? copy.review.father : copy.review.mother}</legend>
      {!proposed && <p className="text-sm text-ink-soft">{copy.review.notOnCertificate}</p>}
      <Choice name={name} value="new" checked={state.kind === 'new'} label={copy.review.newPerson} onSelect={() => onChange({ ...state, kind: 'new' })} />
      {state.kind === 'new' && (
        <div className="mb-3 ml-2 border-l-2 border-ghost pl-4">
          <PersonFields idPrefix={name} state={state.form} errors={state.errors} onChange={(form) => onChange({ ...state, form })} show={{ sex: false, living: false }} />
        </div>
      )}
      <Choice name={name} value="existing" checked={state.kind === 'existing'} label={copy.review.existingPerson} onSelect={() => onChange({ ...state, kind: 'existing' })} />
      {state.kind === 'existing' && (
        <div className="mb-3 ml-2 border-l-2 border-ghost pl-4">
          <PersonPicker id={`${name}-existing`} family={family} matches={matches} value={state.existingId} onChange={(existingId) => onChange({ ...state, existingId })} />
        </div>
      )}
      <Choice name={name} value="none" checked={state.kind === 'none'} label={copy.review.dontAdd} onSelect={() => onChange({ ...state, kind: 'none' })} />
    </fieldset>
  );
}

export function CausesPart({ proposal, rows, onChange }: { proposal: CertificateProposal; rows: readonly CauseRow[]; onChange: (rows: CauseRow[]) => void }) {
  const update = (index: number, patch: Partial<CauseRow>) => onChange(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  return (
    <fieldset className="rounded-lg border border-rule p-4">
      <legend className="px-1 font-display text-xl">{copy.review.causesHeading}</legend>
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
