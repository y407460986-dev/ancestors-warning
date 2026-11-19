import { describe, expect, it } from 'vitest';
import { bannedPhrasesIn, cond, expectFinding, findingFor, relativeIds, standardFamily } from './test-fixtures';

const suddenDeath = (ageAtDeath?: number) =>
  cond('sudden-cardiac-death', ageAtDeath === undefined ? {} : { ageAtDeath });

describe('R5 young sudden death', () => {
  it('fires for an FDR who died suddenly at 49 (boundary: under 50)', () => {
    const finding = expectFinding(standardFamily({ brother: { conditions: [suddenDeath(49)] } }), 'R5');
    expect(finding.kind).toBe('ask-doctor');
    expect(finding.question.startsWith('Ask your doctor')).toBe(true);
    expect(finding.question).toMatch(/inherited heart conditions/);
    expect(relativeIds(finding)).toEqual(['brother']);
  });

  it('does not fire at 50', () => {
    expect(findingFor(standardFamily({ brother: { conditions: [suddenDeath(50)] } }), 'R5')).toBeUndefined();
  });

  it('fires for second-degree relatives', () => {
    const finding = expectFinding(standardFamily({ uncle: { conditions: [suddenDeath(34)] } }), 'R5');
    expect(finding.relatives).toEqual([{ personId: 'uncle', degree: 2, conditionId: 'uncle-c1' }]);
  });

  it('does not fire for third-degree or distant relatives', () => {
    const family = standardFamily({
      cousin: { conditions: [suddenDeath(30)] },
      cousinKid: { conditions: [suddenDeath(20)] },
    });
    expect(findingFor(family, 'R5')).toBeUndefined();
  });

  it('uses the age at death only (an age at diagnosis alone does not count)', () => {
    const family = standardFamily({
      dad: { conditions: [cond('sudden-cardiac-death', { ageAtDiagnosis: 30 })] },
      mum: { conditions: [suddenDeath()] },
    });
    expect(findingFor(family, 'R5')).toBeUndefined();
  });

  it('ignores me, my spouse and my in-laws', () => {
    const family = standardFamily({
      me: { conditions: [suddenDeath(30)] },
      spouse: { conditions: [suddenDeath(30)] },
      mil: { conditions: [suddenDeath(30)] },
    });
    expect(findingFor(family, 'R5')).toBeUndefined();
  });

  it('ignores other heart conditions', () => {
    const family = standardFamily({ dad: { conditions: [cond('heart-failure', { ageAtDeath: 30 })] } });
    expect(findingFor(family, 'R5')).toBeUndefined();
  });

  it('uses no banned phrase', () => {
    const family = standardFamily({ brother: { conditions: [suddenDeath(20)] } });
    expect(bannedPhrasesIn([expectFinding(family, 'R5')])).toEqual([]);
  });
});
