// What one letter to a relative says (U3), built once for the screen and for "Copy the letter text". Pure; no React.
import type { Family, Person, PersonId } from '../core/graph';
import type { FamilyLetter } from '../core/insights';
import { kinshipOf } from '../core/record';
import type { Finding } from '../core/rules';
import { familyInsightsCopy as copy } from '../content/family-insights';
import { familyRecordCopy as recordCopy } from '../content/family-record';
import { familyTreeCopy as treeCopy } from '../content/family-tree';

export interface LetterRelative {
  key: string;
  /** "Name, kinship label from the recipient: original text". */
  text: string;
}

export interface LetterFinding {
  ruleId: string;
  question: string;
  relatives: LetterRelative[];
  citationTitle: string;
  /** "Organization, year". */
  citationLine: string;
  url: string;
}

export interface LetterParts {
  recipientId: PersonId;
  recipientName: string;
  /** The FICTIONAL EXAMPLE mark and the banner sentence, for the example family only. */
  fictional: { mark: string; sentence: string } | null;
  salutation: string;
  opening: string;
  questions: LetterFinding[];
  reassurance: string;
  notRiskHeading: string;
  notRisk: LetterFinding[];
  notAdvice: string;
  closing: string;
  signature: string;
}

function personOf(family: Family, id: PersonId): Person | undefined {
  return Object.hasOwn(family.people, id) ? family.people[id] : undefined;
}

function letterFinding(family: Family, recipientId: PersonId, finding: Finding): LetterFinding {
  return {
    ruleId: finding.ruleId,
    question: finding.question,
    relatives: finding.relatives.map((relative) => {
      const person = personOf(family, relative.personId);
      const condition = person?.conditions.find((c) => c.id === relative.conditionId);
      const label = person === undefined ? '' : recordCopy.kinshipLabel(kinshipOf(family, recipientId, person.id), person.sex);
      return {
        key: JSON.stringify([relative.personId, relative.conditionId]),
        text: treeCopy.record.relative(person?.name ?? '', label, condition?.originalText ?? ''),
      };
    }),
    citationTitle: finding.citation.title,
    citationLine: treeCopy.record.citationLine(finding.citation.organization, finding.citation.year),
    url: finding.citation.url,
  };
}

/** The parts of one letter. Kinship labels are from the recipient; the closing is signed with me's name. */
export function letterParts(family: Family, letter: FamilyLetter, fictional: boolean): LetterParts {
  const recipientName = personOf(family, letter.recipientId)?.name ?? '';
  const me = family.meId === null ? undefined : personOf(family, family.meId);
  return {
    recipientId: letter.recipientId,
    recipientName,
    fictional: fictional ? { mark: treeCopy.example.mark, sentence: treeCopy.fictionalBanner } : null,
    salutation: copy.letters.salutation(recipientName),
    opening: copy.letters.opening,
    questions: letter.questions.map((finding) => letterFinding(family, letter.recipientId, finding)),
    reassurance: recordCopy.reassurance,
    notRiskHeading: recordCopy.questions.notRiskHeading,
    notRisk: letter.reassurance.map((finding) => letterFinding(family, letter.recipientId, finding)),
    notAdvice: recordCopy.notAdvice,
    closing: copy.letters.closing,
    signature: me?.name ?? '',
  };
}

function findingLines(finding: LetterFinding, first: string): string[] {
  return [
    first,
    `${recordCopy.questions.becauseOf}:`,
    ...finding.relatives.map((relative) => `- ${relative.text}`),
    `${recordCopy.questions.citation}: ${finding.citationTitle}. ${finding.citationLine}. ${finding.url}`,
    '',
  ];
}

/** The letter as plain text, in the order the screen shows it. */
export function letterPlainText(parts: LetterParts): string {
  const lines: string[] = [];
  if (parts.fictional !== null) lines.push(parts.fictional.mark, parts.fictional.sentence, '');
  lines.push(parts.salutation, '', parts.opening, '');
  parts.questions.forEach((finding, i) => lines.push(...findingLines(finding, `${i + 1}. ${finding.question}`)));
  lines.push(parts.reassurance, '');
  if (parts.notRisk.length > 0) {
    lines.push(parts.notRiskHeading, '');
    for (const finding of parts.notRisk) lines.push(...findingLines(finding, finding.question));
  }
  lines.push(parts.notAdvice, '', parts.closing, parts.signature);
  return lines.join('\n');
}
