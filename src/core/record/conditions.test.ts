import { describe, expect, it } from 'vitest';
import { findTermsInText, getGlossary, lookupTerm } from '../glossary';
import type { GlossaryEntry } from '../glossary';
import { conditionFromDraft, draftConditions } from './index';
import type { ConditionDraft } from './index';

function entry(term: string): GlossaryEntry {
  const found = getGlossary().find((e) => e.term === term);
  if (found === undefined) throw new Error(`No glossary entry ${term}`);
  return found;
}

describe('R6 draftConditions', () => {
  it('returns [] for empty or blank text', () => {
    expect(draftConditions('')).toEqual([]);
    expect(draftConditions('   \n\t ')).toEqual([]);
  });

  it('returns one exact draft per entry found in the text, trimmed, without duplicate terms, in order', () => {
    const drafts = draftConditions('  Dropsy and apoplexy, dropsy  ');
    expect(drafts).toEqual([
      { originalText: 'Dropsy and apoplexy, dropsy', status: 'exact', entry: entry('dropsy') },
      { originalText: 'Dropsy and apoplexy, dropsy', status: 'exact', entry: entry('apoplexy') },
    ]);
    // The glossary's own entry objects.
    expect(drafts[0]!.entry).toBe(findTermsInText('dropsy')[0]!.entry);
  });

  it('finds variants and abbreviations through findTermsInText', () => {
    expect(draftConditions('Ca. of colon')).toEqual([
      { originalText: 'Ca. of colon', status: 'exact', entry: entry('carcinoma of colon') },
    ]);
    expect(draftConditions('phthisis')[0]!.entry).toBe(entry('consumption'));
  });

  it('falls back to lookupTerm when nothing is found in the text: a fuzzy match', () => {
    expect(findTermsInText('apoplexi')).toEqual([]);
    expect(lookupTerm('apoplexi').status).toBe('fuzzy');
    expect(draftConditions(' apoplexi ')).toEqual([{ originalText: 'apoplexi', status: 'fuzzy', entry: entry('apoplexy') }]);
  });

  it('returns one unknown draft, without an entry, when nothing matches', () => {
    const drafts = draftConditions('Canli Candiae dilitatin 2ds');
    expect(drafts).toStrictEqual([{ originalText: 'Canli Candiae dilitatin 2ds', status: 'unknown' }]);
    expect(Object.hasOwn(drafts[0]!, 'entry')).toBe(false);
  });
});

describe('R7 conditionFromDraft', () => {
  const exact: ConditionDraft = { originalText: 'dropsy', status: 'exact', entry: entry('dropsy') };
  const fuzzy: ConditionDraft = { originalText: 'apoplexi', status: 'fuzzy', entry: entry('apoplexy') };
  const unknown: ConditionDraft = { originalText: 'bowel trouble', status: 'unknown' };

  it('fills the modern term, category and heritability only for an exact match', () => {
    expect(conditionFromDraft(exact, { certainty: 'confirmed' })).toStrictEqual({
      originalText: 'dropsy',
      certainty: 'confirmed',
      modernTerm: entry('dropsy').modernMeaning[0],
      category: 'other',
      heritability: 'unclear',
    });
  });

  it('fills nothing from the glossary for a fuzzy or unknown draft', () => {
    expect(conditionFromDraft(fuzzy, { certainty: 'possible' })).toStrictEqual({ originalText: 'apoplexi', certainty: 'possible' });
    expect(conditionFromDraft(unknown, { certainty: 'probable' })).toStrictEqual({
      originalText: 'bowel trouble',
      certainty: 'probable',
    });
  });

  it('adds the ages only when they are given', () => {
    expect(conditionFromDraft(unknown, { certainty: 'possible', ageAtDiagnosis: 48, ageAtDeath: 52 })).toStrictEqual({
      originalText: 'bowel trouble',
      certainty: 'possible',
      ageAtDiagnosis: 48,
      ageAtDeath: 52,
    });
    const withUndefined = conditionFromDraft(unknown, { certainty: 'possible', ageAtDiagnosis: undefined, ageAtDeath: 0 });
    expect(withUndefined).toStrictEqual({ originalText: 'bowel trouble', certainty: 'possible', ageAtDeath: 0 });
    expect(Object.hasOwn(withUndefined, 'ageAtDiagnosis')).toBe(false);
  });
});
