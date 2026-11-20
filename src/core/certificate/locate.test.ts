// Step 05b rules 12–15: reading the value of each field.
// A printed label line is 20 px high and every character 10 px wide, so h = 20 unless stated: "SEX" at (100, 100)
// has R = 130, T = 100, B = 120 and LC = 110.
import { describe, expect, it } from 'vitest';
import { FIELD_KEYS, locateFields } from './index';
import { isUnitWord } from './locate';
import { hand, line } from './test-fixtures';

describe('rule 12: stopX', () => {
  it('(a) ends the value at a label token right of R on a line whose cy lies in [T, B]', () => {
    expect(locateFields([line('SEX Male COLOR White', 100, 100)]).sex.text).toBe('Male');
    const fullName = (colorY: number) =>
      locateFields([
        line('FULL NAME', 100, 100), // R = 190
        hand('John', 200, 95),
        line('COLOR', 260, colorY),
        hand('Smith', 300, 95),
      ]).fullName.text;
    expect(fullName(110)).toBe('John'); // COLOR's cy 120 = B
    expect(fullName(113)).toBe('John Smith'); // cy 123 > B: no cut
  });

  it('(b) ends left-column values 2h left of the first token of a right-column marker', () => {
    // DATE OF DEATH starts at x = 1000 (cy 60): the medical-column edge is 1000 − 2h = 960.
    const birthplace = (x: number) =>
      locateFields([
        line('DATE OF DEATH', 1000, 50),
        line('BIRTHPLACE', 100, 100),
        hand('Ohio', 150, 130),
        hand('Cancer', x, 130),
      ]).birthplace.text;
    expect(birthplace(960)).toBe('Ohio');
    expect(birthplace(959)).toBe('Ohio Cancer');
  });

  it('(b) does not apply to labels whose centre is not below the top marker', () => {
    // The marker edge is 420 − 40 = 380; "Esq" starts at 390.
    const lines = (y: number) => [
      line('DATE OF DEATH', 420, 50), // cy 60
      line('FULL NAME', 100, y),
      hand('John Smith', 210, y - 5),
      hand('Esq', 390, y - 5),
    ];
    expect(locateFields(lines(20)).fullName.text).toBe('John Smith Esq'); // LC 30 < 60
    expect(locateFields(lines(100)).fullName.text).toBe('John Smith'); // LC 110 > 60
  });

  it('(b) never applies to labels that are markers themselves', () => {
    const fields = locateFields([
      line('MEDICAL CERTIFICATION', 1150, 10),
      line('DATE OF DEATH', 1000, 50), // R = 1130; the other marker starts right of it at 1150
      hand('Nov 3 1911', 1200, 45),
    ]);
    expect(fields.dateOfDeath.text).toBe('Nov 3 1911');
  });
});

describe('rule 13: beside words', () => {
  it('looks at lines with cy in [LC − 0.6h, LC + 0.6h]', () => {
    // Band: [98, 122].
    expect(locateFields([line('SEX', 100, 100), line('Male', 200, 88)]).sex.text).toBe('Male'); // cy 98
    expect(locateFields([line('SEX', 100, 100), line('Male', 200, 87)]).sex.text).toBe(''); // cy 97
    // cy 122: beside, where only x0 ≥ R − h = 110 counts ("Y" at 85 does not).
    expect(locateFields([line('SEX', 100, 100), line('X', 200, 112), line('Y', 85, 112)]).sex.text).toBe('X');
    // cy 123: below, where the row is read from leftX = 60, left to right.
    expect(locateFields([line('SEX', 100, 100), line('X', 200, 113), line('Y', 85, 113)]).sex.text).toBe('Y');
  });

  it('takes tokens with x0 ≥ R − h, and on the label line only those after the label', () => {
    expect(locateFields([line('SEX', 100, 100), hand('M', 110, 95)]).sex.text).toBe('M');
    expect(locateFields([line('SEX', 100, 100), hand('M', 109, 95)]).sex.text).toBe('');
    expect(locateFields([line('Male SEX', 100, 100)]).sex.text).toBe('');
    expect(locateFields([line('SEX Male', 100, 100)]).sex.text).toBe('Male');
  });

  it('skips label tokens that do not set stopX, without ending the value', () => {
    // COLOR's line has cy 121: in the band, but not in [T, B] = [100, 120].
    const fields = locateFields([line('FULL NAME', 100, 100), hand('John', 200, 95), line('COLOR', 245, 111), hand('Smith', 300, 95)]);
    expect(fields.fullName.text).toBe('John Smith');
  });

  it('orders the words by x0 across lines', () => {
    const fields = locateFields([line('FULL NAME', 100, 100), hand('Walker', 380, 98), hand('Jachonah', 230, 95)]);
    expect(fields.fullName.text).toBe('Jachonah Walker');
  });

  it('starts the first word within 10h of leftEnd = max(R, x1 of tokens to its left on its line or the label lines)', () => {
    // R = 190, 10h = 200.
    expect(locateFields([line('FULL NAME', 100, 100), hand('John', 390, 95)]).fullName.text).toBe('John');
    expect(locateFields([line('FULL NAME', 100, 100), hand('John', 391, 95)]).fullName.text).toBe('');
    // A printed hint on the label's line moves leftEnd to its end (x = 300).
    expect(locateFields([line('FULL NAME AS FOLLOWS', 100, 100), hand('John', 500, 95)]).fullName.text).toBe('John');
    expect(locateFields([line('FULL NAME AS FOLLOWS', 100, 100), hand('John', 501, 95)]).fullName.text).toBe('');
    // So does a printed hint on the word's own line ("Ohio" starts at 440, the hint ends at 430).
    expect(locateFields([line('BIRTHPLACE', 100, 100), line('(State or country) Ohio', 250, 100)]).birthplace.text).toBe(
      'Ohio',
    );
  });

  it('starts every next word within 4h of the previous kept word’s x1, and stops at the first that fails', () => {
    // "John" ends at 240; 4h = 80.
    const fullName = (x: number) =>
      locateFields([line('FULL NAME', 100, 100), hand('John', 200, 95), hand('Smith', x, 95), hand('Jr', x + 60, 95)])
        .fullName.text;
    expect(fullName(320)).toBe('John Smith Jr');
    expect(fullName(321)).toBe('John');
  });

  it('walks only the words that pass the keep test, measuring from the previous kept word', () => {
    // "AS FOLLOWS" is a filler: it is skipped, so the gap is from "John" (x1 240) to "Smith" (x0 360).
    expect(locateFields([line('FULL NAME John AS FOLLOWS Smith', 100, 100)]).fullName.text).toBe('John');
    expect(locateFields([line('FULL NAME John AS FOLLOWS', 100, 100), hand('Smith', 310, 95)]).fullName.text).toBe(
      'John Smith',
    );
  });
});

describe('rule 14: below words', () => {
  it('starts at leftX = (label line start, or end of a label token before the label) − 2h', () => {
    // No label token before SEX: leftX = 100 − 40 = 60.
    expect(locateFields([line('SEX', 100, 100), hand('Smith', 60, 130)]).sex.text).toBe('Smith');
    expect(locateFields([line('SEX', 100, 100), hand('Smith', 59, 130)]).sex.text).toBe('');
    // Item marker "10." ends at 130: leftX = 90.
    const father = (x: number) => locateFields([line('10. NAME OF FATHER', 100, 100), hand('Smith', x, 130)]).fatherName.text;
    expect(father(90)).toBe('Smith');
    expect(father(89)).toBe('');
    // For AGE, the SEX label before it on the line ends at 130: leftX = 90.
    const age = (x: number) => locateFields([line('SEX Male AGE', 100, 100), hand('64', x, 130)]).age.text;
    expect(age(90)).toBe('64');
    expect(age(89)).toBe('');
  });

  it('reads handwriting that starts left of the printed cause line (contract issue C2 of Step 05)', () => {
    // As on the 1911 Walker scan: the printed line starts at 1060 (CAUSE at 1130); leftX = 1060 − 2h = 1020.
    const cause = (x: number) =>
      locateFields([line('M. The CAUSE OF DEATH was as follows:', 1060, 930), hand('burnt to death', x, 975)])
        .causeOfDeath.text;
    expect(cause(1020)).toBe('burnt to death');
    expect(cause(1019)).toBe('to death'); // eligibility is per token: only "burnt" starts left of leftX
  });

  it('looks at lines with cy in (LC + 0.6h, B + 12h]', () => {
    const fields = locateFields([
      line('CAUSE OF DEATH', 100, 100), // B + 12h = 360
      hand('a', 150, 130), // cy 145
      hand('b', 150, 200), // cy 215
      hand('c', 150, 270), // cy 285
      hand('d', 150, 340), // cy 355
      hand('e', 150, 350), // cy 365
    ]);
    expect(fields.causeOfDeath.text).toBe('a b c d');
  });

  it('groups rows with min(h of the row’s first line, h)', () => {
    // "Ohio" is 60 px high (cy 160): a line joins its row while cy ≤ 160 + 0.5·min(60, 20) = 170.
    const birthplace = (y: number) =>
      locateFields([line('BIRTHPLACE', 100, 100), hand('Ohio', 300, 130, { h: 60, w: 80 }), hand('Pa', 150, y)]).birthplace
        .text;
    expect(birthplace(155)).toBe('Pa Ohio'); // cy 170: same row
    expect(birthplace(156)).toBe('Ohio'); // cy 171: next row, after the first row gave a word
  });

  it('starts the walk at prevCy = max(B, LC + 0.6h) and stops at a gap of more than 4h', () => {
    expect(locateFields([line('SEX', 100, 100), hand('Male', 150, 187)]).sex.text).toBe('Male'); // cy 202 = 122 + 80
    expect(locateFields([line('SEX', 100, 100), hand('Male', 150, 188)]).sex.text).toBe('');
    // A two-line label: B = 145 > LC + 0.6h = 134.5, so the first row may be at cy ≤ 225.
    const father = (y: number) =>
      locateFields([line('NAME OF', 240, 100), line('FATHER', 240, 125), hand('Smith', 250, y)]).fatherName.text;
    expect(father(210)).toBe('Smith');
    expect(father(211)).toBe('');
    const date = locateFields([
      line('DATE OF DEATH', 100, 100),
      hand('Nov 3', 150, 130), // cy 145
      hand('1911', 150, 210), // cy 225: gap 80
      hand('extra', 150, 306), // cy 321: gap 96
    ]);
    expect(date.dateOfDeath.text).toBe('Nov 3 1911');
  });

  it('ends the walk at a label token with x0 ≤ R + 4h; one further right only narrows the column', () => {
    // CAUSE OF DEATH: R = 240, R + 4h = 320.
    const cause = (durationX: number) =>
      locateFields([
        line('CAUSE OF DEATH', 100, 100),
        hand('Lobar pneumonia', 110, 130), // cy 145
        line('(Duration)', durationX, 135), // cy 145: same row
        hand('Chronic', 110, 180),
        hand('Sudden', 420, 180),
      ]).causeOfDeath.text;
    expect(cause(400)).toBe('Lobar pneumonia Chronic'); // colStop = 400 cuts "Sudden" in the next row
    expect(cause(320)).toBe('Lobar pneumonia'); // the walk ends
  });

  it('on a label line, counts only tokens after the label', () => {
    expect(locateFields([line('NAME OF', 240, 100), line('FATHER Unknown', 240, 125)]).fatherName.text).toBe('Unknown');
  });

  it('stops a normal field after the first row that gave a word (fillers give none)', () => {
    const fields = locateFields([
      line('BIRTHPLACE', 100, 100),
      line('(State or country)', 100, 125),
      hand('Virginia', 300, 150),
      hand('Richmond', 300, 190),
    ]);
    expect(fields.birthplace.text).toBe('Virginia');
  });

  it('uses below words for a normal field only when no beside word was kept', () => {
    expect(locateFields([line('SEX', 100, 100), hand('Male', 200, 95), hand('Female', 150, 140)]).sex.text).toBe('Male');
  });

  it('stops a date at the first row without a word once a word was taken; causes read on', () => {
    const rows = (label: string) => [
      line(label, 100, 100),
      hand('May 3', 150, 130), // cy 145
      line('(Month) (Day) (Year)', 150, 165), // cy 175: a filler row
      hand('1850', 150, 190), // cy 205
    ];
    expect(locateFields(rows('DATE OF BIRTH')).dateOfBirth.text).toBe('May 3');
    expect(locateFields(rows('CAUSE OF DEATH')).causeOfDeath.text).toBe('May 3 1850');
    // Before any word, a date reads on through rows without a word.
    const late = locateFields([line('DATE OF BIRTH', 100, 100), line('(Month) (Day) (Year)', 150, 125), hand('May 3 1850', 150, 150)]);
    expect(late.dateOfBirth.text).toBe('May 3 1850');
    // After a beside word, the first below row without a word stops it.
    const beside = locateFields([line('DATE OF DEATH Nov 3', 100, 100), line('(Month) (Day)', 150, 125), hand('1911', 150, 150)]);
    expect(beside.dateOfDeath.text).toBe('Nov 3');
    expect(locateFields([line('DATE OF DEATH Nov 3', 100, 100), hand('1911', 150, 130)]).dateOfDeath.text).toBe('Nov 3 1911');
  });
});

describe('rule 15: keep test and cleaning', () => {
  it('recognises unit words, also one edit from a unit word of 5 letters or more', () => {
    for (const word of ['YRS', 'MOS', 'DS', 'HR', 'MINS', 'DAY', 'MOTH', 'MONTHE', 'YEARD']) expect(isUnitWord(word)).toBe(true);
    for (const word of ['DAYE', 'YR', 'MO', 'D', 'MAY', 'DROPSY']) expect(isUnitWord(word)).toBe(false);
  });

  it('drops unit words from dates, ages and causes only', () => {
    expect(locateFields([line('AGE 64 YRS 3 MOS', 100, 100)]).age.text).toBe('64 3');
    expect(locateFields([line('DATE OF BIRTH May 3 1850 (Month) (Day) (Year)', 100, 100)]).dateOfBirth.text).toBe(
      'May 3 1850',
    );
    expect(locateFields([line('CAUSE OF DEATH Typhoid 2 Moth', 100, 100)]).causeOfDeath.text).toBe('Typhoid 2');
    expect(locateFields([line('Contributory Nephritis 2 yrs', 100, 100)]).contributoryCause.text).toBe('Nephritis 2');
    expect(locateFields([line('FULL NAME John Day', 100, 100)]).fullName.text).toBe('John Day');
    expect(locateFields([line('MAIDEN NAME Mary Day', 100, 100)]).motherMaidenName.text).toBe('Mary Day');
  });

  it('keeps for age only words with a digit', () => {
    expect(locateFields([line('AGE sixty 64', 100, 100)]).age.text).toBe('64');
    expect(locateFields([line('AGE about 64th', 100, 100)]).age.text).toBe('64th');
  });

  it('keeps only plain, non-empty tokens, and strips punctuation at both ends', () => {
    expect(locateFields([line('BIRTHPLACE (State or country) Ohio', 100, 100)]).birthplace.text).toBe('Ohio');
    expect(locateFields([line('FULL NAME * "Margaret Kane."', 100, 100)]).fullName.text).toBe('Margaret Kane');
    expect(locateFields([line('BIRTHPLACE (Allentown, Pa)', 100, 100)]).birthplace.text).toBe('Allentown, Pa');
  });

  it('reads "Carcinoma of colon" in full (contract issue C1 of Step 05 is fixed)', () => {
    const fields = locateFields([line('CAUSE OF DEATH', 100, 100), hand('Carcinoma of colon', 150, 130)]);
    expect(fields.causeOfDeath.text).toBe('Carcinoma of colon');
  });

  it('uses only the first taken word for sex', () => {
    const field = locateFields([line('SEX Male Female', 100, 100), hand('Widowed', 150, 130)]).sex;
    expect(field.text).toBe('Male');
    expect(field.box).toEqual({ x: 140, y: 100, w: 40, h: 20 });
  });

  it('uses the lowest score of the lines that gave a word, and the union of the words’ boxes', () => {
    const fields = locateFields([
      line('CAUSE OF DEATH', 100, 100),
      line('(State or country)', 150, 125, { score: 0.1 }), // fillers only: does not count
      hand('Lobar', 150, 150, { score: 0.9 }),
      hand('Pneumonia', 150, 190, { score: 0.8 }),
    ]);
    expect(fields.causeOfDeath.text).toBe('Lobar Pneumonia');
    expect(fields.causeOfDeath.score).toBe(0.8);
    expect(fields.causeOfDeath.needsReview).toBe(true);
    expect(fields.causeOfDeath.lineIndexes).toEqual([2, 3]);
    expect(fields.causeOfDeath.box).toEqual({ x: 150, y: 150, w: 90, h: 70 });
    expect(fields.causeOfDeath.source).toBe('auto');
  });

  it('does not flag a confident field', () => {
    const field = locateFields([line('SEX', 100, 100), hand('Male', 200, 95, { score: 0.85 })]).sex;
    expect(field).toEqual({
      key: 'sex',
      text: 'Male',
      score: 0.85,
      box: { x: 200, y: 95, w: 40, h: 30 },
      labelBox: { x: 100, y: 100, w: 30, h: 20 },
      lineIndexes: [1],
      needsReview: false,
      source: 'auto',
    });
  });

  it('flags a found label without a value', () => {
    expect(locateFields([line('SEX', 100, 100)]).sex).toEqual({
      key: 'sex',
      text: '',
      score: 0,
      labelBox: { x: 100, y: 100, w: 30, h: 20 },
      lineIndexes: [],
      needsReview: true,
      source: 'auto',
    });
  });

  it('returns an empty suggestion without box or labelBox for every field without a label', () => {
    const fields = locateFields([hand('Some handwriting', 100, 100)]);
    expect(Object.keys(fields)).toEqual([...FIELD_KEYS]);
    for (const key of FIELD_KEYS) {
      expect(fields[key]).toEqual({ key, text: '', score: 0, lineIndexes: [], needsReview: true, source: 'auto' });
    }
    expect(locateFields([]).causeOfDeath.text).toBe('');
  });
});
