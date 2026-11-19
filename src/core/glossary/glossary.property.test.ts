// Property-based tests for the glossary (design.md, "Correctness Properties" P1–P7).
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { findTermsInText, getGlossary, lookupTerm, normalizeTerm, validateGlossary } from './index';
import type { GlossaryEntry } from './index';

// ---------------------------------------------------------------------------
// Data-derived helpers (independent of lookup.ts)
// ---------------------------------------------------------------------------

const glossary = getGlossary();
const keyTexts = glossary.flatMap((entry) => [entry.term, ...entry.variants].map((text) => ({ entry, text })));
const keyOwner = new Map<string, GlossaryEntry>(keyTexts.map(({ entry, text }) => [normalizeTerm(text), entry]));
const allKeys = [...keyOwner.keys()];
const keyTokens = new Set(allKeys.flatMap((key) => key.split(' ')));

/** Plain dynamic-programming Levenshtein distance over code points (deliberately not the module's version). */
function distance(a: string, b: string): number {
  const s = Array.from(a);
  const t = Array.from(b);
  let previous = Array.from({ length: t.length + 1 }, (_, j) => j);
  for (let i = 1; i <= s.length; i++) {
    const current = [i];
    for (let j = 1; j <= t.length; j++) {
      current[j] = Math.min(
        previous[j]! + 1,
        current[j - 1]! + 1,
        previous[j - 1]! + (s[i - 1] === t[j - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[t.length]!;
}

/** The contract's fuzzy limit for normalized text (0 = no fuzzy matching). */
function limitFor(normalized: string): number {
  const length = Array.from(normalized).length;
  return length >= 12 ? 2 : length >= 6 ? 1 : 0;
}

// ---------------------------------------------------------------------------
// Generators
// ---------------------------------------------------------------------------

const loneSurrogateArb = fc.integer({ min: 0xd800, max: 0xdfff }).map((code) => String.fromCharCode(code));

/** Any string: ASCII, full Unicode, composed graphemes, lone surrogates and some tricky constants. */
const anyStringArb: fc.Arbitrary<string> = fc.oneof(
  fc.string(),
  fc.string({ unit: 'binary' }),
  fc.string({ unit: 'grapheme-composite' }),
  fc.string({ unit: fc.oneof(fc.string({ minLength: 1, maxLength: 1 }), loneSurrogateArb) }),
  fc.constantFrom('', ' ', 'the a an', 'Ca. T.B.', 'İSTANBUL', 'ǅungla', 'Ångström’s', 'ﬁbrosis', '½ ²', '\u0301e'),
);

/** One term or variant of one entry, as written in the data. */
const keyTextArb = fc.constantFrom(...keyTexts);

interface Style {
  upper: boolean;
  curlyApostrophe: boolean;
  hyphens: boolean;
  padding: string;
  article: string;
  trailing: string;
}

/** Restyles that never change the normalized form. */
const styleArb: fc.Arbitrary<Style> = fc.record({
  upper: fc.boolean(),
  curlyApostrophe: fc.boolean(),
  hyphens: fc.boolean(),
  padding: fc.constantFrom('', ' ', '  \t'),
  article: fc.constantFrom('', 'the ', 'The ', 'a ', 'An '),
  trailing: fc.constantFrom('', '.', ',', ';', ':', '!'),
});

function restyle(text: string, style: Style): string {
  let out = text;
  if (style.curlyApostrophe) out = out.replace(/'/g, '’');
  if (style.hyphens) out = out.replace(/ /g, '-');
  if (style.upper) out = out.toUpperCase();
  return `${style.padding}${style.article}${out}${style.trailing}${style.padding}`;
}

/** A real key with one or two random single-letter edits. */
const editedKeyArb: fc.Arbitrary<string> = fc
  .record({
    key: fc.constantFrom(...allKeys),
    edits: fc.array(
      fc.record({
        kind: fc.constantFrom('insert', 'delete', 'substitute'),
        at: fc.nat(),
        letter: fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz'),
      }),
      { minLength: 1, maxLength: 2 },
    ),
  })
  .map(({ key, edits }) => {
    const chars = Array.from(key);
    for (const { kind, at, letter } of edits) {
      if (kind === 'insert') chars.splice(at % (chars.length + 1), 0, letter);
      else if (chars.length > 0 && kind === 'delete') chars.splice(at % chars.length, 1);
      else if (chars.length > 0) chars[at % chars.length] = letter;
    }
    return chars.join('');
  });

/**
 * Strings that are within the fuzzy limit of keys of two different entries (for example "araemia": 1 edit from
 * "uraemia" and from "anaemia"). The lookup must answer 'unknown' for them, so they are fed to P6.
 */
const nearCollisions: readonly string[] = (() => {
  const found = new Set<string>();
  for (let i = 0; i < allKeys.length; i++) {
    for (let j = i + 1; j < allKeys.length; j++) {
      const a = allKeys[i]!;
      const b = allKeys[j]!;
      if (keyOwner.get(a) === keyOwner.get(b) || Math.abs(a.length - b.length) > 4 || distance(a, b) > 4) continue;
      const letters = [...new Set(Array.from(b))];
      const chars = Array.from(a);
      const neighbours: string[] = [];
      for (let at = 0; at <= chars.length; at++) {
        if (at < chars.length) neighbours.push([...chars.slice(0, at), ...chars.slice(at + 1)].join(''));
        for (const letter of letters) {
          neighbours.push([...chars.slice(0, at), letter, ...chars.slice(at)].join(''));
          if (at < chars.length) neighbours.push([...chars.slice(0, at), letter, ...chars.slice(at + 1)].join(''));
        }
      }
      for (const candidate of neighbours) {
        if (keyOwner.has(candidate)) continue; // a real key is an exact match, not a fuzzy one
        const limit = limitFor(candidate);
        if (limit > 0 && distance(candidate, a) <= limit && distance(candidate, b) <= limit) found.add(candidate);
      }
    }
  }
  return [...found].sort();
})();

/** Words that are not part of any key, used to separate terms in generated text. */
const FILLER = ['xq', 'zzv', 'qwk', '2', '37', 'yrs', 'mos', 'contributory'].filter((word) => !keyTokens.has(word));

// ---------------------------------------------------------------------------
// Properties
// ---------------------------------------------------------------------------

describe('archaic-glossary correctness properties', () => {
  it('P1 normalizeTerm is idempotent and yields only letters, digits and single spaces — Req 2.1, 2.3', () => {
    fc.assert(
      fc.property(fc.oneof(anyStringArb, keyTextArb.map(({ text }) => text)), (text) => {
        const once = normalizeTerm(text);
        expect(normalizeTerm(once)).toBe(once);
        expect(once).toMatch(/^(?:[\p{L}\p{N}]+(?: [\p{L}\p{N}]+)*)?$/u);
        for (const token of once === '' ? [] : once.split(' ')) {
          expect(['the', 'a', 'an', 'ca', 'tb']).not.toContain(token);
        }
      }),
      { numRuns: 500 },
    );
  });

  it('P2 every term and variant (in any style) looks up exact to its own entry — Req 3.2, 3.3, 1.9', () => {
    // Exhaustively for every key text as written…
    for (const { entry, text } of keyTexts) {
      const result = lookupTerm(text);
      expect([text, result.status, result.entry?.term]).toEqual([text, 'exact', entry.term]);
      expect(result.matchedText).toBe(normalizeTerm(text));
    }
    // …and for random restyles that normalize to the same key.
    fc.assert(
      fc.property(keyTextArb, styleArb, ({ entry, text }, style) => {
        const styled = restyle(text, style);
        expect(normalizeTerm(styled)).toBe(normalizeTerm(text));
        const result = lookupTerm(styled);
        expect(result.status).toBe('exact');
        expect(result.entry).toBe(entry);
      }),
    );
  });

  it('P3 strings whose normalized form is not a key never return exact — Req 4.5', () => {
    fc.assert(
      fc.property(fc.oneof(anyStringArb, editedKeyArb), (text) => {
        fc.pre(!keyOwner.has(normalizeTerm(text)));
        expect(lookupTerm(text).status).not.toBe('exact');
      }),
      { numRuns: 500 },
    );
  });

  it('P4 findTermsInText matches never overlap and appear in text order — Req 5.1–5.4', () => {
    const pieceArb = fc.oneof(
      keyTextArb.map(({ text }) => text),
      fc.constantFrom(...FILLER, ',', '.', ' - '),
      anyStringArb,
    );
    fc.assert(
      fc.property(fc.array(pieceArb, { maxLength: 12 }), (pieces) => {
        const text = pieces.join(' ');
        const tokens = normalizeTerm(text) === '' ? [] : normalizeTerm(text).split(' ');
        let cursor = 0;
        for (const result of findTermsInText(text)) {
          expect(result.status).toBe('exact');
          const matched = result.matchedText ?? '';
          expect(keyOwner.get(matched)).toBe(result.entry);
          // Re-locate the match at or after the end of the previous one.
          const width = matched.split(' ').length;
          let at = cursor;
          while (at + width <= tokens.length && tokens.slice(at, at + width).join(' ') !== matched) at++;
          expect(at + width).toBeLessThanOrEqual(tokens.length);
          cursor = at + width;
        }
      }),
      { numRuns: 300 },
    );
  });

  it('P4b terms separated by filler words are all found, in order — Req 5.2, 5.4', () => {
    fc.assert(
      fc.property(fc.array(fc.tuple(keyTextArb, fc.constantFrom(...FILLER)), { maxLength: 6 }), (parts) => {
        const text = parts.map(([{ text: term }, filler]) => `${filler} ${term}`).join(', ');
        expect(findTermsInText(text).map((result) => result.matchedText)).toEqual(
          parts.map(([{ text: term }]) => normalizeTerm(term)),
        );
      }),
    );
  });

  it('P5 lookups never throw and always return a well-formed result — Req 2.4, 4.6, 5.6', () => {
    fc.assert(
      fc.property(anyStringArb, (text) => {
        expect(() => normalizeTerm(text)).not.toThrow();
        expect(() => findTermsInText(text)).not.toThrow();
        const result = lookupTerm(text);
        expect(['exact', 'fuzzy', 'unknown']).toContain(result.status);
        expect(result.entry !== undefined).toBe(result.status !== 'unknown');
        expect(result.matchedText !== undefined).toBe(result.status !== 'unknown');
      }),
      { numRuns: 500 },
    );
  });

  it('P6 fuzzy matches stay within the contract limits and are never ambiguous — Req 4.1–4.4', () => {
    expect(nearCollisions.length).toBeGreaterThan(0); // the data has such cases, so ambiguity is really tested
    for (const text of nearCollisions) expect([text, lookupTerm(text).status]).toEqual([text, 'unknown']);

    let fuzzyHits = 0;
    const inputArb = fc.oneof(
      { weight: 4, arbitrary: editedKeyArb },
      { weight: 2, arbitrary: fc.constantFrom(...nearCollisions) },
      { weight: 1, arbitrary: anyStringArb },
    );
    fc.assert(
      fc.property(inputArb, (text) => {
        const result = lookupTerm(text);
        if (result.status !== 'fuzzy') return;
        fuzzyHits++;
        const normalized = normalizeTerm(text);
        const limit = limitFor(normalized);
        expect(limit).toBeGreaterThan(0);
        expect(keyOwner.get(result.matchedText ?? '')).toBe(result.entry);
        expect(distance(normalized, result.matchedText ?? '')).toBeLessThanOrEqual(limit);
        for (const key of allKeys) {
          if (keyOwner.get(key) !== result.entry) expect(distance(normalized, key)).toBeGreaterThan(limit);
        }
      }),
      { numRuns: 250 },
    );
    expect(fuzzyHits).toBeGreaterThan(20); // the generator really exercises fuzzy matching
  });

  it('P7 the validator reports every injected problem and never changes its input — Req 6.1–6.10', () => {
    type Corruption = (entry: Record<string, any>, other: Record<string, any>) => void;
    const corruptions: Record<string, Corruption> = {
      'empty term': (e) => (e.term = ''),
      'variants not an array': (e) => (e.variants = 'hydrops'),
      'empty modernMeaning': (e) => (e.modernMeaning = []),
      'unknown category': (e) => (e.category = 'swelling'),
      'unknown heritability': (e) => (e.heritability = 'sometimes'),
      'missing source title': (e) => delete e.source.title,
      'missing source author': (e) => delete e.source.author,
      'missing source year': (e) => delete e.source.year,
      'missing source url': (e) => delete e.source.url,
      'non-integer year': (e) => (e.source.year = 1903.5),
      'url not allowed': (e) => (e.source.url = 'https://example.com/glossary'),
      'key used by another entry': (e, other) => (e.variants = [...e.variants, other.term]),
      'infection that may run in families': (e) => {
        e.category = 'infection';
        e.heritability = 'unclear';
      },
    };
    expect(validateGlossary(glossary)).toEqual([]);
    fc.assert(
      fc.property(
        fc.nat({ max: glossary.length - 1 }),
        fc.nat({ max: glossary.length - 2 }),
        fc.constantFrom(...Object.keys(corruptions)),
        (index, otherOffset, name) => {
          const copy = structuredClone(glossary) as unknown as Array<Record<string, any>>;
          const otherIndex = (index + 1 + otherOffset) % glossary.length;
          corruptions[name]!(copy[index]!, copy[otherIndex]!);
          const snapshot = structuredClone(copy);
          const problems = validateGlossary(copy);
          expect([name, problems.length > 0]).toEqual([name, true]);
          expect(copy).toEqual(snapshot);
        },
      ),
      { numRuns: 150 },
    );
    expect(validateGlossary(getGlossary())).toEqual([]);
  });
});
