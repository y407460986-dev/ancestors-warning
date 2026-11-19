import { describe, expect, it } from 'vitest';
import { relationshipDegree } from '../graph';
import type { Condition } from '../graph';
import { BANNED_PHRASES, CITATIONS, CONDITION_CATEGORIES, effectiveAgeBelow, evaluateRules } from './index';
import { REASSURANCE } from './copy';
import {
  STANDARD_SEX,
  bannedPhrasesIn,
  cond,
  expectFinding,
  relativeIds,
  standardFamily,
} from './test-fixtures';
import type { PersonSpec, StandardId } from './test-fixtures';

type StandardSpecs = Partial<Record<StandardId, PersonSpec>>;

function condition(overrides: Partial<Condition>): Condition {
  return { id: 'c', originalText: 'x', certainty: 'confirmed', ...overrides };
}

describe('constants', () => {
  it('CONDITION_CATEGORIES lists all 18 categories in contract order', () => {
    expect(CONDITION_CATEGORIES).toEqual([
      'colorectal-cancer',
      'advanced-adenoma',
      'endometrial-cancer',
      'small-bowel-cancer',
      'ureter-cancer',
      'renal-pelvis-cancer',
      'breast-cancer',
      'ovarian-cancer',
      'other-cancer',
      'coronary-heart-disease',
      'sudden-cardiac-death',
      'heart-failure',
      'stroke',
      'diabetes',
      'kidney-disease',
      'infection',
      'injury',
      'other',
    ]);
  });

  it('BANNED_PHRASES is exactly the contract list', () => {
    expect(BANNED_PHRASES).toEqual([
      'you have',
      'you will get',
      'you are at high risk',
      'diagnosis',
      '% chance',
      'guaranteed',
      'safe',
    ]);
  });

  it('CITATIONS are exactly the contract citations', () => {
    expect(CITATIONS).toStrictEqual({
      R0: {
        title: 'Tuberculosis — Fact sheet',
        organization: 'World Health Organization',
        year: 2026,
        url: 'https://www.who.int/news-room/fact-sheets/detail/tuberculosis',
        section: 'Overview: TB is caused by bacteria and spreads through the air',
      },
      R1: {
        title:
          'Colorectal Cancer Screening: Recommendations for Physicians and Patients from the U.S. Multi-Society Task Force on Colorectal Cancer',
        organization: 'U.S. Multi-Society Task Force on Colorectal Cancer (Rex et al., Gastroenterology 153:307–323)',
        year: 2017,
        url: 'https://doi.org/10.1053/j.gastro.2017.05.013',
        section: 'Screening recommendations for persons with a family history of CRC or advanced adenoma',
      },
      R2: {
        title:
          'New clinical criteria for hereditary nonpolyposis colorectal cancer (HNPCC, Lynch syndrome) proposed by the International Collaborative Group on HNPCC',
        organization: 'International Collaborative Group on HNPCC (Vasen et al., Gastroenterology 116:1453–1456)',
        year: 1999,
        url: 'https://doi.org/10.1016/S0016-5085(99)70510-X',
        section: 'Amsterdam criteria II',
      },
      R3: {
        title:
          'BRCA-Related Cancer: Risk Assessment, Genetic Counseling, and Genetic Testing — Recommendation Statement (familial risk assessment with the Pedigree Assessment Tool, Hoskins et al., Cancer 2006, https://doi.org/10.1002/cncr.22202)',
        organization: 'U.S. Preventive Services Task Force',
        year: 2019,
        url: 'https://www.uspreventiveservicestaskforce.org/uspstf/recommendation/brca-related-cancer-risk-assessment-genetic-counseling-and-genetic-testing',
        section: 'Familial risk assessment tools',
      },
      R4: {
        title:
          '2018 AHA/ACC/AACVPR/AAPA/ABC/ACPM/ADA/AGS/APhA/ASPC/NLA/PCNA Guideline on the Management of Blood Cholesterol',
        organization: 'American Heart Association / American College of Cardiology',
        year: 2018,
        url: 'https://doi.org/10.1161/CIR.0000000000000625',
        section: 'Risk-enhancing factors: family history of premature ASCVD (males < 55, females < 65)',
      },
      R5: {
        title:
          '2022 ESC Guidelines for the management of patients with ventricular arrhythmias and the prevention of sudden cardiac death',
        organization: 'European Society of Cardiology',
        year: 2022,
        url: 'https://doi.org/10.1093/eurheartj/ehac262',
        section:
          'Evaluation of relatives of sudden unexplained death victims (autopsy recommended in all sudden deaths under 50)',
      },
      R6: {
        title: '2. Diagnosis and Classification of Diabetes: Standards of Care in Diabetes—2026',
        organization: 'American Diabetes Association',
        year: 2026,
        url: 'https://doi.org/10.2337/dc26-S002',
        section: 'Screening for prediabetes and type 2 diabetes: risk factors (Table 2.5)',
      },
    });
  });

  it('constants are frozen, and editing a finding cannot change CITATIONS', () => {
    expect(Object.isFrozen(CITATIONS)).toBe(true);
    expect(Object.isFrozen(CITATIONS.R6)).toBe(true);
    expect(Object.isFrozen(CONDITION_CATEGORIES)).toBe(true);
    expect(Object.isFrozen(BANNED_PHRASES)).toBe(true);

    const finding = expectFinding(standardFamily({ mum: { conditions: [cond('diabetes')] } }), 'R6');
    expect(finding.citation).toEqual(CITATIONS.R6);
    finding.citation.title = 'changed';
    expect(CITATIONS.R6.title).not.toBe('changed');
  });
});

describe('effectiveAgeBelow', () => {
  it('uses the age at diagnosis when it is recorded', () => {
    expect(effectiveAgeBelow(condition({ ageAtDiagnosis: 49 }), 50)).toBe(true);
    expect(effectiveAgeBelow(condition({ ageAtDiagnosis: 50 }), 50)).toBe(false);
    expect(effectiveAgeBelow(condition({ ageAtDiagnosis: 49.9 }), 50)).toBe(true);
  });

  it('falls back to the age at death only when the age at diagnosis is missing', () => {
    expect(effectiveAgeBelow(condition({ ageAtDeath: 49 }), 50)).toBe(true);
    expect(effectiveAgeBelow(condition({ ageAtDeath: 50 }), 50)).toBe(false);
    // Diagnosed at 61 (recorded) wins over a younger age at death.
    expect(effectiveAgeBelow(condition({ ageAtDiagnosis: 61, ageAtDeath: 58 }), 60)).toBe(false);
    expect(effectiveAgeBelow(condition({ ageAtDiagnosis: 58, ageAtDeath: 70 }), 60)).toBe(true);
  });

  it('is false when neither age is recorded', () => {
    expect(effectiveAgeBelow(condition({}), 200)).toBe(false);
  });
});

describe('certainty (shared definition)', () => {
  // R6 (an FDR with diabetes) is the simplest rule, so it is used to exercise the certainty rules.
  const r6 = (mum: PersonSpec, extra: StandardSpecs = {}) => expectFinding(standardFamily({ mum, ...extra }), 'R6');

  it('is high when every triggering record is confirmed', () => {
    const finding = r6({ conditions: [cond('diabetes', { certainty: 'confirmed' })] });
    expect(finding.certainty).toBe('high');
    expect(finding.certaintyReason).not.toContain('1950');
  });

  it('is medium when a triggering record is probable', () => {
    const finding = r6({ conditions: [cond('diabetes', { certainty: 'probable' })] });
    expect(finding.certainty).toBe('medium');
    expect(finding.certaintyReason).toMatch(/probable/);
  });

  it('is low when a triggering record is only possible', () => {
    const finding = r6({ conditions: [cond('diabetes', { certainty: 'possible' })] });
    expect(finding.certainty).toBe('low');
    expect(finding.certaintyReason).toMatch(/possible/);
  });

  it('uses the weakest record when several relatives trigger', () => {
    const finding = r6(
      { conditions: [cond('diabetes', { certainty: 'confirmed' })] },
      { dad: { conditions: [cond('diabetes', { certainty: 'possible' })] } },
    );
    expect(finding.certainty).toBe('low');
  });

  it('lowers one level for a relative who died before 1950, and says why', () => {
    const finding = r6({ deathYear: 1949, conditions: [cond('diabetes')] });
    expect(finding.certainty).toBe('medium');
    expect(finding.certaintyReason).toContain('1950');
    expect(finding.certaintyReason).toMatch(/imprecise/);
  });

  it('does not lower for a relative who died in 1950', () => {
    const finding = r6({ deathYear: 1950, conditions: [cond('diabetes')] });
    expect(finding.certainty).toBe('high');
    expect(finding.certaintyReason).not.toContain('1950');
  });

  it('lowers medium to low for an old probable record', () => {
    const finding = r6({ deathYear: 1923, conditions: [cond('diabetes', { certainty: 'probable' })] });
    expect(finding.certainty).toBe('low');
    expect(finding.certaintyReason).toContain('1950');
  });

  it('keeps low as low for an old possible record, and still names 1950', () => {
    const finding = r6({ deathYear: 1923, conditions: [cond('diabetes', { certainty: 'possible' })] });
    expect(finding.certainty).toBe('low');
    expect(finding.certaintyReason).toContain('1950');
  });

  it('only counts the death years of triggering relatives', () => {
    // mgm died long ago but has no diabetes, so she is not a trigger for R6.
    const finding = r6({ conditions: [cond('diabetes')] }, { mgm: { deathYear: 1901 } });
    expect(finding.certainty).toBe('high');
  });
});

describe('evaluateRules output', () => {
  const busyFamily = () =>
    standardFamily({
      mgf: { deathYear: 1931, conditions: [cond('infection', { certainty: 'probable' })] },
      mum: { conditions: [cond('diabetes', { id: 'z-diabetes' }), cond('diabetes', { id: 'a-diabetes' })] },
      dad: { conditions: [cond('coronary-heart-disease', { ageAtDiagnosis: 50 }), cond('diabetes')] },
      brother: { conditions: [cond('colorectal-cancer', { ageAtDiagnosis: 52 }), cond('diabetes')] },
    });

  it('returns [] when there is no "me"', () => {
    expect(evaluateRules(standardFamily({ mum: { conditions: [cond('diabetes')] } }, null))).toEqual([]);
  });

  it('returns [] for a family with no conditions', () => {
    expect(evaluateRules(standardFamily())).toEqual([]);
  });

  it('sorts findings by rule id, one per rule', () => {
    expect(evaluateRules(busyFamily()).map((finding) => finding.ruleId)).toEqual(['R0', 'R1', 'R4', 'R6']);
  });

  it('sorts relatives by person id, then condition id', () => {
    const finding = expectFinding(busyFamily(), 'R6');
    expect(finding.relatives).toEqual([
      { personId: 'brother', degree: 1, conditionId: 'brother-c2' },
      { personId: 'dad', degree: 1, conditionId: 'dad-c2' },
      { personId: 'mum', degree: 1, conditionId: 'a-diabetes' },
      { personId: 'mum', degree: 1, conditionId: 'z-diabetes' },
    ]);
  });

  it('uses reassurance only for R0 and starts every other question with "Ask your doctor"', () => {
    for (const finding of evaluateRules(busyFamily())) {
      if (finding.ruleId === 'R0') {
        expect(finding.kind).toBe('reassurance');
      } else {
        expect(finding.kind).toBe('ask-doctor');
        expect(finding.question.startsWith('Ask your doctor')).toBe(true);
        expect(finding.explanation.endsWith(REASSURANCE)).toBe(true);
      }
      expect(finding.citation).toEqual(CITATIONS[finding.ruleId]);
    }
  });

  it('never uses a banned phrase', () => {
    expect(bannedPhrasesIn(evaluateRules(busyFamily()))).toEqual([]);
  });

  it('ends every ask-doctor explanation with the exact "Many people" reassurance', () => {
    const sentence =
      'Many people with a family history of a disease never get it, and screening helps find problems early.';
    expect(REASSURANCE).toBe(sentence);
    for (const finding of evaluateRules(busyFamily())) {
      if (finding.kind === 'ask-doctor') expect(finding.explanation.endsWith(` ${sentence}`)).toBe(true);
      expect(finding.explanation).not.toMatch(/Most people/);
    }
  });

  it('reports the degree of each triggering relative', () => {
    const finding = expectFinding(busyFamily(), 'R0');
    expect(finding.relatives).toEqual([{ personId: 'mgf', degree: 2, conditionId: 'mgf-c1' }]);
    expect(relativeIds(finding)).toEqual(['mgf']);
  });
});

describe('standard fixture', () => {
  it('has the documented degree for everyone', () => {
    const family = standardFamily();
    const expected: Record<StandardId, unknown> = {
      me: 'self',
      mum: 1,
      dad: 1,
      sister: 1,
      brother: 1,
      son: 1,
      daughter: 1,
      grandson: 2,
      mgm: 2,
      mgf: 2,
      pgm: 2,
      pgf: 2,
      aunt: 2,
      uncle: 2,
      cousin: 3,
      cousinKid: 'distant',
      spouse: 'unrelated',
      mil: 'unrelated',
    };
    for (const id of Object.keys(STANDARD_SEX) as StandardId[]) {
      expect([id, relationshipDegree(family, 'me', id)]).toEqual([id, expected[id]]);
    }
  });
});
