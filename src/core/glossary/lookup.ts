// Exact and (tightly limited) fuzzy lookup of one term, and longest-match scanning of free text.
// Never guesses: anything outside the contract's fuzzy limits, or matching more than one entry, is 'unknown'.
import { getGlossary } from './data';
import { levenshtein } from './levenshtein';
import { normalizeTerm, tokensOf } from './normalize';
import type { GlossaryEntry, LookupResult } from './types';

/** Fuzzy matching needs at least this many characters (distance ≤ 1)… */
export const FUZZY_MIN_LENGTH = 6;
/** …and allows distance ≤ 2 from this many characters. */
export const FUZZY_LONG_LENGTH = 12;

interface GlossaryIndex {
  keyToEntry: ReadonlyMap<string, GlossaryEntry>;
  /** Every key once, in data order (each entry's term, then its variants): the fuzzy tie-break order. */
  keyOrder: readonly string[];
  /** First token → keys (as token arrays) starting with it, longest first. */
  keysByFirstToken: ReadonlyMap<string, readonly (readonly string[])[]>;
}

let cachedIndex: GlossaryIndex | undefined;

function buildIndex(entries: readonly GlossaryEntry[]): GlossaryIndex {
  const keyToEntry = new Map<string, GlossaryEntry>();
  const keyOrder: string[] = [];
  for (const entry of entries) {
    for (const text of [entry.term, ...entry.variants]) {
      const key = normalizeTerm(text);
      if (key === '' || keyToEntry.has(key)) continue; // validated data never shares keys between entries
      keyToEntry.set(key, entry);
      keyOrder.push(key);
    }
  }

  const keysByFirstToken = new Map<string, string[][]>();
  for (const key of keyOrder) {
    const tokens = key.split(' ');
    const first = tokens[0] as string;
    const list = keysByFirstToken.get(first);
    if (list === undefined) keysByFirstToken.set(first, [tokens]);
    else list.push(tokens);
  }
  for (const list of keysByFirstToken.values()) list.sort((a, b) => b.length - a.length);

  return { keyToEntry, keyOrder, keysByFirstToken };
}

function index(): GlossaryIndex {
  cachedIndex ??= buildIndex(getGlossary());
  return cachedIndex;
}

const UNKNOWN: LookupResult = Object.freeze({ status: 'unknown' });

function unknown(): LookupResult {
  return { ...UNKNOWN };
}

/** Maximum fuzzy distance for normalized text of this many characters (0 = no fuzzy matching). */
export function fuzzyLimit(characters: number): number {
  if (characters >= FUZZY_LONG_LENGTH) return 2;
  if (characters >= FUZZY_MIN_LENGTH) return 1;
  return 0;
}

export function lookupTerm(text: string): LookupResult {
  const normalized = normalizeTerm(text);
  if (normalized === '') return unknown();

  const { keyToEntry, keyOrder } = index();
  const exact = keyToEntry.get(normalized);
  if (exact !== undefined) return { status: 'exact', entry: exact, matchedText: normalized };

  const max = fuzzyLimit(Array.from(normalized).length);
  if (max === 0) return unknown();

  let closest: { key: string; distance: number } | undefined;
  const entries = new Set<GlossaryEntry>();
  for (const key of keyOrder) {
    const distance = levenshtein(normalized, key, max);
    if (distance > max) continue;
    entries.add(keyToEntry.get(key) as GlossaryEntry);
    if (closest === undefined || distance < closest.distance) closest = { key, distance };
  }
  if (closest === undefined || entries.size !== 1) return unknown();
  return { status: 'fuzzy', entry: keyToEntry.get(closest.key) as GlossaryEntry, matchedText: closest.key };
}

export function findTermsInText(text: string): LookupResult[] {
  const tokens = tokensOf(text);
  const { keyToEntry, keysByFirstToken } = index();
  const results: LookupResult[] = [];

  let position = 0;
  while (position < tokens.length) {
    const candidates = keysByFirstToken.get(tokens[position] as string) ?? [];
    const match = candidates.find((keyTokens) =>
      keyTokens.every((token, offset) => tokens[position + offset] === token),
    );
    if (match === undefined) {
      position += 1;
      continue;
    }
    const key = match.join(' ');
    results.push({ status: 'exact', entry: keyToEntry.get(key) as GlossaryEntry, matchedText: key });
    position += match.length;
  }
  return results;
}
