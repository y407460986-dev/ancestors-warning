import { describe, expect, it } from 'vitest';
import { bannedPhrasesIn, cond, expectFinding, findingFor, relativeIds, standardFamily } from './test-fixtures';

const chd = (ageAtDiagnosis: number) => cond('coronary-heart-disease', { ageAtDiagnosis });

describe('R4 early heart disease', () => {
  it('fires for a male FDR diagnosed at 54 (boundary: under 55)', () => {
    const finding = expectFinding(standardFamily({ dad: { conditions: [chd(54)] } }), 'R4');
    expect(finding.kind).toBe('ask-doctor');
    expect(finding.question.startsWith('Ask your doctor')).toBe(true);
    expect(finding.question).toMatch(/cholesterol/);
    expect(finding.question).toMatch(/familial hypercholesterolemia/);
    expect(relativeIds(finding)).toEqual(['dad']);
  });

  it('does not fire for a male FDR diagnosed at 55', () => {
    expect(findingFor(standardFamily({ dad: { conditions: [chd(55)] } }), 'R4')).toBeUndefined();
  });

  it('fires for a female FDR diagnosed at 64 (boundary: under 65)', () => {
    expect(findingFor(standardFamily({ mum: { conditions: [chd(64)] } }), 'R4')).toBeDefined();
  });

  it('does not fire for a female FDR diagnosed at 65', () => {
    expect(findingFor(standardFamily({ mum: { conditions: [chd(65)] } }), 'R4')).toBeUndefined();
  });

  it('uses the male threshold when sex is unknown (54 fires, 55 and 60 do not)', () => {
    const withAge = (age: number) => standardFamily({ sister: { sex: 'unknown', conditions: [chd(age)] } });
    expect(findingFor(withAge(54), 'R4')).toBeDefined();
    expect(findingFor(withAge(55), 'R4')).toBeUndefined();
    expect(findingFor(withAge(60), 'R4')).toBeUndefined();
  });

  it('uses the age at death when the age at diagnosis is missing', () => {
    const family = standardFamily({ brother: { conditions: [cond('coronary-heart-disease', { ageAtDeath: 50 })] } });
    expect(findingFor(family, 'R4')).toBeDefined();
  });

  it('does not fire when no age is recorded', () => {
    const family = standardFamily({ brother: { conditions: [cond('coronary-heart-disease')] } });
    expect(findingFor(family, 'R4')).toBeUndefined();
  });

  it('lists only the qualifying conditions', () => {
    const finding = expectFinding(
      standardFamily({
        dad: { conditions: [chd(70), chd(50)] },
        mum: { conditions: [chd(70)] },
      }),
      'R4',
    );
    expect(finding.relatives).toEqual([{ personId: 'dad', degree: 1, conditionId: 'dad-c2' }]);
  });

  it('ignores second-degree relatives, me and my spouse', () => {
    const family = standardFamily({
      pgf: { conditions: [chd(40)] },
      me: { conditions: [chd(40)] },
      spouse: { conditions: [chd(40)] },
    });
    expect(findingFor(family, 'R4')).toBeUndefined();
  });

  it('ignores other heart conditions', () => {
    const family = standardFamily({ dad: { conditions: [cond('heart-failure', { ageAtDiagnosis: 40 })] } });
    expect(findingFor(family, 'R4')).toBeUndefined();
  });

  it('uses no banned phrase', () => {
    expect(bannedPhrasesIn([expectFinding(standardFamily({ dad: { conditions: [chd(40)] } }), 'R4')])).toEqual([]);
  });
});
