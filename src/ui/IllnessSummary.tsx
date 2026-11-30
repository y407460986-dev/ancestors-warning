import type { Condition } from '../core/graph';
import { familyRecordCopy as copy } from '../content/family-record';
import { familyTreeCopy as treeCopy } from '../content/family-tree';

/**
 * Step 12 C: what is said about one illness, the same on the person cards, in the tree's details and on the
 * register: today's words, the ages, how it is known, and whether it came from a certificate.
 */
export function illnessDetails(condition: Condition): string[] {
  const parts: string[] = [];
  if (condition.modernTerm !== undefined) parts.push(copy.conditions.modern(condition.modernTerm));
  if (condition.ageAtDiagnosis !== undefined) parts.push(treeCopy.details.ageStarted(condition.ageAtDiagnosis));
  if (condition.ageAtDeath !== undefined) parts.push(treeCopy.details.ageAtDeath(condition.ageAtDeath));
  const known = copy.conditions.certaintyOptions[condition.certainty];
  if (known !== undefined) parts.push(treeCopy.details.certainty(known));
  if (condition.sourceId !== undefined) parts.push(copy.conditions.fromCertificate);
  return parts;
}

/** The illness as two lines: its words as written, then the details. */
export function IllnessSummary({ condition }: { condition: Condition }) {
  return (
    <>
      <span className="block font-semibold">{condition.originalText}</span>
      <span className="block text-sm text-ink-soft">{illnessDetails(condition).join(' · ')}</span>
    </>
  );
}
