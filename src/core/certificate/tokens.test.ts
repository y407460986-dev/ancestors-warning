// Step 05b rules 1–5: boxes, sideways lines, tokens, page line height, word matching.
import { describe, expect, it } from 'vitest';
import { locateFields, normalizeLabelToken } from './index';
import { boundedLevenshtein, isSideways, lineInfo, pageLineHeight, splitWord, wordMatches } from './tokens';
import { hand, line, matchedPhrases } from './test-fixtures';

describe('normalizeLabelToken (unchanged)', () => {
  it.each([
    ["FATHER'S", 'FATHERS'],
    ['(State', 'STATE'],
    ['*', ''],
    ['Death*', 'DEATH'],
    ['12.', '12'],
    ['Maidén', 'MAIDEN'],
    ['country)', 'COUNTRY'],
    ['—', ''],
  ])('%j → %j', (token, expected) => {
    expect(normalizeLabelToken(token)).toBe(expected);
  });
});

describe('rule 1: boxes', () => {
  it('uses the axis-aligned box of the polygon and cy = y + h/2', () => {
    const info = lineInfo({ poly: [[10, 20], [110, 18], [112, 45], [9, 47]], text: 'SEX', score: 1 }, 0);
    expect(info.box).toEqual({ x: 9, y: 18, w: 103, h: 29 });
    expect(info.cy).toBe(32.5);
  });
});

describe('rule 2: sideways lines', () => {
  it('is sideways when h > 1.5·w and the text has at least 3 non-whitespace characters', () => {
    expect(isSideways({ x: 0, y: 0, w: 20, h: 31 }, 'AGE')).toBe(true);
    expect(isSideways({ x: 0, y: 0, w: 20, h: 30 }, 'AGE')).toBe(false); // h = 1.5·w exactly
    expect(isSideways({ x: 0, y: 0, w: 20, h: 300 }, 'AB')).toBe(false); // 2 characters
    expect(isSideways({ x: 0, y: 0, w: 20, h: 300 }, ' A B C ')).toBe(true); // spaces do not count
    expect(isSideways({ x: 0, y: 0, w: 0, h: 0 }, 'AGE')).toBe(false);
  });

  it('gives a sideways line no tokens', () => {
    const info = lineInfo(line('FATHER', 0, 0, { w: 40, h: 400 }), 0);
    expect(info.sideways).toBe(true);
    expect(info.tokens).toEqual([]);
  });

  it('never uses a sideways line as a label or a value', () => {
    // "AGE" printed sideways in the margin, as OCR read it on the 1906 Lindauer form.
    expect(locateFields([line('AGE', 50, 100, { w: 36, h: 107 }), hand('64', 100, 120)]).age.labelBox).toBeUndefined();
    const fields = locateFields([line('SEX', 100, 100), line('Male', 200, 60, { w: 40, h: 300 }), hand('Female', 200, 95)]);
    expect(fields.sex.text).toBe('Female');
    expect(fields.sex.lineIndexes).toEqual([2]);
  });

  it('does not count a sideways line in the page line height', () => {
    const lines = [line('A', 0, 0, { h: 20 }), line('ABCDEF', 0, 100, { w: 10, h: 500 })].map(lineInfo);
    expect(pageLineHeight(lines)).toBe(20);
  });
});

describe('rule 3: tokens', () => {
  it('splits a word after a run of "." or "," with a letter or digit on both sides', () => {
    const texts = (word: string) => splitWord(word).map(([a, b]) => word.slice(a, b));
    expect(texts('7.AGE')).toEqual(['7.', 'AGE']);
    expect(texts('Oct.12,1855')).toEqual(['Oct.', '12,', '1855']);
    expect(texts('DEATH.AP')).toEqual(['DEATH.', 'AP']);
    expect(texts('..190..')).toEqual(['..190..']);
    expect(texts('a,.,b')).toEqual(['a,.,', 'b']);
    expect(texts('Mary.')).toEqual(['Mary.']);
    expect(texts('(a).Name')).toEqual(['(a).Name']); // ")" is not a letter or digit
  });

  it('splits 1–2 digits glued to a capital letter and at least two more letters', () => {
    const texts = (word: string) => splitWord(word).map(([a, b]) => word.slice(a, b));
    expect(texts('3SEX')).toEqual(['3', 'SEX']);
    expect(texts('24BURIAL')).toEqual(['24', 'BURIAL']);
    expect(texts("14MOTHER'S")).toEqual(['14', "MOTHER'S"]);
    expect(texts('12O’Neil')).toEqual(['12', 'O’Neil']);
    expect(texts('7.3SEX')).toEqual(['7.', '3', 'SEX']);
    expect(texts('123SEX')).toEqual(['123SEX']); // 3 digits
    expect(texts('3sex')).toEqual(['3sex']); // no capital
    expect(texts('8EX')).toEqual(['8EX']); // only one more letter
    expect(texts('3SEX.')).toEqual(['3SEX.']); // the whole piece must be digits + letters
    expect(texts('2C')).toEqual(['2C']);
  });

  it('gives each token a box in proportion to its characters in the line text', () => {
    // '7.AGE 64' is 8 characters over 80 px.
    const info = lineInfo(line('7.AGE 64', 100, 50), 0);
    expect(info.tokens.map((t) => [t.text, t.x0, t.x1, t.pos])).toEqual([
      ['7.', 100, 120, 0],
      ['AGE', 120, 150, 1],
      ['64', 160, 180, 2],
    ]);
    expect(info.tokens.every((t) => t.y === 50 && t.h === 20)).toBe(true);
    const date = lineInfo(line('Oct.12,1855', 0, 0), 1);
    expect(date.tokens.map((t) => [t.text, t.x0, t.x1])).toEqual([
      ['Oct.', 0, 40],
      ['12,', 40, 70],
      ['1855', 70, 110],
    ]);
  });

  it('counts leading and repeated spaces in the character positions', () => {
    const info = lineInfo({ ...line('', 0, 0), text: '  AB  C', poly: [[0, 0], [70, 0], [70, 10], [0, 10]] }, 3);
    expect(info.tokens.map((t) => [t.text, t.x0, t.x1, t.line])).toEqual([
      ['AB', 20, 40, 3],
      ['C', 60, 70, 3],
    ]);
  });

  it('keeps empty tokens as tokens, but only non-empty tokens are words', () => {
    const info = lineInfo(line('NAME * OF', 0, 0), 0);
    expect(info.tokens).toHaveLength(3);
    expect(info.words.map((t) => t.text)).toEqual(['NAME', 'OF']);
  });
});

describe('rule 4: page line height', () => {
  it('is the lower median of the heights of lines with at least one token', () => {
    const heights = (hs: number[]) => pageLineHeight(hs.map((h, i) => lineInfo(line('X', 0, i * 100, { h }), i)));
    expect(heights([40, 20, 30, 50])).toBe(30); // sorted 20 30 40 50 → element 1
    expect(heights([40, 20, 30])).toBe(30);
    expect(heights([7])).toBe(7);
  });

  it('counts lines with only empty tokens, but not lines without tokens or with h = 0', () => {
    const lines = [
      line('*', 0, 0, { h: 5 }),
      line('A', 0, 100, { h: 20 }),
      line('B', 0, 200, { h: 30 }),
      line('C', 0, 300, { h: 40 }),
      { ...line('', 0, 400, { h: 1, w: 10 }), text: '   ' },
      line('D', 0, 500, { h: 0 }),
    ].map(lineInfo);
    expect(pageLineHeight(lines)).toBe(20); // 5 20 30 40 → element 1
  });

  it('is +∞ without any line', () => {
    expect(pageLineHeight([])).toBe(Infinity);
  });
});

describe('rule 5: word matching', () => {
  it('matches exactly, or with one edit when the phrase word has at least 5 letters', () => {
    expect(wordMatches('FATHER', 'FATHER')).toBe(true);
    expect(wordMatches('FATHER', 'FATHFR')).toBe(true);
    expect(wordMatches('FATHER', 'FATHERS')).toBe(true);
    expect(wordMatches('FATHER', 'FTHR')).toBe(false); // two edits
    expect(wordMatches('NAME', 'NAMF')).toBe(false); // 4 letters: exact only
    expect(wordMatches('SEX', 'SFX')).toBe(false);
    expect(wordMatches('12', '13')).toBe(false);
  });

  it('needs 6 letters for a one-word stop label: COLOR never matches "colon", ADDRESS matches ADDBESS', () => {
    expect(matchedPhrases([line('Carcinoma of colon', 0, 0)])).toEqual([]);
    expect(matchedPhrases([line('COLOR', 0, 0)])).toEqual(['stop:COLOR']);
    expect(matchedPhrases([line('ADDBESS', 0, 0)])).toEqual(['stop:ADDRESS']);
    expect(matchedPhrases([line('FILEO', 0, 0)])).toEqual([]); // FILED has 5 letters
    expect(matchedPhrases([line('SIGNEO', 0, 0)])).toEqual(['stop:SIGNED']); // SIGNED has 6
  });

  it('keeps the 5-letter limit for words of longer stop labels, fillers and field labels', () => {
    expect(matchedPhrases([line('COLOUR OR RACE', 0, 0)])).toEqual(['stop:COLOR OR RACE']);
    expect(matchedPhrases([line('SECONDABY', 0, 0)])).toEqual(['filler:SECONDARY']);
    expect(matchedPhrases([line('BIRTHPIACE', 0, 0)])).toEqual(['field:BIRTHPLACE']);
    expect(matchedPhrases([line('AGF', 0, 0)])).toEqual([]);
  });

  it('bounds the edit distance', () => {
    expect(boundedLevenshtein('BIRTHPLACE', 'BIRTHPIACE', 1)).toBe(1);
    expect(boundedLevenshtein('BIRTHPLACE', 'BRTHPIACE', 1)).toBe(2);
    expect(boundedLevenshtein('A', 'ABCD', 1)).toBe(2);
  });
});
