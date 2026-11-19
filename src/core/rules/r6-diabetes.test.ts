import { describe, expect, it } from 'vitest';
import { bannedPhrasesIn, cond, expectFinding, findingFor, relativeIds, standardFamily } from './test-fixtures';

describe('R6 diabetes', () => {
  it('fires for an FDR with diabetes, at any age or none', () => {
    const finding = expectFinding(
      standardFamily({
        mum: { conditions: [cond('diabetes', { ageAtDiagnosis: 70 })] },
        son: { conditions: [cond('diabetes')] },
      }),
      'R6',
    );
    expect(finding.kind).toBe('ask-doctor');
    expect(finding.question.startsWith('Ask your doctor')).toBe(true);
    expect(finding.question).toMatch(/screened for diabetes/);
    expect(relativeIds(finding)).toEqual(['mum', 'son']);
  });

  it('does not fire for second-degree relatives, me, my spouse or my in-laws', () => {
    const family = standardFamily({
      mgm: { conditions: [cond('diabetes')] },
      uncle: { conditions: [cond('diabetes')] },
      me: { conditions: [cond('diabetes')] },
      spouse: { conditions: [cond('diabetes')] },
      mil: { conditions: [cond('diabetes')] },
    });
    expect(findingFor(family, 'R6')).toBeUndefined();
  });

  it('ignores other conditions in an FDR', () => {
    expect(findingFor(standardFamily({ dad: { conditions: [cond('kidney-disease')] } }), 'R6')).toBeUndefined();
  });

  it('uses no banned phrase', () => {
    const family = standardFamily({ dad: { conditions: [cond('diabetes')] } });
    expect(bannedPhrasesIn([expectFinding(family, 'R6')])).toEqual([]);
  });
});
