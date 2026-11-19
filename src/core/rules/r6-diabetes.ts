// R6 — diabetes in a first-degree relative.
// Source section: "Screening for prediabetes and type 2 diabetes: risk factors (Table 2.5)": a first-degree
// relative with diabetes is a risk factor. Verified 2026-11-19 (contract).
import type { RuleContext } from './context';
import { COPY } from './copy';
import { buildFinding, triggersOf } from './finding';
import type { Citation, Finding } from './types';

export const citation: Readonly<Citation> = Object.freeze({
  title: '2. Diagnosis and Classification of Diabetes: Standards of Care in Diabetes—2026',
  organization: 'American Diabetes Association',
  year: 2026,
  url: 'https://doi.org/10.2337/dc26-S002',
  section: 'Screening for prediabetes and type 2 diabetes: risk factors (Table 2.5)',
});

export function evaluateR6(ctx: RuleContext): Finding | null {
  const triggers = ctx.bloodRelatives
    .filter((person) => ctx.degreeOf(person.id) === 1)
    .flatMap((person) => triggersOf(person, (condition) => condition.category === 'diabetes'));
  if (triggers.length === 0) return null;

  return buildFinding(ctx, {
    ruleId: 'R6',
    kind: 'ask-doctor',
    question: COPY.r6.question,
    explanation: COPY.r6.explanation,
    citation,
    triggers,
  });
}
