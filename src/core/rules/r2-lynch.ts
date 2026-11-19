// R2 — Lynch syndrome pattern, Amsterdam II "3-2-1".
// Source section: "Amsterdam criteria II": at least 3 relatives with a Lynch-associated cancer (colorectal,
// endometrium, small bowel, ureter, renal pelvis); one is a first-degree relative of the other two; at least two
// successive generations affected; at least one diagnosed before age 50. Verified 2026-11-19 (contract).
// Known limitations: familial adenomatous polyposis (FAP) is not excluded, and pathology confirmation is not checked.
import { relationshipDegree } from '../graph';
import type { Person } from '../graph';
import { effectiveAgeBelow } from './age';
import { hasCategory } from './categories';
import type { RuleContext } from './context';
import { COPY } from './copy';
import { buildFinding, triggersOf } from './finding';
import type { Trigger } from './finding';
import type { Citation, ConditionCategory, Finding } from './types';

export const citation: Readonly<Citation> = Object.freeze({
  title:
    'New clinical criteria for hereditary nonpolyposis colorectal cancer (HNPCC, Lynch syndrome) proposed by the International Collaborative Group on HNPCC',
  organization: 'International Collaborative Group on HNPCC (Vasen et al., Gastroenterology 116:1453–1456)',
  year: 1999,
  url: 'https://doi.org/10.1016/S0016-5085(99)70510-X',
  section: 'Amsterdam criteria II',
});

export const LYNCH_CATEGORIES: readonly ConditionCategory[] = [
  'colorectal-cancer',
  'endometrial-cancer',
  'small-bowel-cancer',
  'ureter-cancer',
  'renal-pelvis-cancer',
];
/** "3": at least this many affected people (me and blood relatives). */
export const R2_MIN_AFFECTED = 3;
/** "1": at least one Lynch-associated cancer diagnosed before this age. */
export const R2_YOUNG_AGE_LIMIT = 50;

interface Member {
  person: Person;
  triggers: Trigger[];
}

export function evaluateR2(ctx: RuleContext): Finding | null {
  const members: Member[] = [ctx.me, ...ctx.bloodRelatives]
    .map((person) => ({ person, triggers: triggersOf(person, (c) => hasCategory(c, LYNCH_CATEGORIES)) }))
    .filter((member) => member.triggers.length > 0);
  if (members.length < R2_MIN_AFFECTED) return null;

  const ids = members.map((member) => member.person.id);
  const memberIds = new Set(ids);

  // One member is a first-degree relative of at least two other members.
  const hasFirstDegreeHub = ids.some(
    (id) => ids.filter((other) => other !== id && relationshipDegree(ctx.family, id, other) === 1).length >= 2,
  );
  // "2": two successive generations — some member is a recorded parent of another member.
  const twoGenerations = ctx.family.parentLinks.some(
    (link) => memberIds.has(link.parentId) && memberIds.has(link.childId),
  );
  const triggers = members.flatMap((member) => member.triggers);
  const youngCase = triggers.some(({ condition }) => effectiveAgeBelow(condition, R2_YOUNG_AGE_LIMIT));
  if (!hasFirstDegreeHub || !twoGenerations || !youngCase) return null;

  return buildFinding(ctx, {
    ruleId: 'R2',
    kind: 'ask-doctor',
    question: COPY.r2.question,
    explanation: COPY.r2.explanation(memberIds.has(ctx.meId)),
    citation,
    triggers,
  });
}
