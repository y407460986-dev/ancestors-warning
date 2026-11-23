// I2 familyLetters: for each living blood relative, the rules run again from their own place in the family.
import type { Family, Person } from '../graph';
import { evaluateRules } from '../rules';
import { comparePeople } from '../tree';
import { degreesFrom, meOf } from './shared';
import type { FamilyLetter } from './types';

const DEGREE_RANK: Readonly<Record<FamilyLetter['degree'], number>> = { 1: 0, 2: 1, 3: 2, distant: 3 };

export function familyLetters(family: Family): FamilyLetter[] {
  const me = meOf(family);
  if (me === null) return [];

  const letters: Array<{ letter: FamilyLetter; recipient: Person }> = [];
  for (const [id, degree] of degreesFrom(family, me.id)) {
    if (id === me.id || (degree !== 1 && degree !== 2 && degree !== 3 && degree !== 'distant')) continue;
    const recipient = family.people[id] as Person;
    if (recipient.living !== true || recipient.placeholder === true) continue;

    const findings = evaluateRules({ ...family, meId: id });
    const questions = findings.filter((finding) => finding.kind === 'ask-doctor');
    if (questions.length === 0) continue;
    const reassurance = findings.filter((finding) => finding.kind === 'reassurance');
    letters.push({ letter: { recipientId: id, degree, questions, reassurance }, recipient });
  }

  return letters
    .sort((a, b) => DEGREE_RANK[a.letter.degree] - DEGREE_RANK[b.letter.degree] || comparePeople(a.recipient, b.recipient))
    .map(({ letter }) => letter);
}
