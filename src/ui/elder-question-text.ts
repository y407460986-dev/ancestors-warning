// What one "Ask your elders" card says (U2). Pure; no React.
import type { Family, Person } from '../core/graph';
import type { ElderQuestion } from '../core/insights';
import { familyInsightsCopy as copy } from '../content/family-insights';
import { kinshipLabelFor } from './family-view';

export interface ElderQuestionCard {
  key: string;
  name: string;
  label: string;
  text: string;
  why: string;
  /** The glossary note (unclear-term questions only). */
  note: string | null;
}

/**
 * The card of one question: the person's name and kinship label from me, the question text of its kind (with
 * `isMe` = the person is me, `original` = the condition's original text, `isCancer` = its category is other-cancer),
 * the why line, and the note.
 */
export function elderQuestionCard(family: Family, question: ElderQuestion, index: number): ElderQuestionCard {
  const person: Person | undefined = Object.hasOwn(family.people, question.personId)
    ? family.people[question.personId]
    : undefined;
  const name = person?.name ?? '';
  const condition =
    question.conditionId === null ? undefined : person?.conditions.find((c) => c.id === question.conditionId);
  const original = condition?.originalText ?? '';
  const { ask } = copy.elders;

  let text: string;
  switch (question.kind) {
    case 'missing-parents':
      text = ask.missingParents(name, question.personId === family.meId);
      break;
    case 'unknown-person':
      text = ask.unknownPerson();
      break;
    case 'cause-unknown':
      text = ask.causeUnknown(name);
      break;
    case 'age-unknown':
      text = ask.ageUnknown(name, original);
      break;
    case 'unclear-term':
      text = ask.unclearTerm(name, original, condition?.category === 'other-cancer');
      break;
    case 'unconfirmed':
      text = ask.unconfirmed(name, original);
      break;
  }

  return {
    key: `${index}:${JSON.stringify([question.kind, question.personId, question.conditionId])}`,
    name,
    label: kinshipLabelFor(family, family.meId, question.personId),
    text,
    why: copy.elders.why[question.kind],
    note: question.kind === 'unclear-term' ? question.note : null,
  };
}
