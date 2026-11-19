import type { Family } from '../graph';
import { compareStrings, createRuleContext } from './context';
import type { RuleContext } from './context';
import { citation as r0Citation, evaluateR0 } from './r0-reassurance';
import { citation as r1Citation, evaluateR1 } from './r1-colorectal';
import { citation as r2Citation, evaluateR2 } from './r2-lynch';
import { citation as r3Citation, evaluateR3 } from './r3-breast-ovarian';
import { citation as r4Citation, evaluateR4 } from './r4-early-heart-disease';
import { citation as r5Citation, evaluateR5 } from './r5-sudden-death';
import { citation as r6Citation, evaluateR6 } from './r6-diabetes';
import type { Citation, Finding, RuleId } from './types';

/** Each rule's citation, exactly as in the contract (frozen). */
export const CITATIONS: Readonly<Record<RuleId, Citation>> = Object.freeze({
  R0: r0Citation,
  R1: r1Citation,
  R2: r2Citation,
  R3: r3Citation,
  R4: r4Citation,
  R5: r5Citation,
  R6: r6Citation,
});

const RULES: ReadonlyArray<(ctx: RuleContext) => Finding | null> = [
  evaluateR0,
  evaluateR1,
  evaluateR2,
  evaluateR3,
  evaluateR4,
  evaluateR5,
  evaluateR6,
];

/** All findings for the family, at most one per rule, sorted by rule id. `[]` when there is no "me". */
export function evaluateRules(family: Family): Finding[] {
  const ctx = createRuleContext(family);
  if (ctx === null) return [];
  const findings: Finding[] = [];
  for (const rule of RULES) {
    const finding = rule(ctx);
    if (finding !== null) findings.push(finding);
  }
  return findings.sort((a, b) => compareStrings(a.ruleId, b.ruleId));
}
