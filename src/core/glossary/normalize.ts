// One normalizer for keys, lookups and text scanning (Step 04 contract, "Normalization"). Pure string work: never throws.

const DIACRITICS = /\p{M}/gu;
const APOSTROPHES_AND_PERIODS = /['’.]/g;
const NOT_LETTER_OR_DIGIT = /[^\p{L}\p{N}]/gu;
const DROPPED_TOKENS: ReadonlySet<string> = new Set(['the', 'a', 'an']);
const EXPANSIONS: ReadonlyMap<string, string> = new Map([
  ['ca', 'carcinoma'],
  ['tb', 'tuberculosis'],
]);

/** The normalized tokens of `text` (see normalizeTerm). */
export function tokensOf(text: string): string[] {
  return text
    .normalize('NFD') // 1. Unicode NFD and drop diacritics
    .replace(DIACRITICS, '')
    .toLowerCase() // 2. lower-case
    .replace(APOSTROPHES_AND_PERIODS, '') // 3. delete apostrophes (' and ’) and periods
    .replace(NOT_LETTER_OR_DIGIT, ' ') // 4. every other non-letter, non-digit → space
    .split(/\s+/) // 5. split on whitespace
    .filter((token) => token !== '' && !DROPPED_TOKENS.has(token)) // 6. drop "the", "a", "an"
    .map((token) => EXPANSIONS.get(token) ?? token); // 7. expand "ca", "tb"
}

/**
 * Normalizes a term or text: "Bright’s Disease" → "brights disease", "Carcinoma of the Colon." → "carcinoma of colon",
 * "Ca. of rectum" → "carcinoma of rectum", "T.B." → "tuberculosis".
 */
export function normalizeTerm(text: string): string {
  return tokensOf(text).join(' '); // 8. join with single spaces
}
