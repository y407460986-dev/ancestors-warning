// R5 — sudden cardiac death of a close blood relative (degree 1 or 2) before age 50.
// Source section: "Evaluation of relatives of sudden unexplained death victims (autopsy recommended in all sudden
// deaths under 50)". Uses the age at death only. Verified 2026-11-19 (contract).
import type { RuleContext } from './context';
import { COPY } from './copy';
import { buildFinding, triggersOf } from './finding';
import type { Citation, Finding } from './types';

export const citation: Readonly<Citation> = Object.freeze({
  title:
    '2022 ESC Guidelines for the management of patients with ventricular arrhythmias and the prevention of sudden cardiac death',
  organization: 'European Society of Cardiology',
  year: 2022,
  url: 'https://doi.org/10.1093/eurheartj/ehac262',
  section:
    'Evaluation of relatives of sudden unexplained death victims (autopsy recommended in all sudden deaths under 50)',
});

/** A sudden cardiac death before this age (age at death) triggers R5. */
export const R5_AGE_AT_DEATH_LIMIT = 50;

export function evaluateR5(ctx: RuleContext): Finding | null {
  const triggers = ctx.bloodRelatives
    .filter((person) => {
      const degree = ctx.degreeOf(person.id);
      return degree === 1 || degree === 2;
    })
    .flatMap((person) =>
      triggersOf(
        person,
        (condition) =>
          condition.category === 'sudden-cardiac-death' &&
          condition.ageAtDeath !== undefined &&
          condition.ageAtDeath < R5_AGE_AT_DEATH_LIMIT,
      ),
    );
  if (triggers.length === 0) return null;

  return buildFinding(ctx, {
    ruleId: 'R5',
    kind: 'ask-doctor',
    question: COPY.r5.question,
    explanation: COPY.r5.explanation,
    citation,
    triggers,
  });
}
