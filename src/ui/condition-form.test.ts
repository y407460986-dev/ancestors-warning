// U6: the glossary's category is pre-selected only for an exact or accepted fuzzy match, and modernTerm and
// heritability are saved only while the chosen category equals the glossary entry's category.
import { describe, expect, it } from 'vitest';
import { getGlossary } from '../core/glossary';
import { draftConditions } from '../core/record';
import { conditionFormFrom, entryFor, preselectedCategory, readConditionForm, withCategoryChoice } from './condition-form';
import type { ConditionFormState } from './condition-form';

const dropsy = getGlossary().find((entry) => entry.term === 'dropsy')!;
const apoplexy = getGlossary().find((entry) => entry.term === 'apoplexy')!;

function form(patch: Partial<ConditionFormState>): ConditionFormState {
  return { ...conditionFormFrom(null, []), ...patch };
}

describe('condition form (U6)', () => {
  it('defaults to "Family memory" (possible) and no category', () => {
    expect(conditionFormFrom(null, [])).toMatchObject({ certainty: 'possible', category: '', text: '' });
  });

  it('pre-selects the category only for an exact match or an accepted fuzzy match', () => {
    expect(preselectedCategory(draftConditions('dropsy'), null)).toBe(dropsy.category);
    expect(preselectedCategory(draftConditions('apoplexi'), null)).toBe('');
    expect(preselectedCategory(draftConditions('apoplexi'), 'apoplexy')).toBe(apoplexy.category);
    expect(preselectedCategory(draftConditions('bowel trouble'), null)).toBe('');
  });

  it('uses the first exact entry unless the user chose another', () => {
    const drafts = draftConditions('dropsy and apoplexy');
    expect(entryFor(drafts, null)).toBe(dropsy);
    expect(entryFor(drafts, 'apoplexy')).toBe(apoplexy);
    expect(entryFor(drafts, 'nonsense')).toBe(dropsy);
  });

  it('saves modernTerm and heritability only while the category equals the entry\'s', () => {
    const drafts = draftConditions('dropsy');
    const same = readConditionForm(form({ text: ' dropsy ', category: dropsy.category }), drafts);
    expect(same).toEqual({
      ok: true,
      condition: {
        originalText: 'dropsy',
        certainty: 'possible',
        category: dropsy.category,
        modernTerm: dropsy.modernMeaning[0],
        heritability: dropsy.heritability,
      },
    });
    const other = readConditionForm(form({ text: 'dropsy', category: 'heart-failure', certainty: 'probable' }), drafts);
    expect(other).toEqual({ ok: true, condition: { originalText: 'dropsy', certainty: 'probable', category: 'heart-failure' } });
    const notSure = readConditionForm(form({ text: 'dropsy', category: '' }), drafts);
    expect(notSure).toEqual({ ok: true, condition: { originalText: 'dropsy', certainty: 'possible' } });
  });

  it('fills nothing from a fuzzy match until it is accepted', () => {
    const drafts = draftConditions('apoplexi');
    expect(readConditionForm(form({ text: 'apoplexi', category: 'stroke' }), drafts)).toEqual({
      ok: true,
      condition: { originalText: 'apoplexi', certainty: 'possible', category: 'stroke' },
    });
    expect(readConditionForm(form({ text: 'apoplexi', category: 'stroke', chosenTerm: 'apoplexy' }), drafts)).toEqual({
      ok: true,
      condition: {
        originalText: 'apoplexi',
        certainty: 'possible',
        category: 'stroke',
        modernTerm: apoplexy.modernMeaning[0],
        heritability: apoplexy.heritability,
      },
    });
  });

  it('checks the text and the ages', () => {
    expect(readConditionForm(form({ text: '  ' }), [])).toMatchObject({ ok: false, errors: { text: expect.any(String) } });
    const ages = readConditionForm(form({ text: 'x', ageAtDiagnosis: '48', ageAtDeath: 'about 50' }), []);
    expect(ages).toMatchObject({ ok: false, errors: { ageAtDeath: expect.any(String) } });
    expect(readConditionForm(form({ text: 'x', ageAtDiagnosis: '48', ageAtDeath: '52' }), [])).toEqual({
      ok: true,
      condition: { originalText: 'x', certainty: 'possible', ageAtDiagnosis: 48, ageAtDeath: 52 },
    });
  });

  it('withCategoryChoice drops glossary data from a proposal when the user picks another category', () => {
    const base = { originalText: 'dropsy', certainty: 'confirmed' as const, ageAtDeath: 80, modernTerm: 'x', category: 'other', heritability: 'unclear' as const };
    expect(withCategoryChoice(base, dropsy, 'heart-failure')).toEqual({
      originalText: 'dropsy',
      certainty: 'confirmed',
      ageAtDeath: 80,
      category: 'heart-failure',
    });
    expect(withCategoryChoice(base, dropsy, dropsy.category)).toEqual({
      originalText: 'dropsy',
      certainty: 'confirmed',
      ageAtDeath: 80,
      category: dropsy.category,
      modernTerm: dropsy.modernMeaning[0],
      heritability: dropsy.heritability,
    });
  });
});
