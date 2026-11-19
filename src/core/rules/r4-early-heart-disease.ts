// R4 — early (premature) coronary heart disease in a first-degree relative.
// Source section: "Risk-enhancing factors: family history of premature ASCVD (males < 55, females < 65)".
// Verified 2026-11-19 (contract).
// Known limitation: sex 'unknown' uses the male threshold (55).
import { effectiveAgeBelow } from './age';
import type { RuleContext } from './context';
import { COPY } from './copy';
import { buildFinding, triggersOf } from './finding';
import type { Citation, Finding } from './types';

export const citation: Readonly<Citation> = Object.freeze({
  title:
    '2018 AHA/ACC/AACVPR/AAPA/ABC/ACPM/ADA/AGS/APhA/ASPC/NLA/PCNA Guideline on the Management of Blood Cholesterol',
  organization: 'American Heart Association / American College of Cardiology',
  year: 2018,
  url: 'https://doi.org/10.1161/CIR.0000000000000625',
  section: 'Risk-enhancing factors: family history of premature ASCVD (males < 55, females < 65)',
});

/** Premature if diagnosed before 55 in a male relative (also used when sex is not recorded). */
export const R4_MALE_AGE_LIMIT = 55;
/** Premature if diagnosed before 65 in a female relative. */
export const R4_FEMALE_AGE_LIMIT = 65;

export function evaluateR4(ctx: RuleContext): Finding | null {
  const triggers = ctx.bloodRelatives
    .filter((person) => ctx.degreeOf(person.id) === 1)
    .flatMap((person) => {
      const limit = person.sex === 'female' ? R4_FEMALE_AGE_LIMIT : R4_MALE_AGE_LIMIT;
      return triggersOf(
        person,
        (condition) => condition.category === 'coronary-heart-disease' && effectiveAgeBelow(condition, limit),
      );
    });
  if (triggers.length === 0) return null;

  return buildFinding(ctx, {
    ruleId: 'R4',
    kind: 'ask-doctor',
    question: COPY.r4.question,
    explanation: COPY.r4.explanation,
    citation,
    triggers,
  });
}
