import { describe, expect, it } from 'vitest';
import { BANNED_PHRASES } from '../rules';
import { ALLOWED_SOURCE_URLS, getGlossary, validateGlossary } from './index';
import { ALLOWED_SOURCES, ICD10_2019 } from './sources';

const glossary = getGlossary();

describe('glossary data (src/data/archaic-terms.json)', () => {
  it('has at least 80 entries', () => {
    expect(glossary.length).toBeGreaterThanOrEqual(80);
  });

  it('passes the validator', () => {
    expect(validateGlossary(glossary)).toEqual([]);
  });

  it('is deeply frozen', () => {
    expect(Object.isFrozen(glossary)).toBe(true);
    const first = glossary[0];
    expect(first && Object.isFrozen(first) && Object.isFrozen(first.variants) && Object.isFrozen(first.source)).toBe(true);
    expect(() => {
      (first as { term: string }).term = 'changed';
    }).toThrow(TypeError);
  });

  it('cites each source with the exact title, author and year of its url', () => {
    for (const entry of glossary) {
      const source = ALLOWED_SOURCES.find((allowed) => allowed.url === entry.source.url);
      expect([entry.term, entry.source]).toEqual([entry.term, source]);
      expect(ALLOWED_SOURCE_URLS).toContain(entry.source.url);
    }
  });

  it('names the ICD-10 code in the notes of every ICD-10-cited entry', () => {
    for (const entry of glossary.filter((e) => e.source.url === ICD10_2019.url)) {
      expect([entry.term, entry.notes]).toEqual([entry.term, expect.stringMatching(/ICD-10 [A-Z]\d{2}/)]);
    }
  });

  it('uses no banned phrase in modern meanings or notes', () => {
    for (const entry of glossary) {
      const texts = [...entry.modernMeaning, entry.notes ?? ''].map((text) => text.toLowerCase());
      const found = BANNED_PHRASES.filter((phrase) => texts.some((text) => text.includes(phrase)));
      expect([entry.term, found]).toEqual([entry.term, []]);
    }
  });

  it('marks exactly the infections and injuries as not a family risk', () => {
    for (const entry of glossary) {
      const isInfectionOrInjury = entry.category === 'infection' || entry.category === 'injury';
      expect([entry.term, entry.heritability === 'not_a_family_risk']).toEqual([entry.term, isInfectionOrInjury]);
    }
  });

  it('writes every term in lower case without extra spaces', () => {
    for (const entry of glossary) expect(entry.term).toBe(entry.term.toLowerCase().trim());
  });
});
