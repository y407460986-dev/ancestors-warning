// Step 05b rules 6–11: finding the printed labels.
import { describe, expect, it } from 'vitest';
import { locateFields } from './index';
import type { OcrLine } from './index';
import { analyzePage, hand, line, matchedPhrases } from './test-fixtures';

function itemTexts(lines: OcrLine[]): string[] {
  return [...analyzePage(lines).itemMarkers].map((token) => token.text);
}

/** The field each accepted field match belongs to after rule 9, as "PHRASE→field". */
function fieldsOf(lines: OcrLine[]): string[] {
  const analysis = analyzePage(lines);
  return analysis.matches
    .filter((match) => match.def.kind === 'field')
    .map((match) => `${match.def.phrase}→${analysis.fieldOf.get(match) ?? ''}`);
}

describe('rule 6: one-line matches', () => {
  it('skips empty tokens without breaking a match', () => {
    expect(matchedPhrases([line('NAME * OF — FATHER', 0, 0)])).toEqual(['field:NAME OF FATHER']);
  });

  it('counts NAME as a fatherName label only right after a 1–2 digit token', () => {
    expect(fieldsOf([line('13. NAME', 0, 0)])).toEqual(['NAME→fatherName']);
    expect(fieldsOf([line('12.Name', 0, 0)])).toEqual(['NAME→fatherName']); // "12." "Name" after rule 3
    expect(matchedPhrases([line('NAME', 0, 0)])).toEqual([]);
    expect(matchedPhrases([line('123 NAME', 0, 0)])).toEqual([]);
    expect(matchedPhrases([line('5a. Name', 0, 0)])).toEqual([]);
    expect(matchedPhrases([line('14. Maiden name', 0, 0)])).toEqual(['field:MAIDEN NAME']);
  });

  it('accepts the longest candidate first', () => {
    expect(matchedPhrases([line('FULL NAME OF HOSPITAL', 0, 0)])).toEqual(['stop:FULL NAME OF HOSPITAL']);
    expect(matchedPhrases([line('NAME OF DECEASED', 0, 0)])).toEqual(['field:NAME OF DECEASED']);
    expect(matchedPhrases([line('IF LESS THAN', 0, 0)])).toEqual(['stop:IF LESS THAN']);
    expect(matchedPhrases([line('IF LESS', 0, 0)])).toEqual(['stop:IF LESS']);
    expect(matchedPhrases([line('13 BIRTHPLACE OF MOTHER', 0, 0)])).toEqual(['field:BIRTHPLACE OF MOTHER']);
    expect(matchedPhrases([line('SINGLE MARRIED WIDOWED OR DIVORCED', 0, 0)])).toEqual([
      'stop:SINGLE MARRIED WIDOWED OR DIVORCED',
    ]);
  });

  it('breaks ties by FIELD_KEYS order, then phrase list order', () => {
    // "FOTHER" is one edit from both FATHER and MOTHER: fatherBirthplace comes first in FIELD_KEYS.
    expect(matchedPhrases([line('BIRTHPLACE OF FOTHER', 0, 0)])).toEqual(['field:BIRTHPLACE OF FATHER']);
    // "FATHERS" matches FATHERS exactly and FATHER with one edit: FATHERS NAME comes first in the list.
    expect(matchedPhrases([line('FATHERS NAME', 0, 0)])).toEqual(['field:FATHERS NAME']);
  });

  it('skips a candidate that shares a token with an accepted one, and keeps the others', () => {
    expect(matchedPhrases([line('M. The CAUSE OF DEATH was as follows:', 0, 0)])).toEqual([
      'field:CAUSE OF DEATH',
      'filler:WAS AS FOLLOWS',
    ]);
    expect(matchedPhrases([line('PLACE OF DEATH DATE OF DEATH', 0, 0)]).sort()).toEqual([
      'field:DATE OF DEATH',
      'stop:PLACE OF DEATH',
    ]);
  });
});

describe('rule 7: two-line field labels', () => {
  it('joins "NAME OF" with "FATHER" under it', () => {
    expect(matchedPhrases([line('NAME OF', 240, 100), line('FATHER', 240, 125)])).toEqual(['field:NAME OF FATHER']);
  });

  it('aligns line B with the phrase’s first token, so an indented second line still joins', () => {
    // "10. NAME OF": NAME starts at x = 240; "FATHER" starts at 245 (as on the 1912 Kane form).
    expect(matchedPhrases([line('10. NAME OF', 200, 100), line('FATHER', 245, 125)])).toEqual([
      'field:NAME OF FATHER',
    ]);
    // |B.x − x0(NAME)| ≤ 1.5·h(A) = 30.
    expect(matchedPhrases([line('NAME OF', 240, 100), line('FATHER', 270, 125)])).toEqual(['field:NAME OF FATHER']);
    expect(matchedPhrases([line('NAME OF', 240, 100), line('FATHER', 271, 125)])).toEqual([]);
    expect(matchedPhrases([line('NAME OF', 240, 100), line('FATHER', 209, 125)])).toEqual([]);
  });

  it('needs line B under line A: cy(B) > cy(A) + 0.5·h(A) and a gap of at most h(A)', () => {
    expect(matchedPhrases([line('NAME OF', 240, 100), line('FATHER', 240, 110)])).toEqual([]); // cy 120 = 110 + 10
    expect(matchedPhrases([line('NAME OF', 240, 100), line('FATHER', 240, 111)])).toEqual(['field:NAME OF FATHER']);
    expect(matchedPhrases([line('NAME OF', 240, 100), line('FATHER', 240, 140)])).toEqual(['field:NAME OF FATHER']);
    expect(matchedPhrases([line('NAME OF', 240, 100), line('FATHER', 240, 141)])).toEqual([]); // gap 21
  });

  it('runs to the last non-empty token of A and starts at the first non-empty token of B', () => {
    expect(matchedPhrases([line('NAME OF X', 240, 100), line('FATHER', 240, 125)])).toEqual([]);
    expect(matchedPhrases([line('NAME OF', 240, 100), line('X FATHER', 240, 125)])).toEqual([]);
    expect(matchedPhrases([line('NAME OF *', 240, 100), line('FATHER', 240, 125)])).toEqual(['field:NAME OF FATHER']);
  });

  it('replaces shorter one-line matches: "MAIDEN NAME" + "OF MOTHER", "FATHERS BIRTHPLACE" + "OF MOTHER"', () => {
    expect(matchedPhrases([line('MAIDEN NAME', 240, 100), line('OF MOTHER', 240, 125)])).toEqual([
      'field:MAIDEN NAME OF MOTHER',
    ]);
    // BIRTHPLACE starts at x = 320 on line A.
    expect(matchedPhrases([line('FATHERS BIRTHPLACE', 240, 100), line('OF MOTHER', 320, 125)])).toEqual([
      'field:BIRTHPLACE OF MOTHER',
    ]);
  });

  it('is skipped when a one-line match it shares a token with has as many words or more', () => {
    // "BIRTH" + "DATE" (2 words) shares BIRTH with "PLACE OF BIRTH" (3 words).
    expect(matchedPhrases([line('PLACE OF BIRTH', 240, 100), line('DATE', 330, 125)])).toEqual([
      'field:PLACE OF BIRTH',
    ]);
  });

  it('accepts the candidates of all line pairs longest first, then in FIELD_KEYS order', () => {
    // Both "NAME OF" and "BIRTHPLACE OF" sit above "FATHER": NAME OF FATHER (fatherName) is accepted first.
    const lines = [line('NAME OF', 240, 100), line('BIRTHPLACE OF', 240, 105), line('FATHER', 240, 125)];
    expect(matchedPhrases(lines)).toEqual(['field:BIRTHPLACE', 'field:NAME OF FATHER']);
  });
});

describe('rule 8: item markers', () => {
  it('marks a number before a field or stop label, never as part of the label box', () => {
    expect(itemTexts([line('7.AGE 64', 0, 0)])).toEqual(['7.']);
    expect(locateFields([line('7.AGE 64', 0, 0)]).age).toMatchObject({ text: '64', labelBox: { x: 20, w: 30 } });
    expect(itemTexts([line('3SEX Female', 0, 0)])).toEqual(['3']);
    expect(itemTexts([line('14. THE ABOVE IS TRUE', 0, 0)])).toEqual(['14.']);
    expect(itemTexts([line('5a. Usual occupation', 0, 0)])).toEqual(['5a.']);
    expect(itemTexts([line('COLOR 4 SEX', 0, 0)])).toEqual(['4']); // after a stop label: still a marker
  });

  it('marks letters a–h: "(a)", "b.", "c)"', () => {
    expect(itemTexts([line('(a) FULL NAME', 0, 0)])).toEqual(['(a)']);
    expect(itemTexts([line('b. SEX', 0, 0)])).toEqual(['b.']);
    expect(itemTexts([line('c) AGE', 0, 0)])).toEqual(['c)']);
    expect(itemTexts([line('(i) SEX', 0, 0)])).toEqual([]);
    expect(itemTexts([line('(a SEX', 0, 0)])).toEqual([]);
  });

  it('is not a marker right after a field label, or without a next token', () => {
    expect(itemTexts([line('AGE 64 OCCUPATION', 0, 0)])).toEqual([]);
    expect(locateFields([line('AGE 64 OCCUPATION', 0, 0)]).age.text).toBe('64');
    expect(itemTexts([line('SEX Male 4', 0, 0)])).toEqual([]);
    expect(itemTexts([line('7 Jones AGE', 0, 0)])).toEqual([]);
  });

  it('treats an item before a filler as a filler: dropped, but it does not end the value', () => {
    const analysis = analyzePage([line('BIRTHPLACE Ohio 9. (State or country)', 0, 0)]);
    expect([...analysis.fillerItems].map((token) => token.text)).toEqual(['9.']);
    expect(locateFields([line('BIRTHPLACE Ohio 9. (State or country)', 0, 0)]).birthplace.text).toBe('Ohio');
    const cause = locateFields([line('CAUSE OF DEATH', 100, 100), hand('Typhoid 2. State or country fever', 110, 130)]);
    expect(cause.causeOfDeath.text).toBe('Typhoid fever');
  });

  describe('lone item number', () => {
    // 1910s US standard: "17." alone on its line, just left of "I HEREBY CERTIFY".
    const form = (extra: OcrLine[] = [], marker = line('I HEREBY CERTIFY', 480, 100)) => [
      line('6. DATE OF BIRTH', 100, 100),
      line('17.', 400, 100),
      marker,
      ...extra,
    ];

    it('is an item marker when the nearest line to its right starts with a field or stop label', () => {
      expect(itemTexts(form())).toEqual(['6.', '17.']);
      // As a label token it sets stopX, so it is not read as the date of birth.
      expect(locateFields(form()).dateOfBirth.text).toBe('');
    });

    it('takes the nearest line to the right (smallest box.x) in the same row', () => {
      expect(itemTexts(form([hand('May', 430, 95)]))).toEqual(['6.']); // handwriting comes first
      expect(itemTexts(form([], line('I HEREBY CERTIFY', 429, 100)))).toEqual(['6.']); // not right of x + w − 1 = 429
      expect(itemTexts(form([], line('I HEREBY CERTIFY', 430, 100)))).toEqual(['6.', '17.']);
      expect(itemTexts(form([], line('I HEREBY CERTIFY', 480, 110)))).toEqual(['6.', '17.']); // |Δcy| = 10 = 0.5h
      expect(itemTexts(form([], line('I HEREBY CERTIFY', 480, 111)))).toEqual(['6.']);
    });

    it('needs a line whose text is 1–2 digits with an optional "."', () => {
      for (const text of ['17', '17.']) {
        expect(itemTexts([line(text, 400, 100), line('I HEREBY CERTIFY', 480, 100)])).toEqual([text]);
      }
      for (const text of ['17:', '(17)', '171', '17..']) {
        expect(itemTexts([line(text, 400, 100), line('I HEREBY CERTIFY', 480, 100)])).toEqual([]);
      }
    });
  });
});

describe('rule 9: bare BIRTHPLACE', () => {
  it('belongs to the father under a NAME label and to the mother under a maiden-name label (1940s forms)', () => {
    expect(fieldsOf([line('12. Name', 620, 1075), line('13. Birthplace', 620, 1110)])).toEqual([
      'NAME→fatherName',
      'BIRTHPLACE→fatherBirthplace',
    ]);
    expect(fieldsOf([line('14. Maiden name', 620, 1165), line('15. Birthplace', 620, 1200)])).toEqual([
      'MAIDEN NAME→motherMaidenName',
      'BIRTHPLACE→motherBirthplace',
    ]);
    expect(fieldsOf([line('8. AGE', 620, 865), line('9. Birthplace', 620, 900)])).toEqual([
      'AGE→age',
      'BIRTHPLACE→birthplace',
    ]);
    expect(fieldsOf([line('9. Birthplace', 620, 900)])).toEqual(['BIRTHPLACE→birthplace']);
  });

  it('looks at most 6h up: the label line must have cy − ocy ≤ 6h', () => {
    // NAME's line cy = 110; h = 20, so 6h = 120.
    expect(fieldsOf([line('12. Name', 620, 100), line('13. Birthplace', 620, 220)])[1]).toBe('BIRTHPLACE→fatherBirthplace');
    expect(fieldsOf([line('12. Name', 620, 100), line('13. Birthplace', 620, 221)])[1]).toBe('BIRTHPLACE→birthplace');
  });

  it('needs the other label above: ocy < cy − 0.5h', () => {
    expect(fieldsOf([line('12. Name', 620, 100), line('13. Birthplace', 620, 110)])[1]).toBe('BIRTHPLACE→birthplace');
    expect(fieldsOf([line('12. Name', 620, 100), line('13. Birthplace', 620, 111)])[1]).toBe('BIRTHPLACE→fatherBirthplace');
  });

  it('needs the first tokens within 3h of each other', () => {
    // NAME starts at 660; "13. Birthplace" at x puts BIRTHPLACE at x + 40.
    expect(fieldsOf([line('12. Name', 620, 100), line('13. Birthplace', 680, 135)])[1]).toBe('BIRTHPLACE→fatherBirthplace');
    expect(fieldsOf([line('12. Name', 620, 100), line('13. Birthplace', 681, 135)])[1]).toBe('BIRTHPLACE→birthplace');
  });

  it('takes the closest field label above (largest ocy); stop labels do not count', () => {
    const lines = [line('12. Name', 620, 100), line('14. Maiden name', 620, 140), line('15. Birthplace', 620, 180)];
    expect(fieldsOf(lines)[2]).toBe('BIRTHPLACE→motherBirthplace');
    const withStop = [line('12. Name', 620, 100), line('10. Usual occupation', 620, 140), line('13. Birthplace', 620, 180)];
    expect(fieldsOf(withStop)[1]).toBe('BIRTHPLACE→fatherBirthplace');
  });

  it('breaks a tie of ocy by the smallest x difference', () => {
    const fatherFirst = [line('12. Name', 620, 100), line('14. Maiden name', 630, 100), line('13. Birthplace', 620, 140)];
    expect(fieldsOf(fatherFirst)[2]).toBe('BIRTHPLACE→fatherBirthplace');
    const motherFirst = [line('12. Name', 630, 100), line('14. Maiden name', 620, 100), line('13. Birthplace', 620, 140)];
    expect(fieldsOf(motherFirst)[2]).toBe('BIRTHPLACE→motherBirthplace');
  });

  it('makes the field use that label', () => {
    const fields = locateFields([line('12. Name', 620, 1075), line('13. Birthplace Pa', 620, 1110)]);
    expect(fields.fatherBirthplace.text).toBe('Pa');
    expect(fields.birthplace.labelBox).toBeUndefined();
  });
});

describe('rule 10: which label', () => {
  it('takes the field match with the most words', () => {
    const fields = locateFields([
      line('giving the cause of death as follows:', 1300, 100),
      line('Immediate cause of death', 1300, 140),
      hand('Pneumonia', 1300, 175),
    ]);
    expect(fields.causeOfDeath.labelBox?.y).toBe(140);
    expect(fields.causeOfDeath.text).toBe('Pneumonia');
  });

  it('breaks ties by reading order', () => {
    expect(locateFields([line('AGE 70', 100, 300), line('AGE 64', 100, 100)]).age.text).toBe('64');
  });

  it('treats every other field match, stop match and item marker as a label token that ends values', () => {
    expect(locateFields([line('SEX Male SEX Female', 100, 100)]).sex.text).toBe('Male');
    expect(locateFields([line('3 SEX Female 4 COLOR White', 0, 0)]).sex.text).toBe('Female');
  });

  it('takes the union of the label’s token boxes (both lines of a two-line label), without the item number', () => {
    expect(locateFields([line('10 NAME OF FATHER Patrick Walsh', 0, 0)]).fatherName.labelBox).toEqual({
      x: 30,
      y: 0,
      w: 140,
      h: 20,
    });
    expect(locateFields([line('NAME OF', 240, 1045), line('FATHER', 240, 1070)]).fatherName.labelBox).toEqual({
      x: 240,
      y: 1045,
      w: 70,
      h: 45,
    });
  });

  it('caps h at 1.5× the page median line height (OCR merged the label with tall handwriting)', () => {
    // The merged FULL NAME line is 120 px high; R = 190. "Smith" starts 400 px right of R.
    const merged = [line('FULL NAME', 100, 100, { h: 120 }), hand('Smith', 590, 145)];
    // Median line height 30 → h = 45: 400 ≤ 10h.
    expect(locateFields(merged).fullName.text).toBe('Smith');
    // Three more 20 px lines: median 20 → h = 30: 400 > 10h.
    const page = [...merged, line('SEX', 100, 400), line('AGE', 100, 500), line('RACE', 100, 600)];
    expect(locateFields(page).fullName.text).toBe('');
  });
});

describe('rule 11: right-column markers', () => {
  it('are the field and stop matches whose phrase is a RIGHT_COLUMN_MARKERS phrase', () => {
    const analysis = analyzePage([
      line('MEDICAL CERTIFICATE OF DEATH', 1000, 40),
      line('SEX', 100, 100),
      line('DATE OF DEATH', 1000, 100),
      line('Contributory (Secondary)', 1000, 300),
    ]);
    expect(analysis.markers.map((match) => match.def.phrase)).toEqual([
      'MEDICAL CERTIFICATE OF DEATH',
      'DATE OF DEATH',
      'CONTRIBUTORY',
    ]);
    expect(analysis.topMarkerCy).toBe(50);
  });

  it('uses the line of the marker’s first token, also for a two-line marker', () => {
    const analysis = analyzePage([line('IMMEDIATE CAUSE', 1000, 200), line('OF DEATH', 1000, 225)]);
    expect(analysis.markers.map((match) => match.def.phrase)).toEqual(['IMMEDIATE CAUSE OF DEATH']);
    expect(analysis.topMarkerCy).toBe(210);
  });

  it('is +∞ without markers', () => {
    expect(analyzePage([line('SEX', 0, 0)]).topMarkerCy).toBe(Infinity);
  });
});
