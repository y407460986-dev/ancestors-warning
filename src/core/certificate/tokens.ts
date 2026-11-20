// Tokens of OCR lines with proportional boxes, label normalization and a bounded edit distance (Step 05b rules 1–5).
import { centreY, polyToBox } from './geometry';
import type { Box, OcrLine } from './types';

const DIACRITICS = /\p{M}/gu;
const NOT_LABEL_CHARACTER = /[^A-Z0-9]/g;

/** NFD, drop diacritics, upper-case, keep only A–Z and 0–9: "FATHER'S" → "FATHERS", "(State" → "STATE", "*" → "". */
export function normalizeLabelToken(token: string): string {
  return token.normalize('NFD').replace(DIACRITICS, '').toUpperCase().replace(NOT_LABEL_CHARACTER, '');
}

export interface Token {
  /** Index of the token's line in the input. */
  readonly line: number;
  /** Position of the token among all tokens of its line. */
  readonly pos: number;
  readonly text: string;
  readonly norm: string;
  readonly x0: number;
  readonly x1: number;
  readonly y: number;
  readonly h: number;
}

export interface LineInfo {
  readonly index: number;
  /** The OCR text, unchanged. */
  readonly text: string;
  readonly box: Box;
  readonly cy: number;
  readonly score: number;
  /** Rule 2: a tall, narrow line (sideways margin text). It has no tokens and takes no part in field locating. */
  readonly sideways: boolean;
  readonly tokens: readonly Token[];
  /** Tokens whose normalized form is not "" (the non-empty tokens phrase matching sees), in order. */
  readonly words: readonly Token[];
}

const WHITESPACE = /\s/g;
const WORD = /\S+/g;
/** Rule 3.2: a run of "." and "," with a letter or digit directly before and after it; the word splits after it. */
const PUNCTUATION_RUN = /(?<=[A-Za-z0-9])[.,]+(?=[A-Za-z0-9])/g;
/** Rule 3.3: 1–2 digits glued to a capital letter and at least two more letters or apostrophes ("3SEX"). */
const GLUED_ITEM_NUMBER = /^(\d{1,2})[A-Z][A-Za-z'’]{2,}$/;

/** Rule 2: box h > 1.5·w and at least 3 non-whitespace characters (counted in UTF-16 code units, decision E2). */
export function isSideways(box: Box, text: string): boolean {
  return box.h > 1.5 * box.w && text.replace(WHITESPACE, '').length >= 3;
}

/** Rule 3.2–3.3: the [start, end) offsets of the pieces of one whitespace-free word. */
export function splitWord(word: string): Array<[number, number]> {
  const cuts: number[] = [];
  for (const match of word.matchAll(PUNCTUATION_RUN)) cuts.push((match.index as number) + match[0].length);
  const pieces: Array<[number, number]> = [];
  let start = 0;
  for (const cut of [...cuts, word.length]) {
    if (cut <= start) continue;
    const glued = GLUED_ITEM_NUMBER.exec(word.slice(start, cut));
    if (glued !== null) {
      const digits = (glued[1] as string).length;
      pieces.push([start, start + digits], [start + digits, cut]);
    } else {
      pieces.push([start, cut]);
    }
    start = cut;
  }
  return pieces;
}

/**
 * Rules 2–3: the line's box, centre and tokens. A token covering characters [a, b) of a text of length L gets
 * x0 = x + w·a/L, x1 = x + w·b/L and the line's y and h. Sideways lines get no tokens.
 */
export function lineInfo(line: OcrLine, index: number): LineInfo {
  const box = polyToBox(line.poly);
  const text = line.text;
  const sideways = isSideways(box, text);
  const length = text.length;
  const tokens: Token[] = [];
  if (!sideways) {
    for (const match of text.matchAll(WORD)) {
      const offset = match.index as number;
      for (const [start, end] of splitWord(match[0])) {
        const a = offset + start;
        const b = offset + end;
        const piece = text.slice(a, b);
        tokens.push({
          line: index,
          pos: tokens.length,
          text: piece,
          norm: normalizeLabelToken(piece),
          x0: box.x + (box.w * a) / length,
          x1: box.x + (box.w * b) / length,
          y: box.y,
          h: box.h,
        });
      }
    }
  }
  return {
    index,
    text,
    box,
    cy: centreY(box),
    // A missing or non-numeric score can only make a field less trusted, never more.
    score: Number.isFinite(line.score) ? line.score : 0,
    sideways,
    tokens,
    words: tokens.filter((token) => token.norm !== ''),
  };
}

export function tokenBox(token: Token): Box {
  return { x: token.x0, y: token.y, w: token.x1 - token.x0, h: token.h };
}

/**
 * Rule 4: the lower median (sorted ascending, element ⌊(n−1)/2⌋) of the heights h > 0 of the lines that are not
 * sideways and have at least one token; +∞ when there are none.
 */
export function pageLineHeight(lines: readonly LineInfo[]): number {
  const heights = lines
    .filter((line) => !line.sideways && line.tokens.length > 0 && line.box.h > 0)
    .map((line) => line.box.h)
    .sort((a, b) => a - b);
  return heights.length === 0 ? Infinity : (heights[Math.floor((heights.length - 1) / 2)] as number);
}

/** Levenshtein distance between a and b, or max + 1 as soon as it must exceed max. */
export function boundedLevenshtein(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    let rowMinimum = i;
    for (let j = 1; j <= b.length; j++) {
      const value = Math.min(
        (previous[j] as number) + 1,
        (current[j - 1] as number) + 1,
        (previous[j - 1] as number) + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      current.push(value);
      if (value < rowMinimum) rowMinimum = value;
    }
    if (rowMinimum > max) return max + 1;
    previous = current;
  }
  return Math.min(previous[b.length] as number, max + 1);
}

/**
 * Rule 5: a phrase word W matches a normalized token T when T === W, or when W has at least `minFuzzyLength`
 * letters (5; 6 for a one-word STOP_LABELS phrase) and their distance is ≤ 1.
 */
export function wordMatches(phraseWord: string, token: string, minFuzzyLength = 5): boolean {
  if (token === phraseWord) return true;
  return phraseWord.length >= minFuzzyLength && boundedLevenshtein(token, phraseWord, 1) <= 1;
}
