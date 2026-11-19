import { describe, expect, it } from 'vitest';
import { ALLOWED_SOURCE_URLS, validateGlossary } from './index';
import { DUNGLISON_1903, ICD10_2019 } from './sources';

function entry(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    term: 'dropsy',
    variants: ['hydrops', 'anasarca'],
    modernMeaning: ['swelling from fluid build-up'],
    category: 'other',
    heritability: 'unclear',
    source: { ...DUNGLISON_1903 },
    ...overrides,
  };
}

function problemsFor(overrides: Record<string, unknown>): string[] {
  return validateGlossary([entry(overrides)]);
}

describe('validateGlossary', () => {
  it('accepts a valid glossary (with and without notes)', () => {
    expect(validateGlossary([])).toEqual([]);
    expect(
      validateGlossary([
        entry(),
        entry({ term: 'lockjaw', variants: ['tetanus'], category: 'infection', heritability: 'not_a_family_risk' }),
        entry({ term: 'heart failure', variants: [], category: 'heart-failure', source: { ...ICD10_2019 }, notes: 'I50' }),
      ]),
    ).toEqual([]);
  });

  it.each([null, {}, 'dropsy', 42, undefined])('reports data that is not an array (%j)', (data) => {
    expect(validateGlossary(data)).toEqual(['The glossary must be a JSON array of entries.']);
  });

  it('reports an entry that is not an object', () => {
    expect(validateGlossary(['dropsy'])).toEqual(['Entry 0: must be an object.']);
  });

  it.each<[string, Record<string, unknown>, RegExp]>([
    ['missing term', { term: undefined }, /term is missing or empty/],
    ['empty term', { term: '  ' }, /term is missing or empty/],
    ['variants not an array', { variants: 'hydrops' }, /variants must be an array of strings/],
    ['variants with a non-string', { variants: ['hydrops', 3] }, /variants must be an array of strings/],
    ['missing modernMeaning', { modernMeaning: undefined }, /modernMeaning must be a non-empty array/],
    ['empty modernMeaning', { modernMeaning: [] }, /modernMeaning must be a non-empty array/],
    ['blank modernMeaning', { modernMeaning: [''] }, /modernMeaning must be a non-empty array/],
    ['unknown category', { category: 'swelling' }, /category "swelling" is not one of the 18 condition categories/],
    ['missing category', { category: undefined }, /category undefined is not one of/],
    ['unknown heritability', { heritability: 'yes' }, /heritability "yes" must be one of/],
    ['missing source', { source: undefined }, /source must be an object/],
    ['missing source title', { source: { ...DUNGLISON_1903, title: '' } }, /source\.title is missing or empty/],
    ['missing source author', { source: { ...DUNGLISON_1903, author: undefined } }, /source\.author is missing or empty/],
    ['missing source year', { source: { ...DUNGLISON_1903, year: undefined } }, /source\.year is missing/],
    ['non-integer source year', { source: { ...DUNGLISON_1903, year: 1903.5 } }, /source\.year must be a whole number/],
    ['string source year', { source: { ...DUNGLISON_1903, year: '1903' } }, /source\.year must be a whole number/],
    ['missing source url', { source: { ...DUNGLISON_1903, url: '' } }, /source\.url is missing or empty/],
    [
      'url not allowed',
      { source: { ...DUNGLISON_1903, url: 'https://en.wikipedia.org/wiki/Edema' } },
      /source\.url "https:\/\/en\.wikipedia\.org\/wiki\/Edema" is not one of the 4 allowed sources/,
    ],
    ['notes not a string', { notes: 7 }, /notes must be a string/],
    ['a variant that normalizes to nothing', { variants: ['the'] }, /"the" normalizes to nothing/],
    [
      'an infection that may run in families',
      { category: 'infection', heritability: 'may_run_in_families' },
      /an infection or injury\) must have heritability "not_a_family_risk"/,
    ],
    [
      'an injury marked unclear',
      { category: 'injury', heritability: 'unclear' },
      /an infection or injury\) must have heritability "not_a_family_risk"/,
    ],
  ])('reports %s', (_label, overrides, expected) => {
    const problems = problemsFor(overrides);
    expect(problems.length).toBeGreaterThanOrEqual(1);
    expect(problems.some((message) => expected.test(message))).toBe(true);
  });

  it('names the entry by index and term in every message', () => {
    expect(problemsFor({ category: 'swelling' })).toEqual([
      'Entry 0 ("dropsy"): category "swelling" is not one of the 18 condition categories.',
    ]);
  });

  it('reports a normalized key shared by two entries, naming both', () => {
    const problems = validateGlossary([
      entry(),
      entry({ term: 'oedema', variants: ['Hydrops.'] }), // "Hydrops." normalizes to "hydrops", owned by entry 0
    ]);
    expect(problems).toEqual(['Entry 1 ("oedema"): key "hydrops" is already used by Entry 0 ("dropsy").']);
  });

  it('allows the same key twice inside one entry', () => {
    expect(validateGlossary([entry({ term: "bright's disease", variants: ['brights disease'] })])).toEqual([]);
  });

  it('reports every problem, not only the first', () => {
    expect(problemsFor({ term: '', category: 'swelling', heritability: 'yes', modernMeaning: [] })).toHaveLength(4);
  });

  it('never throws on odd input', () => {
    for (const data of [[null], [[]], [{ variants: null, source: [] }], [{ source: { year: {} } }]]) {
      expect(() => validateGlossary(data)).not.toThrow();
      expect(validateGlossary(data).length).toBeGreaterThan(0);
    }
  });

  it('knows exactly the four allowed source urls', () => {
    expect(ALLOWED_SOURCE_URLS).toEqual([
      'https://archive.org/details/dictionaryofmedi1903dung',
      'https://archive.org/details/medexdi00dung',
      'https://icd.who.int/browse10/2019/en',
      'https://www.myheritage.com/wiki/Understanding_archaic_medical_terms_for_genealogy_research',
    ]);
    expect(Object.isFrozen(ALLOWED_SOURCE_URLS)).toBe(true);
  });
});
