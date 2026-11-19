// R0 — reassurance: infections and injuries are not usually passed down in families.
// Source section: "Overview: TB is caused by bacteria and spreads through the air" (consumption = tuberculosis,
// the most common archaic infectious cause of death). Applies to any blood relative.
import type { RuleContext } from './context';
import { COPY } from './copy';
import { buildFinding, triggersOf } from './finding';
import type { Citation, Finding } from './types';

export const citation: Readonly<Citation> = Object.freeze({
  title: 'Tuberculosis — Fact sheet',
  organization: 'World Health Organization',
  year: 2026,
  url: 'https://www.who.int/news-room/fact-sheets/detail/tuberculosis',
  section: 'Overview: TB is caused by bacteria and spreads through the air',
});

export function evaluateR0(ctx: RuleContext): Finding | null {
  const triggers = ctx.bloodRelatives.flatMap((person) =>
    triggersOf(
      person,
      (condition) =>
        condition.heritability === 'not_a_family_risk' ||
        condition.category === 'infection' ||
        condition.category === 'injury',
    ),
  );
  if (triggers.length === 0) return null;

  return buildFinding(ctx, {
    ruleId: 'R0',
    kind: 'reassurance',
    question: COPY.r0.question,
    explanation: COPY.r0.explanation,
    citation,
    triggers,
  });
}
