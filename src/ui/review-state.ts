// State of the certificate review (U7) and its conversion to a CertificatePlan. Pure apart from the id maker.
import type { FieldKey } from '../core/certificate';
import type { Family, PersonId } from '../core/graph';
import type { GlossaryEntry } from '../core/glossary';
import type { CauseField, CertificatePlan, CertificateProposal, ConditionDraft, NewCondition, PersonChoice, Relation } from '../core/record';
import { withCategoryChoice } from './condition-form';
import type { CategoryChoice } from './condition-form';
import { personOptions } from './family-view';
import type { PersonOption } from './family-view';
import { emptyPersonForm, personFormFrom, readPersonForm } from './person-form';
import type { PersonFormErrors, PersonFormState } from './person-form';

export type LinkChoice = Relation | 'none';

export interface DeceasedState {
  kind: 'new' | 'existing';
  form: PersonFormState;
  errors: PersonFormErrors;
  relation: LinkChoice;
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
    form: proposed === null ? emptyPersonForm({ sex }) : personFormFrom(proposed),
    errors: {},
    existingId: firstId(family, matches),
  };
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
): PlanResult {
  let failed = false;
  const next: ReviewState = { ...state };

  let deceased: CertificatePlan['deceased'];
  let name: string;
  if (state.deceased.kind === 'new') {
    const read = readPersonForm({ ...state.deceased.form, living: false });
    if (!read.ok) {
      failed = true;
      next.deceased = { ...state.deceased, errors: read.errors };
      deceased = { kind: 'existing', id: '' };
      name = '';
    } else {
      next.deceased = { ...state.deceased, errors: {} };
      name = read.person.name;
      const choice: CertificatePlan['deceased'] = { kind: 'new', id: newId(), person: read.person };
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

  const parent = (role: 'father' | 'mother'): PersonChoice | null => {
    const current = state[role];
    if (current.kind === 'none') return null;
    if (current.kind === 'existing') return { kind: 'existing', id: current.existingId };
    const read = readPersonForm({ ...current.form, living: false });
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
