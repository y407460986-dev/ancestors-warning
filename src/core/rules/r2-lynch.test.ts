import { describe, expect, it } from 'vitest';
import { bannedPhrasesIn, cond, expectFinding, findingFor, relativeIds, standardFamily } from './test-fixtures';

// Classic pattern: mgm (endometrial) is the parent of mum and aunt (both colorectal) → 3 people, mgm is degree 1 to
// the other two, two successive generations; the youngest age decides.
function classic(youngestAge: number) {
  return standardFamily({
    mgm: { conditions: [cond('endometrial-cancer', { ageAtDiagnosis: 62 })] },
    mum: { conditions: [cond('colorectal-cancer', { ageAtDiagnosis: youngestAge })] },
    aunt: { conditions: [cond('colorectal-cancer', { ageAtDiagnosis: 66 })] },
  });
}

describe('R2 Lynch pattern (Amsterdam II)', () => {
  it('fires for 3 relatives over 2 generations with one diagnosed at 49 (boundary: under 50)', () => {
    const finding = expectFinding(classic(49), 'R2');
    expect(finding.kind).toBe('ask-doctor');
    expect(finding.question.startsWith('Ask your doctor')).toBe(true);
    expect(finding.question).toMatch(/genetic counselor/);
    expect(finding.question).toMatch(/Lynch syndrome/);
    expect(relativeIds(finding)).toEqual(['aunt', 'mgm', 'mum']);
    expect(finding.relatives.map((r) => r.degree)).toEqual([2, 2, 1]);
  });

  it('does not fire when the youngest was diagnosed at 50', () => {
    expect(findingFor(classic(50), 'R2')).toBeUndefined();
  });

  it('uses the age at death when the age at diagnosis is missing', () => {
    const family = standardFamily({
      mgm: { conditions: [cond('endometrial-cancer', { ageAtDeath: 48 })] },
      mum: { conditions: [cond('colorectal-cancer', { ageAtDiagnosis: 60 })] },
      aunt: { conditions: [cond('ureter-cancer', { ageAtDiagnosis: 66 })] },
    });
    expect(findingFor(family, 'R2')).toBeDefined();
  });

  it('counts me, reported with degree "self"', () => {
    const family = standardFamily({
      me: { conditions: [cond('colorectal-cancer', { ageAtDiagnosis: 44 })] },
      mum: { conditions: [cond('endometrial-cancer', { ageAtDiagnosis: 58 })] },
      sister: { conditions: [cond('small-bowel-cancer', { ageAtDiagnosis: 61 })] },
    });
    const finding = expectFinding(family, 'R2');
    expect(finding.relatives).toContainEqual({ personId: 'me', degree: 'self', conditionId: 'me-c1' });
    expect(finding.explanation).toMatch(/including you/);
  });

  it('counts every Lynch-associated cancer type', () => {
    const family = standardFamily({
      dad: { conditions: [cond('renal-pelvis-cancer', { ageAtDiagnosis: 47 })] },
      pgm: { conditions: [cond('small-bowel-cancer', { ageAtDiagnosis: 70 })] },
      uncle: { conditions: [cond('ureter-cancer', { ageAtDiagnosis: 66 })] },
    });
    expect(relativeIds(expectFinding(family, 'R2'))).toEqual(['dad', 'pgm', 'uncle']);
  });

  it('does not fire with only 2 affected people', () => {
    const family = standardFamily({
      mgm: { conditions: [cond('endometrial-cancer', { ageAtDiagnosis: 40 })] },
      mum: { conditions: [cond('colorectal-cancer', { ageAtDiagnosis: 40 })] },
    });
    expect(findingFor(family, 'R2')).toBeUndefined();
  });

  it('does not fire when no member is degree 1 to two others', () => {
    // mgm–aunt are parent and child, but pgm is unrelated to both.
    const family = standardFamily({
      mgm: { conditions: [cond('colorectal-cancer', { ageAtDiagnosis: 45 })] },
      aunt: { conditions: [cond('colorectal-cancer', { ageAtDiagnosis: 60 })] },
      pgm: { conditions: [cond('colorectal-cancer', { ageAtDiagnosis: 60 })] },
    });
    expect(findingFor(family, 'R2')).toBeUndefined();
  });

  it('does not fire when everyone is in one generation', () => {
    // me, sister and brother are full siblings: a degree-1 hub but no parent among them.
    const family = standardFamily({
      me: { conditions: [cond('colorectal-cancer', { ageAtDiagnosis: 45 })] },
      sister: { conditions: [cond('colorectal-cancer', { ageAtDiagnosis: 55 })] },
      brother: { conditions: [cond('endometrial-cancer', { ageAtDiagnosis: 60 })] },
    });
    expect(findingFor(family, 'R2')).toBeUndefined();
  });

  it('ignores cancers that are not Lynch-associated', () => {
    const family = standardFamily({
      mgm: { conditions: [cond('breast-cancer', { ageAtDiagnosis: 40 })] },
      mum: { conditions: [cond('colorectal-cancer', { ageAtDiagnosis: 40 })] },
      aunt: { conditions: [cond('colorectal-cancer', { ageAtDiagnosis: 60 })] },
    });
    expect(findingFor(family, 'R2')).toBeUndefined();
  });

  it('ignores spouses and in-laws', () => {
    // spouse and mil are a parent–child pair, but they are not blood relatives of me.
    const family = standardFamily({
      mil: { conditions: [cond('colorectal-cancer', { ageAtDiagnosis: 40 })] },
      spouse: { conditions: [cond('colorectal-cancer', { ageAtDiagnosis: 40 })] },
      son: { conditions: [cond('colorectal-cancer', { ageAtDiagnosis: 30 })] },
    });
    expect(findingFor(family, 'R2')).toBeUndefined();
  });

  it('uses no banned phrase', () => {
    expect(bannedPhrasesIn([expectFinding(classic(30), 'R2')])).toEqual([]);
  });
});
