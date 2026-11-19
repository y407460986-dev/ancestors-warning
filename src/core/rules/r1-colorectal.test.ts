import { describe, expect, it } from 'vitest';
import { bannedPhrasesIn, cond, expectFinding, findingFor, relativeIds, standardFamily } from './test-fixtures';

describe('R1 colorectal', () => {
  describe('(a) colonoscopy every 5 years from 40 or 10 years before the youngest', () => {
    it('fires for one FDR diagnosed at 59 (boundary: under 60)', () => {
      const finding = expectFinding(
        standardFamily({ mum: { conditions: [cond('colorectal-cancer', { ageAtDiagnosis: 59 })] } }),
        'R1',
      );
      expect(finding.kind).toBe('ask-doctor');
      expect(finding.question.startsWith('Ask your doctor')).toBe(true);
      expect(finding.question).toContain('5 years');
      expect(finding.question).toContain('40');
      expect(finding.question).toContain('59');
      expect(finding.question).toContain('age 40'); // min(40, 59 − 10) = 40
      expect(relativeIds(finding)).toEqual(['mum']);
    });

    it('fires for two FDRs at any age, and names the youngest age', () => {
      const finding = expectFinding(
        standardFamily({
          dad: { conditions: [cond('colorectal-cancer', { ageAtDiagnosis: 72 })] },
          brother: { conditions: [cond('advanced-adenoma', { ageAtDiagnosis: 65 })] },
        }),
        'R1',
      );
      expect(finding.question).toContain('5 years');
      expect(finding.question).toContain('diagnosed at age 65');
      expect(relativeIds(finding)).toEqual(['brother', 'dad']);
    });

    it('computes "10 years before" when that is earlier than 40', () => {
      const finding = expectFinding(
        standardFamily({ sister: { conditions: [cond('colorectal-cancer', { ageAtDiagnosis: 45 })] } }),
        'R1',
      );
      expect(finding.question).toContain('diagnosed at age 45');
      expect(finding.question).toContain('earlier start would be age 35');
    });

    it('uses the age at death when the age at diagnosis is missing, and says "by"', () => {
      const finding = expectFinding(
        standardFamily({ dad: { conditions: [cond('colorectal-cancer', { ageAtDeath: 58 })] } }),
        'R1',
      );
      expect(finding.question).toContain('5 years');
      expect(finding.question).toContain('diagnosed by age 58');
    });

    it('counts an advanced adenoma like colorectal cancer', () => {
      const finding = expectFinding(
        standardFamily({ son: { conditions: [cond('advanced-adenoma', { ageAtDiagnosis: 30 })] } }),
        'R1',
      );
      expect(finding.question).toContain('5 years');
      expect(relativeIds(finding)).toEqual(['son']);
    });

    it('leaves the youngest age out when no age is recorded', () => {
      const finding = expectFinding(
        standardFamily({
          mum: { conditions: [cond('colorectal-cancer')] },
          dad: { conditions: [cond('colorectal-cancer')] },
        }),
        'R1',
      );
      expect(finding.question).toContain('5 years');
      expect(finding.question).not.toContain('youngest was diagnosed');
    });
  });

  describe('(b) screening from 40', () => {
    it('fires for one FDR diagnosed at 60 (boundary: not under 60)', () => {
      const finding = expectFinding(
        standardFamily({ mum: { conditions: [cond('colorectal-cancer', { ageAtDiagnosis: 60 })] } }),
        'R1',
      );
      expect(finding.question.startsWith('Ask your doctor')).toBe(true);
      expect(finding.question).toContain('40');
      expect(finding.question).not.toContain('5 years');
    });

    it('fires for one FDR whose age is not recorded', () => {
      const finding = expectFinding(standardFamily({ dad: { conditions: [cond('colorectal-cancer')] } }), 'R1');
      expect(finding.question).toContain('40');
      expect(finding.question).not.toContain('5 years');
    });

    it('uses the recorded age at diagnosis (61) even when the age at death is younger', () => {
      const finding = expectFinding(
        standardFamily({ dad: { conditions: [cond('colorectal-cancer', { ageAtDiagnosis: 61, ageAtDeath: 58 })] } }),
        'R1',
      );
      expect(finding.question).not.toContain('5 years');
    });

    it('treats two qualifying conditions of the same FDR as one affected relative', () => {
      const finding = expectFinding(
        standardFamily({
          mum: {
            conditions: [
              cond('colorectal-cancer', { ageAtDiagnosis: 70 }),
              cond('advanced-adenoma', { ageAtDiagnosis: 65 }),
            ],
          },
        }),
        'R1',
      );
      expect(finding.question).not.toContain('5 years');
      expect(finding.relatives).toHaveLength(2);
    });
  });

  describe('does not fire', () => {
    it('for second- and third-degree relatives, even when young', () => {
      const family = standardFamily({
        mgm: { conditions: [cond('colorectal-cancer', { ageAtDiagnosis: 40 })] },
        aunt: { conditions: [cond('colorectal-cancer', { ageAtDiagnosis: 40 })] },
        cousin: { conditions: [cond('colorectal-cancer', { ageAtDiagnosis: 40 })] },
      });
      expect(findingFor(family, 'R1')).toBeUndefined();
    });

    it('for me, my spouse or my in-laws', () => {
      const family = standardFamily({
        me: { conditions: [cond('colorectal-cancer', { ageAtDiagnosis: 40 })] },
        spouse: { conditions: [cond('colorectal-cancer', { ageAtDiagnosis: 40 })] },
        mil: { conditions: [cond('colorectal-cancer', { ageAtDiagnosis: 40 })] },
      });
      expect(findingFor(family, 'R1')).toBeUndefined();
    });

    it('for other cancers in an FDR', () => {
      const family = standardFamily({ mum: { conditions: [cond('other-cancer', { ageAtDiagnosis: 40 })] } });
      expect(findingFor(family, 'R1')).toBeUndefined();
    });
  });

  it('uses no banned phrase in either question form', () => {
    const early = standardFamily({ mum: { conditions: [cond('colorectal-cancer', { ageAtDiagnosis: 45.5 })] } });
    const at40 = standardFamily({ mum: { conditions: [cond('colorectal-cancer', { ageAtDiagnosis: 70 })] } });
    expect(bannedPhrasesIn([expectFinding(early, 'R1'), expectFinding(at40, 'R1')])).toEqual([]);
  });
});
