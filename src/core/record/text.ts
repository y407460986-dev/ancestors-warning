// Small string helpers of the family record. Pure; none of them throws, whatever it is given.

const WHITESPACE_RUN = /\s+/g;
const COMBINING_MARKS = /\p{M}/gu;
const IGNORED_PUNCTUATION = /[.,'"-]/g;
const NOT_A_TO_Z = /[^a-z]/g;

/** R9 `clean(s)`: trimmed, with every run of whitespace turned into one space. A non-string gives ''. */
export function clean(text: string): string {
  return typeof text === 'string' ? text.trim().replace(WHITESPACE_RUN, ' ') : '';
}

/**
 * The family-graph name normalization (G6): lower-case, Unicode diacritics removed, the characters . , ' " -
 * removed, whitespace collapsed and trimmed. The graph's own copy is internal, so it is re-stated here unchanged.
 */
export function normalizeName(text: string): string {
  if (typeof text !== 'string') return '';
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(COMBINING_MARKS, '')
    .replace(IGNORED_PUNCTUATION, '')
    .replace(WHITESPACE_RUN, ' ')
    .trim();
}

/** R8: the text lower-cased, keeping only the letters a–z. A non-string gives ''. */
export function lettersOnly(text: string): string {
  return typeof text === 'string' ? text.toLowerCase().replace(NOT_A_TO_Z, '') : '';
}

/** Levenshtein edit distance, counted in code points. */
export function levenshtein(a: string, b: string): number {
  const s = Array.from(a);
  const t = Array.from(b);
  let previous = Array.from({ length: t.length + 1 }, (_, j) => j);
  for (let i = 1; i <= s.length; i++) {
    const current = [i];
    for (let j = 1; j <= t.length; j++) {
      const substitution = (previous[j - 1] as number) + (s[i - 1] === t[j - 1] ? 0 : 1);
      const deletion = (previous[j] as number) + 1;
      const insertion = (current[j - 1] as number) + 1;
      current.push(Math.min(substitution, deletion, insertion));
    }
    previous = current;
  }
  return previous[t.length] as number;
}

/** Plain UTF-16 code-unit order, independent of locale. */
export function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** A non-null, non-array object. */
export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** True when `value` has exactly these own keys (in any order). */
export function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const own = Object.keys(value);
  return own.length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}
