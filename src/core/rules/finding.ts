// Assembles a Finding: sorted, de-duplicated triggering relatives, certainty with its reason, citation copy.
import type { Condition, Person } from '../graph';
import { compareStrings } from './context';
import type { RuleContext } from './context';
import { COPY } from './copy';
import type { Citation, Finding, FindingCertainty, FindingKind, RuleId, TriggeringRelative } from './types';

/** Records of people who died before this year lower a finding's certainty one level (medical-safety.md). */
export const OLD_RECORD_YEAR = 1950;

/** One condition of one person that made a rule fire. */
export interface Trigger {
  readonly person: Person;
  readonly condition: Condition;
}

const ONE_LEVEL_LOWER: Record<FindingCertainty, FindingCertainty> = { high: 'medium', medium: 'low', low: 'low' };

export function assessCertainty(triggers: readonly Trigger[]): {
  certainty: FindingCertainty;
  certaintyReason: string;
} {
  const certainties = triggers.map((trigger) => trigger.condition.certainty);
  const base: FindingCertainty = certainties.includes('possible')
    ? 'low'
    : certainties.includes('probable')
      ? 'medium'
      : 'high';
  const baseReason = COPY.certainty.base[base];

  const hasOldRecord = triggers.some(
    ({ person }) => person.deathYear !== undefined && person.deathYear < OLD_RECORD_YEAR,
  );
  if (!hasOldRecord) return { certainty: base, certaintyReason: baseReason };

  const lowered = ONE_LEVEL_LOWER[base];
  const oldReason =
    lowered === base ? COPY.certainty.oldRecordAlreadyLow : COPY.certainty.oldRecordLowered(base, lowered);
  return { certainty: lowered, certaintyReason: `${baseReason} ${oldReason}` };
}

export interface FindingSpec {
  ruleId: RuleId;
  kind: FindingKind;
  question: string;
  explanation: string;
  citation: Readonly<Citation>;
  /** Must not be empty: every finding names at least one triggering relative. */
  triggers: readonly Trigger[];
}

export function buildFinding(ctx: RuleContext, spec: FindingSpec): Finding {
  const seen = new Set<string>();
  const relatives: TriggeringRelative[] = [];
  for (const { person, condition } of spec.triggers) {
    const key = JSON.stringify([person.id, condition.id]);
    if (seen.has(key)) continue;
    seen.add(key);
    relatives.push({ personId: person.id, degree: ctx.degreeOf(person.id), conditionId: condition.id });
  }
  relatives.sort(
    (a, b) => compareStrings(a.personId, b.personId) || compareStrings(a.conditionId, b.conditionId),
  );

  const { certainty, certaintyReason } = assessCertainty(spec.triggers);
  return {
    ruleId: spec.ruleId,
    kind: spec.kind,
    question: spec.question,
    explanation: spec.explanation,
    relatives,
    certainty,
    certaintyReason,
    citation: { ...spec.citation },
  };
}

/** Every condition of `person` that `matches`, as triggers. */
export function triggersOf(person: Person, matches: (condition: Condition) => boolean): Trigger[] {
  return person.conditions.filter(matches).map((condition) => ({ person, condition }));
}
