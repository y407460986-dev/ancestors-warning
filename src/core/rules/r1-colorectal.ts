// R1 — colorectal cancer screening for people with an affected first-degree relative (FDR).
// Source section: "Screening recommendations for persons with a family history of CRC or advanced adenoma":
// one FDR with CRC or advanced adenoma diagnosed < 60, or ≥ 2 FDRs at any age → colonoscopy every 5 years,
// beginning at 40 or 10 years before the youngest affected relative's diagnosis, whichever is earlier;
// one FDR diagnosed ≥ 60 → begin screening at 40. Thresholds verified against the source on 2026-11-19 (contract).
import { effectiveAgeBelow } from './age';
import { hasCategory } from './categories';
import type { RuleContext } from './context';
import { COPY } from './copy';
import type { YoungestAge } from './copy';
import { buildFinding, triggersOf } from './finding';
import type { Trigger } from './finding';
import type { Citation, ConditionCategory, Finding } from './types';

export const citation: Readonly<Citation> = Object.freeze({
  title:
    'Colorectal Cancer Screening: Recommendations for Physicians and Patients from the U.S. Multi-Society Task Force on Colorectal Cancer',
  organization: 'U.S. Multi-Society Task Force on Colorectal Cancer (Rex et al., Gastroenterology 153:307–323)',
  year: 2017,
  url: 'https://doi.org/10.1053/j.gastro.2017.05.013',
  section: 'Screening recommendations for persons with a family history of CRC or advanced adenoma',
});

export const R1_CATEGORIES: readonly ConditionCategory[] = ['colorectal-cancer', 'advanced-adenoma'];
/** An affected FDR diagnosed before this age → colonoscopy every 5 years from 40 (or 10 years before). */
export const R1_YOUNG_AGE_LIMIT = 60;
/** This many affected FDRs (at any age) → colonoscopy every 5 years from 40 (or 10 years before). */
export const R1_MULTIPLE_FDRS = 2;

function youngestAge(triggers: readonly Trigger[]): YoungestAge | undefined {
  let youngest: YoungestAge | undefined;
  for (const { condition } of triggers) {
    const candidate: YoungestAge | undefined =
      condition.ageAtDiagnosis !== undefined
        ? { age: condition.ageAtDiagnosis, atDeathOnly: false }
        : condition.ageAtDeath !== undefined
          ? { age: condition.ageAtDeath, atDeathOnly: true }
          : undefined;
    if (candidate === undefined) continue;
    const better =
      youngest === undefined ||
      candidate.age < youngest.age ||
      (candidate.age === youngest.age && youngest.atDeathOnly && !candidate.atDeathOnly);
    if (better) youngest = candidate;
  }
  return youngest;
}

export function evaluateR1(ctx: RuleContext): Finding | null {
  const affected = ctx.bloodRelatives
    .filter((person) => ctx.degreeOf(person.id) === 1)
    .map((person) => triggersOf(person, (condition) => hasCategory(condition, R1_CATEGORIES)))
    .filter((triggers) => triggers.length > 0);
  if (affected.length === 0) return null;

  const triggers = affected.flat();
  const earlyAndOften =
    affected.length >= R1_MULTIPLE_FDRS ||
    triggers.some(({ condition }) => effectiveAgeBelow(condition, R1_YOUNG_AGE_LIMIT));

  return buildFinding(ctx, {
    ruleId: 'R1',
    kind: 'ask-doctor',
    question: earlyAndOften ? COPY.r1.earlyQuestion(youngestAge(triggers)) : COPY.r1.at40Question,
    explanation: earlyAndOften ? COPY.r1.earlyExplanation : COPY.r1.at40Explanation,
    citation,
    triggers,
  });
}
