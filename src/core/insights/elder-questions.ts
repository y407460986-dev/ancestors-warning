// I1 elderQuestions: the gaps in the family record that matter most, as questions for older relatives.
import { parentsOf } from '../graph';
import type { Condition, Family, Person, PersonId } from '../graph';
import { lookupTerm } from '../glossary';
import { compareStrings, degreesFrom, meOf } from './shared';
import type { ElderQuestion, ElderQuestionKind } from './types';

/** The six kinds, in the contract's order (the second sort key). */
export const ELDER_QUESTION_KINDS: readonly ElderQuestionKind[] = Object.freeze([
  'missing-parents',
  'unknown-person',
  'cause-unknown',
  'age-unknown',
  'unclear-term',
  'unconfirmed',
] as const);

const KIND_INDEX: ReadonlyMap<ElderQuestionKind, number> = new Map(ELDER_QUESTION_KINDS.map((kind, i) => [kind, i]));

/** The glossary entry's `notes` when the original text is found (exact or fuzzy) and the notes are not empty. */
function glossaryNote(originalText: string): string | null {
  const found = lookupTerm(originalText);
  if (found.status === 'unknown' || found.entry === undefined) return null;
  const notes = found.entry.notes;
  return typeof notes === 'string' && notes.length > 0 ? notes : null;
}

function question(
  kind: ElderQuestionKind,
  personId: PersonId,
  degree: 1 | 2 | 3,
  conditionId: string | null = null,
  note: string | null = null,
): ElderQuestion {
  return { kind, personId, conditionId, degree, note };
}

/** Step 2 for one condition, in kind order: age-unknown, unclear-term, unconfirmed. */
function conditionQuestions(personId: PersonId, degree: 1 | 2 | 3, condition: Condition): ElderQuestion[] {
  const found: ElderQuestion[] = [];
  const mayRun = condition.heritability === 'may_run_in_families';
  if (mayRun && condition.ageAtDiagnosis === undefined && condition.ageAtDeath === undefined) {
    found.push(question('age-unknown', personId, degree, condition.id));
  }
  if (condition.heritability === 'unclear' || condition.heritability === undefined) {
    found.push(question('unclear-term', personId, degree, condition.id, glossaryNote(condition.originalText)));
  }
  if (mayRun && condition.certainty === 'possible') {
    found.push(question('unconfirmed', personId, degree, condition.id));
  }
  return found;
}

function compareQuestions(a: ElderQuestion, b: ElderQuestion): number {
  return (
    a.degree - b.degree ||
    (KIND_INDEX.get(a.kind) as number) - (KIND_INDEX.get(b.kind) as number) ||
    compareStrings(a.personId, b.personId) ||
    compareStrings(a.conditionId ?? '', b.conditionId ?? '')
  );
}

export function elderQuestions(family: Family): ElderQuestion[] {
  const me = meOf(family);
  if (me === null) return [];
  const meId = me.id;
  const questions: ElderQuestion[] = [];

  // 1. missing-parents: me, and each parent of me that is not a placeholder.
  const parentsOfMe = parentsOf(family, meId).filter(
    (id) => Object.hasOwn(family.people, id) && (family.people[id] as Person).placeholder !== true,
  );
  for (const id of [meId, ...parentsOfMe]) {
    if (parentsOf(family, id).length < 2) questions.push(question('missing-parents', id, id === meId ? 1 : 2));
  }

  // 2. Everyone else of degree 1, 2 or 3.
  for (const [id, degree] of degreesFrom(family, meId)) {
    if (id === meId || (degree !== 1 && degree !== 2 && degree !== 3)) continue;
    const person = family.people[id] as Person;
    if (person.placeholder === true) questions.push(question('unknown-person', id, degree));
    else if (person.living === false && person.conditions.length === 0) questions.push(question('cause-unknown', id, degree));
    for (const condition of person.conditions) questions.push(...conditionQuestions(id, degree, condition));
  }

  // Array.prototype.sort is stable, so questions equal in every key keep the order above.
  return questions.sort(compareQuestions);
}
