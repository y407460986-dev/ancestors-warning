import { describe, expect, it } from 'vitest';
import {
  bannedPhrasesIn,
  cond,
  expectFinding,
  familyFrom,
  findingFor,
  relativeIds,
  standardFamily,
} from './test-fixtures';

// Standard family sides: mum's side = mum, mgm, mgf, aunt, cousin (+ my siblings and children);
// dad's side = dad, pgm, pgf, uncle (+ my siblings and children). Points: male breast 8, breast < 50 → 4,
// breast ≥ 50 → 3, ovarian 5. Referral at 8 or more on one side.

describe('R3 breast/ovarian (Pedigree Assessment Tool)', () => {
  it('fires at exactly 8 points on one side (4 + 4, both diagnosed at 49)', () => {
    const finding = expectFinding(
      standardFamily({
        mum: { conditions: [cond('breast-cancer', { ageAtDiagnosis: 49 })] },
        aunt: { conditions: [cond('breast-cancer', { ageAtDiagnosis: 49 })] },
      }),
      'R3',
    );
    expect(finding.kind).toBe('ask-doctor');
    expect(finding.question.startsWith('Ask your doctor')).toBe(true);
    expect(finding.question).toMatch(/genetic counseling/);
    expect(finding.question).toMatch(/BRCA/);
    expect(finding.explanation).toContain('8 points');
    expect(relativeIds(finding)).toEqual(['aunt', 'mum']);
  });

  it('scores breast cancer at 50 as 3 points (boundary), giving 7: no finding', () => {
    const family = standardFamily({
      mum: { conditions: [cond('breast-cancer', { ageAtDiagnosis: 50 })] },
      aunt: { conditions: [cond('breast-cancer', { ageAtDiagnosis: 49 })] },
    });
    expect(findingFor(family, 'R3')).toBeUndefined();
  });

  it('uses the age at death for breast cancer when the age at diagnosis is missing', () => {
    const family = standardFamily({
      mum: { conditions: [cond('breast-cancer', { ageAtDeath: 49 })] },
      aunt: { conditions: [cond('breast-cancer', { ageAtDiagnosis: 49 })] },
    });
    expect(findingFor(family, 'R3')).toBeDefined();
  });

  it('scores male breast cancer as 8 points on its own', () => {
    const finding = expectFinding(
      standardFamily({ dad: { conditions: [cond('breast-cancer', { ageAtDiagnosis: 70 })] } }),
      'R3',
    );
    expect(relativeIds(finding)).toEqual(['dad']);
  });

  it('does not give the male points when sex is unknown', () => {
    const family = standardFamily({
      brother: { sex: 'unknown', conditions: [cond('breast-cancer', { ageAtDiagnosis: 40 })] },
    });
    expect(findingFor(family, 'R3')).toBeUndefined();
  });

  it('scores ovarian cancer as 5 points at any age (5 + 3 = 8)', () => {
    const family = standardFamily({
      mum: { conditions: [cond('ovarian-cancer', { ageAtDiagnosis: 70 })] },
      mgm: { conditions: [cond('breast-cancer', { ageAtDiagnosis: 75 })] },
    });
    expect(relativeIds(expectFinding(family, 'R3'))).toEqual(['mgm', 'mum']);
  });

  it('counts two qualifying conditions of the same relative', () => {
    const finding = expectFinding(
      standardFamily({
        mum: { conditions: [cond('breast-cancer', { ageAtDiagnosis: 45 }), cond('ovarian-cancer')] },
      }),
      'R3',
    );
    expect(finding.relatives).toHaveLength(2);
    expect(finding.explanation).toContain('9 points');
  });

  it('scores each side separately (4 on mum’s side + 5 on dad’s side: no finding)', () => {
    const family = standardFamily({
      mum: { conditions: [cond('breast-cancer', { ageAtDiagnosis: 45 })] },
      pgm: { conditions: [cond('ovarian-cancer')] },
    });
    expect(findingFor(family, 'R3')).toBeUndefined();
  });

  it('counts a full sister on both sides', () => {
    const finding = expectFinding(
      standardFamily({
        sister: { conditions: [cond('breast-cancer', { ageAtDiagnosis: 45 })] },
        pgm: { conditions: [cond('ovarian-cancer')] },
      }),
      'R3',
    );
    expect(relativeIds(finding)).toEqual(['pgm', 'sister']);
  });

  it('lists only the contributors of the highest-scoring side', () => {
    const finding = expectFinding(
      standardFamily({
        mum: { conditions: [cond('ovarian-cancer')] },
        mgm: { conditions: [cond('breast-cancer', { ageAtDiagnosis: 45 })] },
        dad: { conditions: [cond('breast-cancer', { ageAtDiagnosis: 60 })] },
      }),
      'R3',
    );
    // mum's side 5 + 4 = 9 beats dad's side 8.
    expect(relativeIds(finding)).toEqual(['mgm', 'mum']);
    expect(finding.explanation).toContain('9 points');
  });

  it('breaks a tie in favour of the parent recorded first', () => {
    const finding = expectFinding(
      standardFamily({
        mum: { conditions: [cond('breast-cancer', { ageAtDiagnosis: 40 })] },
        aunt: { conditions: [cond('breast-cancer', { ageAtDiagnosis: 40 })] },
        dad: { conditions: [cond('breast-cancer', { ageAtDiagnosis: 60 })] },
      }),
      'R3',
    );
    expect(relativeIds(finding)).toEqual(['aunt', 'mum']);
  });

  it('uses one side with everyone when me has no recorded parent', () => {
    const family = familyFrom(
      {
        me: { sex: 'female' },
        d1: { sex: 'female', conditions: [cond('breast-cancer', { ageAtDiagnosis: 40 })] },
        d2: { sex: 'female', conditions: [cond('breast-cancer', { ageAtDiagnosis: 45 })] },
      },
      ['me>d1', 'me>d2'],
      'me',
    );
    expect(relativeIds(expectFinding(family, 'R3'))).toEqual(['d1', 'd2']);
  });

  it('counts third-degree relatives (a first cousin)', () => {
    const family = standardFamily({
      cousin: { conditions: [cond('ovarian-cancer')] },
      aunt: { conditions: [cond('breast-cancer', { ageAtDiagnosis: 40 })] },
    });
    expect(relativeIds(expectFinding(family, 'R3'))).toEqual(['aunt', 'cousin']);
  });

  it('ignores distant relatives, me, my spouse and my in-laws', () => {
    const family = standardFamily({
      cousinKid: { conditions: [cond('breast-cancer', { ageAtDiagnosis: 40 })] }, // male, 'distant'
      me: { conditions: [cond('breast-cancer', { ageAtDiagnosis: 40 }), cond('ovarian-cancer')] },
      spouse: { conditions: [cond('breast-cancer', { ageAtDiagnosis: 40 })] }, // male, 'unrelated'
      mil: { conditions: [cond('ovarian-cancer')] },
    });
    expect(findingFor(family, 'R3')).toBeUndefined();
  });

  it('uses no banned phrase', () => {
    const family = standardFamily({ dad: { conditions: [cond('breast-cancer')] } });
    expect(bannedPhrasesIn([expectFinding(family, 'R3')])).toEqual([]);
  });
});
