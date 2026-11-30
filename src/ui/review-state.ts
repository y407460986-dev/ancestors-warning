// State of the certificate review (U7) and its conversion to a CertificatePlan. Pure apart from the id maker.
// Step 12 D3: the person's word is required and nothing is preselected ("Not sure yet" keeps them unconnected); a
// father or mother that was not read is hidden until the person asks for it. D2: the parents' living or died is
// decided by the years when it can be (a parent was born before the deceased), otherwise it is asked.
import type { FieldKey } from '../core/certificate';
import type { Family, PersonId } from '../core/graph';
import type { GlossaryEntry } from '../core/glossary';
import type { CauseField, CertificatePlan, CertificateProposal, ConditionDraft, NewCondition, PersonChoice, Relation } from '../core/record';
import { familyRecordCopy as copy } from '../content/family-record';
import { withCategoryChoice } from './condition-form';
import type { CategoryChoice } from './condition-form';
import { personOptions } from './family-view';
import type { PersonOption } from './family-view';
import { lifeFromYears, relationChoices, relationOf, wordsForSex } from './flow';
import type { Life, RelationWord } from './flow';
import { emptyPersonForm, personFormFrom, readPersonForm } from './person-form';
import type { PersonFormErrors, PersonFormState } from './person-form';

export type LinkChoice = Relation | 'none';

/** The word chosen for the deceased: a relation word, "Not sure yet" ('none'), or nothing yet (null). */
export type WordChoice = RelationWord | 'none' | null;

export interface DeceasedState {
  kind: 'new' | 'existing';
  form: PersonFormState;
  errors: PersonFormErrors;
  /** The link the plan uses; kept in step with `word`. */
  relation: LinkChoice;
  /** D3: the word the person chose (undefined in a state made before Step 12: then `relation` alone counts). */
  word?: WordChoice;
  /** D3: "Choose how they are related", when no word was chosen. */
  wordError?: string;
  anchorId: PersonId;
  existingId: PersonId;
}

export interface ParentState {
  kind: 'new' | 'existing' | 'none';
  form: PersonFormState;
  errors: PersonFormErrors;
  existingId: PersonId;
}

export interface CauseRow {
  field: CauseField;
  draft: ConditionDraft;
  condition: NewCondition;
  include: boolean;
  category: CategoryChoice;
  /** The fuzzy term the user accepted ("Yes, use this"). */
  acceptedTerm: string | null;
}

export interface ReviewState {
  deceased: DeceasedState;
  father: ParentState;
  mother: ParentState;
  causes: CauseRow[];
}

/** Everyone as picker options, with the matches first (each marked as a possible match). */
export function optionsWithMatches(family: Family, matches: readonly PersonId[]): Array<PersonOption & { match: boolean }> {
  const all = personOptions(family, family.meId);
  const first = matches
    .map((id) => all.find((option) => option.id === id))
    .filter((option): option is PersonOption => option !== undefined)
    .map((option) => ({ ...option, match: true }));
  return [...first, ...all.filter((option) => !matches.includes(option.id)).map((option) => ({ ...option, match: false }))];
}

function firstId(family: Family, matches: readonly PersonId[]): PersonId {
  return matches[0] ?? family.meId ?? Object.keys(family.people)[0] ?? '';
}

function parentState(family: Family, proposed: CertificateProposal['father'], matches: readonly PersonId[], sex: 'male' | 'female'): ParentState {
  // U7b: the first match if there is one, otherwise new when proposed, otherwise "Don't add".
  const kind = matches.length > 0 ? 'existing' : proposed !== null ? 'new' : 'none';
  return {
    kind,
    // D2: not assumed; the years decide it (parentLife) or the person chooses.
    form: proposed === null ? emptyPersonForm({ sex }) : { ...personFormFrom(proposed), life: null },
    errors: {},
    existingId: firstId(family, matches),
  };
}

/**
 * D2 for a parent on the certificate: a parent was born before the deceased, so when the deceased was born (or died)
 * more than 110 years ago, the parent has died. Otherwise null: the person is asked.
 */
export function parentLife(deceased: PersonFormState, nowYear: number): Life | null {
  return lifeFromYears(deceased.birthYear.trim() !== '' ? deceased.birthYear : deceased.deathYear, '', nowYear);
}

/** The glossary entry a cause uses: an exact match, or a fuzzy one once accepted. */
export function causeEntry(row: CauseRow): GlossaryEntry | undefined {
  const entry = row.draft.entry;
  if (entry === undefined) return undefined;
  if (row.draft.status === 'exact') return entry;
  return row.draft.status === 'fuzzy' && row.acceptedTerm === entry.term ? entry : undefined;
}

export function initialReview(family: Family, proposal: CertificateProposal): ReviewState {
  const { matches } = proposal;
  return {
    deceased: {
      // Not fixed by the contract (design.md C18): the first match if there is one, otherwise a new person.
      kind: matches.deceased.length > 0 ? 'existing' : 'new',
      form: personFormFrom(proposal.deceased),
      errors: {},
      relation: 'none',
      word: null, // D3: nothing is preselected
      anchorId: family.meId ?? '',
      existingId: firstId(family, matches.deceased),
    },
    father: parentState(family, proposal.father, matches.father, 'male'),
    mother: parentState(family, proposal.mother, matches.mother, 'female'),
    causes: proposal.conditions.map(({ field, draft, condition }) => ({
      field,
      draft,
      condition,
      include: true,
      category: draft.status === 'exact' && draft.entry !== undefined ? draft.entry.category : '',
      acceptedTerm: null,
    })),
  };
}

/** The deceased with a word chosen: the link follows the word (`relation` is kept in step). */
export function withWord(state: DeceasedState, word: WordChoice): DeceasedState {
  return { ...state, word, wordError: undefined, relation: word === null || word === 'none' ? 'none' : relationOf(word).relation };
}

/** The words that can be saved for the certificate's new person as the relative of `anchorId` (D3, Q1). */
export function wordsFor(family: Family, anchorId: PersonId, sex: PersonFormState['sex']): RelationWord[] {
  return wordsForSex(relationChoices(family, anchorId), sex);
}

/**
 * Step 12b Q1: *of* changed. The chosen word stays while it is still offered for the new person ("Not sure yet"
 * always is); otherwise nothing is chosen. Nothing is guessed.
 */
export function withAnchor(family: Family, state: DeceasedState, anchorId: PersonId): DeceasedState {
  const word = state.word ?? null;
  const keep = word === null || word === 'none' || wordsFor(family, anchorId, state.form.sex).includes(word);
  return { ...(keep ? state : withWord(state, null)), anchorId };
}

export type PlanResult =
  | { ok: true; plan: CertificatePlan; name: string }
  | { ok: false; state: ReviewState };

/** Builds the plan, or returns the state with the form errors to show. `newId` makes each new id. */
export function planFromReview(
  family: Family,
  state: ReviewState,
  fields: Record<FieldKey, string>,
  fileName: string,
  newId: () => string,
  nowYear: number = new Date().getFullYear(),
): PlanResult {
  let failed = false;
  const next: ReviewState = { ...state };

  let deceased: CertificatePlan['deceased'];
  let name: string;
  if (state.deceased.kind === 'new') {
    // The person a death certificate is about has died (the choice is not asked).
    const read = readPersonForm(state.deceased.form, { nowYear, fixed: 'died' });
    const word = state.deceased.word;
    const wordMissing = word === null;
    if (!read.ok || wordMissing) {
      failed = true;
      next.deceased = {
        ...state.deceased,
        errors: read.ok ? {} : read.errors,
        wordError: wordMissing ? copy.review.chooseWord : undefined,
      };
      deceased = { kind: 'existing', id: '' };
      name = '';
    } else {
      next.deceased = { ...state.deceased, errors: {}, wordError: undefined };
      name = read.person.name;
      const person = { ...read.person };
      // D3 (design.md, contract issue 24): with the sex not read, the word says it.
      if (person.sex === 'unknown' && word !== undefined && word !== 'none') person.sex = relationOf(word).sex;
      const choice: CertificatePlan['deceased'] = { kind: 'new', id: newId(), person };
      if (state.deceased.relation !== 'none') {
        choice.link = { anchorId: state.deceased.anchorId, relation: state.deceased.relation };
        if (state.deceased.relation === 'sibling') choice.link.placeholderIds = [newId(), newId()];
      }
      deceased = choice;
    }
  } else {
    deceased = { kind: 'existing', id: state.deceased.existingId };
    name = family.people[state.deceased.existingId]?.name ?? '';
  }

  const fallback = parentLife(state.deceased.form, nowYear);
  const parent = (role: 'father' | 'mother'): PersonChoice | null => {
    const current = state[role];
    if (current.kind === 'none') return null;
    if (current.kind === 'existing') return { kind: 'existing', id: current.existingId };
    const read = readPersonForm(current.form, { nowYear, fallback });
    if (!read.ok) {
      failed = true;
      next[role] = { ...current, errors: read.errors };
      return null;
    }
    next[role] = { ...current, errors: {} };
    return { kind: 'new', id: newId(), person: read.person };
  };
  const father = parent('father');
  const mother = parent('mother');

  if (failed) return { ok: false, state: next };

  const conditions = state.causes
    .filter((row) => row.include)
    .map((row) => ({ ...withCategoryChoice(row.condition, causeEntry(row), row.category), id: newId() }));

  return { ok: true, name, plan: { sourceId: newId(), fileName, fields: { ...fields }, deceased, father, mother, conditions } };
}
