import { describe, expect, it } from 'vitest';
import { bannedPhrasesIn, cond, expectFinding, findingFor, relativeIds, standardFamily } from './test-fixtures';

describe('R0 reassurance', () => {
  it('reassures about an infection (e.g. consumption) in a blood relative', () => {
    const finding = expectFinding(
      standardFamily({ mgm: { deathYear: 1931, conditions: [cond('infection', { heritability: 'not_a_family_risk' })] } }),
      'R0',
    );
    expect(finding.kind).toBe('reassurance');
    expect(finding.question).toMatch(/not usually a family risk/);
    expect(finding.explanation).toMatch(/not usually passed down in families/);
    expect(relativeIds(finding)).toEqual(['mgm']);
  });

  it('reassures about an injury', () => {
    expect(findingFor(standardFamily({ uncle: { conditions: [cond('injury')] } }), 'R0')).toBeDefined();
  });

  it('reassures about any condition marked not_a_family_risk, whatever its category', () => {
    const family = standardFamily({ dad: { conditions: [cond('other', { heritability: 'not_a_family_risk' })] } });
    expect(findingFor(family, 'R0')).toBeDefined();
  });

  it('counts blood relatives of every degree, including distant ones', () => {
    const finding = expectFinding(
      standardFamily({
        cousinKid: { conditions: [cond('infection')] },
        cousin: { conditions: [cond('injury')] },
        sister: { conditions: [cond('infection')] },
      }),
      'R0',
    );
    expect(finding.relatives).toEqual([
      { personId: 'cousin', degree: 3, conditionId: 'cousin-c1' },
      { personId: 'cousinKid', degree: 'distant', conditionId: 'cousinKid-c1' },
      { personId: 'sister', degree: 1, conditionId: 'sister-c1' },
    ]);
  });

  it('ignores me, my spouse and my in-laws', () => {
    const family = standardFamily({
      me: { conditions: [cond('infection')] },
      spouse: { conditions: [cond('injury')] },
      mil: { conditions: [cond('infection', { heritability: 'not_a_family_risk' })] },
    });
    expect(findingFor(family, 'R0')).toBeUndefined();
  });

  it('does not reassure about conditions that may run in families', () => {
    const family = standardFamily({
      mum: { conditions: [cond('heart-failure', { heritability: 'may_run_in_families' })] },
      dad: { conditions: [cond('stroke', { heritability: 'unclear' })] },
    });
    expect(findingFor(family, 'R0')).toBeUndefined();
  });

  it('uses no banned phrase', () => {
    const family = standardFamily({ mgf: { conditions: [cond('infection')] } });
    expect(bannedPhrasesIn([expectFinding(family, 'R0')])).toEqual([]);
  });
});
