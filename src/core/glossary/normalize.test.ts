import { describe, expect, it } from 'vitest';
import { normalizeTerm } from './index';

describe('normalizeTerm', () => {
  it.each([
    ['Bright’s Disease', 'brights disease'],
    ['Carcinoma of the Colon.', 'carcinoma of colon'],
    ['Ca. of rectum', 'carcinoma of rectum'],
    ['T.B.', 'tuberculosis'],
  ])('contract example %j → %j', (text, expected) => {
    expect(normalizeTerm(text)).toBe(expected);
  });

  it('removes diacritics and lower-cases', () => {
    expect(normalizeTerm('LA GRIPPE')).toBe('la grippe');
    expect(normalizeTerm('Pleurésie Aiguë')).toBe('pleuresie aigue');
  });

  it("deletes both apostrophes (' and ’) and periods without adding spaces", () => {
    expect(normalizeTerm("King's evil")).toBe('kings evil');
    expect(normalizeTerm('Pott’s disease')).toBe('potts disease');
    expect(normalizeTerm('St. Anthony’s fire')).toBe('st anthonys fire');
  });

  it('turns every other non-letter, non-digit character into a word break', () => {
    expect(normalizeTerm('cholera-infantum')).toBe('cholera infantum');
    expect(normalizeTerm('dropsy;\tanasarca (2 yrs)')).toBe('dropsy anasarca 2 yrs');
    expect(normalizeTerm('  heart   failure  ')).toBe('heart failure');
  });

  it('drops the tokens "the", "a" and "an" but not words that contain them', () => {
    expect(normalizeTerm('Softening of the Brain')).toBe('softening of brain');
    expect(normalizeTerm('A case of an apoplexy')).toBe('case of apoplexy');
    expect(normalizeTerm('theory and anasarca')).toBe('theory and anasarca');
  });

  it('expands the tokens "ca" and "tb" only as whole tokens', () => {
    expect(normalizeTerm('CA breast')).toBe('carcinoma breast');
    expect(normalizeTerm('pulmonary TB')).toBe('pulmonary tuberculosis');
    expect(normalizeTerm('cardiac tbc')).toBe('cardiac tbc');
  });

  it('applies the steps in order (the period is deleted before "ca" is expanded)', () => {
    expect(normalizeTerm('c.a. of the ovary')).toBe('carcinoma of ovary');
    expect(normalizeTerm('T. B.')).toBe('t b');
  });

  it('returns "" for empty or punctuation-only text', () => {
    expect(normalizeTerm('')).toBe('');
    expect(normalizeTerm(' .,;—() ')).toBe('');
    expect(normalizeTerm('the a an')).toBe('');
  });
});
