// Validates glossary data (the JSON file or any candidate). Never throws; returns one readable message per problem.
// This file deliberately does not import the JSON data, so `scripts/validate-glossary.mjs` can load it in plain Node.
import { CONDITION_CATEGORIES } from '../rules';
import { normalizeTerm } from './normalize';
import { ALLOWED_SOURCE_URLS } from './sources';

const HERITABILITIES: readonly string[] = ['may_run_in_families', 'unclear', 'not_a_family_risk'];
const NOT_INHERITED_CATEGORIES: readonly string[] = ['infection', 'injury'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

function describe(index: number, entry: unknown): string {
  const term = isRecord(entry) && typeof entry.term === 'string' ? entry.term : '';
  return term === '' ? `Entry ${index}` : `Entry ${index} (${JSON.stringify(term)})`;
}

function checkSource(source: unknown, problem: (message: string) => void): void {
  if (!isRecord(source)) {
    problem('source must be an object with title, author, year and url.');
    return;
  }
  for (const field of ['title', 'author', 'url'] as const) {
    if (!isNonEmptyString(source[field])) problem(`source.${field} is missing or empty.`);
  }
  if (source.year === undefined) problem('source.year is missing.');
  else if (typeof source.year !== 'number' || !Number.isInteger(source.year)) {
    problem(`source.year must be a whole number, not ${JSON.stringify(source.year)}.`);
  }
  if (isNonEmptyString(source.url) && !ALLOWED_SOURCE_URLS.includes(source.url)) {
    problem(`source.url ${JSON.stringify(source.url)} is not one of the ${ALLOWED_SOURCE_URLS.length} allowed sources.`);
  }
}

/** The texts whose normalized forms are an entry's keys (its term and its string variants). */
function keyTexts(entry: Record<string, unknown>): string[] {
  const texts: string[] = [];
  if (typeof entry.term === 'string') texts.push(entry.term);
  if (Array.isArray(entry.variants)) {
    for (const variant of entry.variants) if (typeof variant === 'string') texts.push(variant);
  }
  return texts;
}

export function validateGlossary(data: unknown): string[] {
  if (!Array.isArray(data)) return ['The glossary must be a JSON array of entries.'];

  const problems: string[] = [];
  const keyOwner = new Map<string, number>();

  data.forEach((entry: unknown, index: number) => {
    const label = describe(index, entry);
    const problem = (message: string): void => {
      problems.push(`${label}: ${message}`);
    };

    if (!isRecord(entry)) {
      problem('must be an object.');
      return;
    }

    if (!isNonEmptyString(entry.term)) problem('term is missing or empty.');

    if (!Array.isArray(entry.variants) || !entry.variants.every((variant) => typeof variant === 'string')) {
      problem('variants must be an array of strings.');
    }

    for (const text of keyTexts(entry)) {
      if (text.trim() !== '' && normalizeTerm(text) === '') {
        problem(`${JSON.stringify(text)} normalizes to nothing, so it can never be looked up.`);
      }
    }

    if (
      !Array.isArray(entry.modernMeaning) ||
      entry.modernMeaning.length === 0 ||
      !entry.modernMeaning.every(isNonEmptyString)
    ) {
      problem('modernMeaning must be a non-empty array of non-empty strings.');
    }

    if (typeof entry.category !== 'string' || !(CONDITION_CATEGORIES as readonly string[]).includes(entry.category)) {
      problem(
        `category ${JSON.stringify(entry.category)} is not one of the ${CONDITION_CATEGORIES.length} condition categories.`,
      );
    }

    if (typeof entry.heritability !== 'string' || !HERITABILITIES.includes(entry.heritability)) {
      problem(`heritability ${JSON.stringify(entry.heritability)} must be one of ${HERITABILITIES.join(', ')}.`);
    }

    checkSource(entry.source, problem);

    if (entry.notes !== undefined && typeof entry.notes !== 'string') problem('notes must be a string when present.');

    if (
      typeof entry.category === 'string' &&
      NOT_INHERITED_CATEGORIES.includes(entry.category) &&
      entry.heritability !== 'not_a_family_risk'
    ) {
      problem(`category "${entry.category}" (an infection or injury) must have heritability "not_a_family_risk".`);
    }

    // A key may belong to only one entry (repeats inside the same entry are harmless).
    for (const key of new Set(keyTexts(entry).map(normalizeTerm))) {
      if (key === '') continue;
      const owner = keyOwner.get(key);
      if (owner === undefined) keyOwner.set(key, index);
      else problem(`key ${JSON.stringify(key)} is already used by ${describe(owner, data[owner])}.`);
    }
  });

  return problems;
}
