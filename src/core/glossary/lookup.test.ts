import { describe, expect, it } from 'vitest';
import type { Heritability } from '../graph';
import type { ConditionCategory } from '../rules';
import { findTermsInText, lookupTerm } from './index';

// The contract's must-have table: term, required variants, category, heritability.
const MUST_HAVE: Array<[string, string[], ConditionCategory, Heritability]> = [
  ['consumption', ['phthisis', 'phthisis pulmonalis', 'pulmonary tuberculosis'], 'infection', 'not_a_family_risk'],
  ['la grippe', ['grippe', 'influenza'], 'infection', 'not_a_family_risk'],
  ['typhoid fever', ['typhoid', 'enteric fever'], 'infection', 'not_a_family_risk'],
  ['diphtheria', ['membranous croup'], 'infection', 'not_a_family_risk'],
  ['lockjaw', ['tetanus'], 'infection', 'not_a_family_risk'],
  ['cholera infantum', ['summer complaint'], 'infection', 'not_a_family_risk'],
  ['pneumonia', ['lung fever'], 'infection', 'not_a_family_risk'],
  ['scarlet fever', ['scarlatina'], 'infection', 'not_a_family_risk'],
  ['smallpox', ['variola'], 'infection', 'not_a_family_risk'],
  ['scrofula', ["king's evil"], 'infection', 'not_a_family_risk'],
  ['accident', ['accidental injury'], 'injury', 'not_a_family_risk'],
  ['drowning', [], 'injury', 'not_a_family_risk'],
  ['apoplexy', ['apoplectic stroke'], 'stroke', 'unclear'],
  ['cerebral hemorrhage', ['cerebral haemorrhage'], 'stroke', 'unclear'],
  ['softening of the brain', ['cerebral softening'], 'other', 'unclear'],
  ['dropsy', ['hydrops', 'anasarca'], 'other', 'unclear'],
  ["bright's disease", [], 'kidney-disease', 'unclear'],
  ['nephritis', ['chronic nephritis'], 'kidney-disease', 'unclear'],
  ['angina pectoris', [], 'coronary-heart-disease', 'may_run_in_families'],
  [
    'coronary thrombosis',
    ['coronary occlusion', 'myocardial infarction', 'heart attack'],
    'coronary-heart-disease',
    'may_run_in_families',
  ],
  [
    'carcinoma of colon',
    ['cancer of colon', 'cancer of bowels', 'carcinoma of sigmoid'],
    'colorectal-cancer',
    'may_run_in_families',
  ],
  ['carcinoma of rectum', ['cancer of rectum'], 'colorectal-cancer', 'may_run_in_families'],
  ['carcinoma of breast', ['cancer of breast'], 'breast-cancer', 'may_run_in_families'],
  ['carcinoma of ovary', ['cancer of ovary'], 'ovarian-cancer', 'may_run_in_families'],
  [
    'carcinoma of corpus uteri',
    ['cancer of body of uterus', 'carcinoma of endometrium'],
    'endometrial-cancer',
    'may_run_in_families',
  ],
  ['cancer of uterus', ['cancer of womb', 'carcinoma of uterus'], 'other-cancer', 'unclear'],
  ['carcinoma', ['cancer'], 'other-cancer', 'unclear'],
  ['diabetes mellitus', ['diabetes', 'sugar diabetes'], 'diabetes', 'may_run_in_families'],
  ['sudden heart failure', ['sudden cardiac death'], 'sudden-cardiac-death', 'may_run_in_families'],
  ['heart failure', ['cardiac failure', 'cardiac insufficiency'], 'heart-failure', 'unclear'],
  ['senility', ['old age', 'senile debility'], 'other', 'unclear'],
];

describe('must-have entries', () => {
  describe.each(MUST_HAVE)('%s', (term, variants, category, heritability) => {
    it('looks up exactly, with the required category and heritability', () => {
      const result = lookupTerm(term);
      expect(result.status).toBe('exact');
      expect(result.entry?.term).toBe(term);
      expect(result.entry?.category).toBe(category);
      expect(result.entry?.heritability).toBe(heritability);
    });

    it('lists and resolves every required variant', () => {
      const entry = lookupTerm(term).entry;
      for (const variant of variants) {
        expect(entry?.variants).toContain(variant);
        const result = lookupTerm(variant);
        expect([variant, result.status, result.entry?.term]).toEqual([variant, 'exact', term]);
      }
    });
  });

  it('explains why "cancer of uterus" is not endometrial cancer', () => {
    expect(lookupTerm('cancer of uterus').entry?.notes).toMatch(/cervix/);
  });
});

describe('lookupTerm: exact', () => {
  it('normalizes before matching (case, apostrophes, periods, "the", abbreviations)', () => {
    expect(lookupTerm('Bright’s Disease')).toMatchObject({ status: 'exact', matchedText: 'brights disease' });
    expect(lookupTerm('DROPSY.')).toMatchObject({ status: 'exact', matchedText: 'dropsy' });
    expect(lookupTerm('Carcinoma of the Colon.').entry?.category).toBe('colorectal-cancer');
    expect(lookupTerm('Ca. of rectum')).toMatchObject({ status: 'exact', matchedText: 'carcinoma of rectum' });
    expect(lookupTerm('T.B.')).toMatchObject({ status: 'exact', matchedText: 'tuberculosis' });
    expect(lookupTerm('T.B.').entry?.category).toBe('infection');
  });

  it('returns unknown for empty or punctuation-only text', () => {
    expect(lookupTerm('')).toEqual({ status: 'unknown' });
    expect(lookupTerm('  ;. ')).toEqual({ status: 'unknown' });
  });

  it('returns unknown, with no entry, for words that are not in the glossary', () => {
    expect(lookupTerm('xyzzy plugh')).toEqual({ status: 'unknown' });
    expect(lookupTerm('heart')).toEqual({ status: 'unknown' });
  });
});

describe('lookupTerm: fuzzy (never guess)', () => {
  it('does not fuzzy-match text shorter than 6 characters', () => {
    expect(lookupTerm('croop').status).toBe('unknown'); // 5 characters, 1 edit from "croup"
  });

  it('allows 1 edit from 6 characters', () => {
    expect(lookupTerm('measle')).toMatchObject({ status: 'fuzzy', matchedText: 'measles' });
    expect(lookupTerm('measle').entry?.term).toBe('measles');
    expect(lookupTerm('consumptiom')).toMatchObject({ status: 'fuzzy', matchedText: 'consumption' });
  });

  it('does not allow 2 edits below 12 characters', () => {
    expect(lookupTerm('consumpsiom').status).toBe('unknown'); // 11 characters, 2 edits
    expect(lookupTerm('yelow fevor').status).toBe('unknown'); // 11 characters, 2 edits
  });

  it('allows 2 edits from 12 characters', () => {
    expect(lookupTerm('yellaw fevor')).toMatchObject({ status: 'fuzzy', matchedText: 'yellow fever' });
    expect(lookupTerm('Brigths disease')).toMatchObject({ status: 'fuzzy', matchedText: 'brights disease' });
  });

  it('does not allow 3 edits, even for long text', () => {
    expect(lookupTerm('Brigths diseas').status).toBe('unknown');
  });

  it('returns unknown when the close keys belong to more than one entry', () => {
    expect(lookupTerm('typhos fever').status).toBe('unknown'); // typhus fever (1) and typhoid fever (2)
    expect(lookupTerm('araemia').status).toBe('unknown'); // uraemia (1) and anaemia (1)
  });

  it('picks the closest key when several keys of the same entry are close', () => {
    // "leukamia" is 1 edit from both "leukaemia" (the term) and "leukemia" (a variant).
    expect(lookupTerm('leukamia')).toMatchObject({ status: 'fuzzy', matchedText: 'leukaemia' });
    expect(lookupTerm('leukaemis')).toMatchObject({ status: 'fuzzy', matchedText: 'leukaemia' });
  });
});

describe('findTermsInText', () => {
  const summary = (text: string) =>
    findTermsInText(text).map((result) => [result.matchedText, result.entry?.category, result.status]);

  it('finds the contract example', () => {
    expect(summary('Carcinoma of rectum, 2 years. Contributory: Senility')).toEqual([
      ['carcinoma of rectum', 'colorectal-cancer', 'exact'],
      ['senility', 'other', 'exact'],
    ]);
  });

  it('takes the longest key at each position', () => {
    expect(summary('Phthisis pulmonalis')).toEqual([['phthisis pulmonalis', 'infection', 'exact']]);
    expect(summary('Cancer of the uterus; dropsy')).toEqual([
      ['cancer of uterus', 'other-cancer', 'exact'],
      ['dropsy', 'other', 'exact'],
    ]);
    expect(summary('diabetes insipidus')).toEqual([['diabetes insipidus', 'other', 'exact']]);
    expect(summary('heat stroke')).toEqual([['heat stroke', 'injury', 'exact']]);
  });

  it('matches keys across a dropped "the"', () => {
    expect(summary('Softening of the brain, 3 months')).toEqual([['softening of brain', 'other', 'exact']]);
  });

  it('does not use fuzzy matching', () => {
    // "rectun" is a typo, so only the shorter key "carcinoma" matches.
    expect(summary('Carcinoma of rectun')).toEqual([['carcinoma', 'other-cancer', 'exact']]);
  });

  it('returns [] for text without glossary terms', () => {
    expect(findTermsInText('')).toEqual([]);
    expect(findTermsInText('2 years, 3 months')).toEqual([]);
  });
});
