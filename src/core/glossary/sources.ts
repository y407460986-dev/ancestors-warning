// The only sources a glossary entry may cite (all verified on 2026-11-19, Step 04 contract).
import type { GlossarySource } from './types';

export const DUNGLISON_1903: Readonly<GlossarySource> = Object.freeze({
  title: 'A Dictionary of Medical Science (23rd edition)',
  author: 'Robley Dunglison; revised by Thomas L. Stedman',
  year: 1903,
  url: 'https://archive.org/details/dictionaryofmedi1903dung',
});

export const DUNGLISON_1874: Readonly<GlossarySource> = Object.freeze({
  title: 'Medical Lexicon: A Dictionary of Medical Science',
  author: 'Robley Dunglison',
  year: 1874,
  url: 'https://archive.org/details/medexdi00dung',
});

export const ICD10_2019: Readonly<GlossarySource> = Object.freeze({
  title: 'International Statistical Classification of Diseases and Related Health Problems, 10th Revision (ICD-10), Version 2019',
  author: 'World Health Organization',
  year: 2019,
  url: 'https://icd.who.int/browse10/2019/en',
});

export const MYHERITAGE_2024: Readonly<GlossarySource> = Object.freeze({
  title: 'Understanding archaic medical terms for genealogy research',
  author: 'MyHeritage',
  year: 2024,
  url: 'https://www.myheritage.com/wiki/Understanding_archaic_medical_terms_for_genealogy_research',
});

/** The four allowed sources, in the contract's order. */
export const ALLOWED_SOURCES: readonly Readonly<GlossarySource>[] = Object.freeze([
  DUNGLISON_1903,
  DUNGLISON_1874,
  ICD10_2019,
  MYHERITAGE_2024,
]);

/** Exactly the four allowed source urls. */
export const ALLOWED_SOURCE_URLS: readonly string[] = Object.freeze(ALLOWED_SOURCES.map((source) => source.url));

/** Urls of the two Dunglison dictionaries (entries citing them must appear in the 1903 full text). */
export const DUNGLISON_URLS: readonly string[] = Object.freeze([DUNGLISON_1903.url, DUNGLISON_1874.url]);
