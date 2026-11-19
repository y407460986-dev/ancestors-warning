// R3 — breast/ovarian cancer family pattern, scored with the Pedigree Assessment Tool (PAT; Hoskins et al. 2006),
// one of the familial risk assessment tools named by the USPSTF 2019 BRCA recommendation.
// Points per relative (degree 1–3) and condition: male breast cancer 8; breast cancer before 50 → 4, at 50 or
// later → 3; ovarian cancer 5. Each side of the family is scored separately; a score of 8 or more suggests
// referral. Verified 2026-11-19 (contract).
// Known limitation: Ashkenazi heritage and bilateral breast cancer are not recorded, so the score can be too low.
import { parentsOf, relationshipCoefficient } from '../graph';
import type { Condition, Person } from '../graph';
import { effectiveAgeBelow } from './age';
import type { RuleContext } from './context';
import { COPY } from './copy';
import { buildFinding } from './finding';
import type { Trigger } from './finding';
import type { Citation, Finding } from './types';

export const citation: Readonly<Citation> = Object.freeze({
  title:
    'BRCA-Related Cancer: Risk Assessment, Genetic Counseling, and Genetic Testing — Recommendation Statement (familial risk assessment with the Pedigree Assessment Tool, Hoskins et al., Cancer 2006, https://doi.org/10.1002/cncr.22202)',
  organization: 'U.S. Preventive Services Task Force',
  year: 2019,
  url: 'https://www.uspreventiveservicestaskforce.org/uspstf/recommendation/brca-related-cancer-risk-assessment-genetic-counseling-and-genetic-testing',
  section: 'Familial risk assessment tools',
});

export const PAT_MALE_BREAST_CANCER_POINTS = 8;
export const PAT_YOUNG_BREAST_CANCER_POINTS = 4;
export const PAT_BREAST_CANCER_POINTS = 3;
export const PAT_OVARIAN_CANCER_POINTS = 5;
/** Breast cancer diagnosed before this age scores the "young" points. */
export const PAT_YOUNG_AGE_LIMIT = 50;
/** A side scoring at least this many points suggests referral for genetic counseling. */
export const PAT_REFERRAL_SCORE = 8;

/** PAT points for one condition of one person (0 when it does not count). */
export function patPoints(person: Person, condition: Condition): number {
  if (condition.category === 'breast-cancer') {
    if (person.sex === 'male') return PAT_MALE_BREAST_CANCER_POINTS;
    return effectiveAgeBelow(condition, PAT_YOUNG_AGE_LIMIT) ? PAT_YOUNG_BREAST_CANCER_POINTS : PAT_BREAST_CANCER_POINTS;
  }
  if (condition.category === 'ovarian-cancer') return PAT_OVARIAN_CANCER_POINTS;
  return 0;
}

interface Contribution extends Trigger {
  points: number;
}

interface Side {
  contributions: Contribution[];
  score: number;
}

function side(contributions: Contribution[]): Side {
  return { contributions, score: contributions.reduce((sum, c) => sum + c.points, 0) };
}

export function evaluateR3(ctx: RuleContext): Finding | null {
  const scored: Contribution[] = ctx.bloodRelatives
    .filter((person) => {
      const degree = ctx.degreeOf(person.id);
      return degree === 1 || degree === 2 || degree === 3;
    })
    .flatMap((person) =>
      person.conditions.map((condition) => ({ person, condition, points: patPoints(person, condition) })),
    )
    .filter((contribution) => contribution.points > 0);

  // One side per recorded parent of me: that parent plus every relative related to them.
  const parents = parentsOf(ctx.family, ctx.meId);
  const sides: Side[] =
    parents.length === 0
      ? [side(scored)]
      : parents.map((parentId) =>
          side(scored.filter(({ person }) => relationshipCoefficient(ctx.family, parentId, person.id) > 0)),
        );

  // First side with the highest score (ties go to the parent recorded first).
  const best = sides.reduce((top, candidate) => (candidate.score > top.score ? candidate : top));
  if (best.score < PAT_REFERRAL_SCORE) return null;

  return buildFinding(ctx, {
    ruleId: 'R3',
    kind: 'ask-doctor',
    question: COPY.r3.question,
    explanation: COPY.r3.explanation(best.score),
    citation,
    triggers: best.contributions,
  });
}
