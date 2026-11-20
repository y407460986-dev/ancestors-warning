// Property-based tests for field locating (design.md, "Correctness Properties" P1–P8).
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  FIELD_KEYS,
  REVIEW_THRESHOLD,
  applyBoxReading,
  applyTypedText,
  boxFromDrag,
  cropRect,
  locateFields,
  orderLines,
  parseAge,
  parseCertificateDate,
} from './index';
import type { Box, CertificateFields, FieldSuggestion, OcrLine, Point } from './index';
import { hand, line } from './test-fixtures';

// ---------------------------------------------------------------------------
// Form generator: label rows of the real forms, values beside, under or on the label line.
// Whole-number positions, gaps of several line heights, every line at its own (cy, x).
// ---------------------------------------------------------------------------

/**
 * Printed label variants: each is one or two lines of text (the second under the first). A second line starting
 * with ">" is indented 40 px, under the phrase's first word ("10. NAME OF" / "FATHER"). A "|" splits a line into
 * two OCR lines in the same row (a lone item number beside its label).
 */
const LEFT_LABELS: readonly (readonly string[])[] = [
  ['FULL NAME'],
  ['2.FULL NAME'],
  ['(a) FULL NAME'],
  ['NAME OF DECEASED'],
  ['SEX'],
  ['3SEX'],
  ['4. Sex'],
  ['DATE OF BIRTH'],
  ['7. Birth date of deceased'],
  ['AGE'],
  ['7.AGE'],
  ['8. AGE: Years'],
  ['BIRTHPLACE'],
  ['9. Birthplace'],
  ['BIRTHPLACE (State or country)'],
  ['NAME OF FATHER'],
  ['NAME OF', 'FATHER'],
  ['10. NAME OF', '>FATHER'],
  ['12. Name'],
  ["FATHER'S NAME"],
  ['BIRTHPLACE OF FATHER'],
  ['11. BIRTHPLACE', '>OF FATHER'],
  ['13. Birthplace'],
  ['MAIDEN NAME OF MOTHER'],
  ['MAIDEN NAME', 'OF MOTHER'],
  ['12. MAIDEN NAME', '>OF MOTHER'],
  ['14. Maiden name'],
  ['BIRTHPLACE', 'OF MOTHER'],
  ['13. BIRTHPLACE', '>OF MOTHER'],
  ['15. Birthplace'],
  ['OCCUPATION'],
  ['5a. Usual occupation'],
  ['COLOR OR RACE'],
  ['NAME OF FATHFR'],
  ['BIRTHPIACE OF MOTHER'],
];

const RIGHT_LABELS: readonly (readonly string[])[] = [
  ['DATE OF DEATH'],
  ['16.DATE OF DEATH'],
  ['20. Date of death: Month'],
  ['The CAUSE OF DEATH* was as follows:'],
  ['Immediate cause of death'],
  ['Contributory (Secondary)'],
  ['Other conditions'],
  ['(Duration)'],
  ['17.|I HEREBY CERTIFY'],
];

/** Handwriting words that do not look like any printed label word. */
const VALUE_WORDS = [
  'Mary', 'Walker', 'Ohio', 'Pa', 'Ireland', 'Virginia', '1911', '1878', 'Nov', '3', '64', 'yrs', 'Pneumonia',
  'Dropsy', 'Unknown', 'Smith', 'Jr.', 'heart', 'failure', 'Apoplexy', 'Kane', '"', '(Kuder)', 'Day',
];

type Mode = 'beside' | 'merged' | 'under';

interface Row {
  label: readonly string[];
  value: string[];
  mode: Mode;
  labelScore: number;
  valueScore: number;
}

const scoreArb = fc.integer({ min: 50, max: 100 }).map((n) => n / 100);
const rowArb = (labels: readonly (readonly string[])[]): fc.Arbitrary<Row> =>
  fc.record({
    label: fc.constantFrom(...labels),
    value: fc.array(fc.constantFrom(...VALUE_WORDS), { maxLength: 3 }),
    mode: fc.constantFrom<Mode>('beside', 'merged', 'under'),
    labelScore: scoreArb,
    valueScore: scoreArb,
  });

interface Form {
  left: Row[];
  right: Row[];
  x: number;
  header: boolean;
}

const formArb: fc.Arbitrary<Form> = fc.record({
  left: fc.array(rowArb(LEFT_LABELS), { maxLength: 9 }),
  right: fc.array(rowArb(RIGHT_LABELS), { maxLength: 5 }),
  x: fc.integer({ min: 5, max: 20 }).map((n) => n * 10),
  header: fc.boolean(),
});

/** The printed lines of a label, as [text, x, y] (see LEFT_LABELS for ">" and "|"). */
function labelPieces(label: readonly string[], x: number, y: number): Array<[string, number, number]> {
  return label.flatMap((text, i) => {
    const indent = text.startsWith('>') ? 40 : 0;
    let px = x + indent;
    return (indent > 0 ? text.slice(1) : text).split('|').map((part): [string, number, number] => {
      const piece: [string, number, number] = [part, px, y + i * 25];
      px += (part.length + 3) * 10;
      return piece;
    });
  });
}

function rowLines(row: Row, x: number, y: number): OcrLine[] {
  const value = row.value.join(' ');
  const pieces = labelPieces(row.label, x, y);
  const labelLines = pieces.map(([text, px, py]) => line(text, px, py, { score: row.labelScore }));
  if (value === '') return labelLines;
  if (row.mode === 'merged') {
    const [text, px, py] = pieces[pieces.length - 1] as [string, number, number];
    return [...labelLines.slice(0, -1), line(`${text} ${value}`, px, py, { score: row.labelScore })];
  }
  if (row.mode === 'beside') {
    const right = Math.max(...pieces.map(([text, px]) => px + text.length * 10));
    return [...labelLines, hand(value, right + 60, y - 5, { score: row.valueScore })];
  }
  return [...labelLines, hand(value, x + 40, y + 30 + (row.label.length - 1) * 25, { score: row.valueScore })];
}

function formLines(form: Form): OcrLine[] {
  const lines: OcrLine[] = [];
  if (form.header) lines.push(line('MEDICAL CERTIFICATE OF DEATH', 1000, 40));
  form.left.forEach((row, i) => lines.push(...rowLines(row, form.x, 100 + i * 110)));
  form.right.forEach((row, i) => lines.push(...rowLines(row, 1000, 155 + i * 110)));
  return lines;
}

function transform(lines: readonly OcrLine[], f: (p: Point) => Point): OcrLine[] {
  return lines.map((l) => ({ ...l, poly: l.poly.map(f) }));
}

function summary(fields: CertificateFields) {
  return FIELD_KEYS.map((key) => [key, fields[key].text, fields[key].score, fields[key].needsReview]);
}

// ---------------------------------------------------------------------------
// Arbitrary lines (anything at all) for P3–P5.
// ---------------------------------------------------------------------------

const LABEL_WORDS = ['NAME', 'OF', 'FATHER', 'SEX', 'AGE', 'DATE', 'DEATH', 'CAUSE', 'BIRTHPLACE', 'COLOR', '12', '7.', '*'];
const textArb = fc.oneof(
  fc.string(),
  fc.string({ unit: 'grapheme' }),
  fc.array(fc.constantFrom(...LABEL_WORDS, ...VALUE_WORDS, '', '  '), { maxLength: 6 }).map((w) => w.join(' ')),
);
const lineArb: fc.Arbitrary<OcrLine> = fc
  .record({
    text: textArb,
    x: fc.integer({ min: -50, max: 1500 }),
    y: fc.integer({ min: -50, max: 1500 }),
    w: fc.integer({ min: 0, max: 600 }),
    h: fc.integer({ min: 0, max: 60 }),
    score: fc.oneof(fc.double({ min: 0, max: 1, noNaN: true }), fc.constant(Number.NaN)),
    empty: fc.integer({ min: 0, max: 19 }),
  })
  .map(({ text, x, y, w, h, score, empty }) => ({
    text,
    score,
    poly:
      empty === 0
        ? []
        : [
            [x, y],
            [x + w, y],
            [x + w, y + h],
            [x, y + h],
          ],
  }));
const linesArb = fc.array(lineArb, { maxLength: 25 });
const mixedLinesArb = fc.oneof(linesArb, formArb.map(formLines));

/** Sideways margin text (rule 2): box h > 1.5·w, at least 3 visible characters, often printed label words. */
const SIDEWAYS_WORDS = ['FATHER', 'MOTHER', 'NAME', 'AGE', 'SEX', 'DATE OF DEATH', 'CAUSE', '17.', 'WN B V', 'H N V I'];
const sidewaysArb: fc.Arbitrary<OcrLine> = fc
  .record({
    text: fc
      .array(fc.constantFrom(...SIDEWAYS_WORDS, ...VALUE_WORDS, ' ', '-'), { minLength: 1, maxLength: 4 })
      .map((words) => words.join(' '))
      .filter((text) => text.replace(/\s/g, '').length >= 3),
    x: fc.integer({ min: -50, max: 1500 }),
    y: fc.integer({ min: -50, max: 1500 }),
    w: fc.integer({ min: 0, max: 80 }),
    extra: fc.integer({ min: 1, max: 1400 }),
    score: scoreArb,
  })
  .map(({ text, x, y, w, extra, score }) => line(text, x, y, { w, h: Math.floor(1.5 * w) + extra, score }));

describe('certificate field locating: correctness properties', () => {
  it('the form generator exercises found fields (guards against vacuous properties)', () => {
    const forms = fc.sample(formArb, { numRuns: 300, seed: 20261120 });
    const found = new Set(
      forms.flatMap((form) => {
        const fields = locateFields(formLines(form));
        return FIELD_KEYS.filter((key) => fields[key].text !== '');
      }),
    );
    expect([...found].sort()).toEqual([...FIELD_KEYS].sort());
  });

  it('P1 shuffling the input lines changes nothing — Req 1.5, 3.4, 3.6, 3.10, 4.2', () => {
    fc.assert(
      fc.property(
        formArb.chain((form) => {
          const lines = formLines(form);
          return fc.tuple(fc.constant(lines), fc.shuffledSubarray(lines.map((_, i) => i), { minLength: lines.length }));
        }),
        ([lines, permutation]) => {
          const shuffled = permutation.map((i) => lines[i] as OcrLine);
          const original = locateFields(lines);
          const result = locateFields(shuffled);
          expect(summary(result)).toEqual(summary(original));
          for (const key of FIELD_KEYS) {
            const mapped = result[key].lineIndexes.map((i) => permutation[i] as number).sort((a, b) => a - b);
            expect(mapped).toEqual(original[key].lineIndexes);
          }
        },
      ),
      { numRuns: 200 },
    );
  });

  it('P2 translating, or scaling by 2 or 0.5, changes no text — Req 2.7, 3.5, 3.11, 4.1–4.8', () => {
    const changeArb = fc.oneof(
      fc
        .tuple(fc.integer({ min: -500, max: 500 }), fc.integer({ min: -500, max: 500 }))
        .map(([dx, dy]) => (p: Point): Point => [p[0] + dx, p[1] + dy]),
      fc.constantFrom(2, 0.5).map((k) => (p: Point): Point => [p[0] * k, p[1] * k]),
    );
    fc.assert(
      fc.property(formArb, changeArb, (form, change) => {
        const lines = formLines(form);
        const texts = (fields: CertificateFields) => FIELD_KEYS.map((key) => fields[key].text);
        expect(texts(locateFields(transform(lines, change)))).toEqual(texts(locateFields(lines)));
      }),
      { numRuns: 200 },
    );
  });

  it('P3 never invents text: every output word is part of some input line — Req 4.10, 4.13, 11.2', () => {
    fc.assert(
      fc.property(mixedLinesArb, (lines) => {
        const fields = locateFields(lines);
        for (const key of FIELD_KEYS) {
          for (const word of fields[key].text.split(' ').filter((w) => w !== '')) {
            expect(lines.some((l) => l.text.includes(word))).toBe(true);
          }
        }
      }),
      { numRuns: 300 },
    );
  });

  it('P4 needsReview === (text === "" || score < REVIEW_THRESHOLD) for every field — Req 4.11, 4.12', () => {
    fc.assert(
      fc.property(mixedLinesArb, (lines) => {
        const fields = locateFields(lines);
        expect(Object.keys(fields)).toEqual([...FIELD_KEYS]);
        for (const key of FIELD_KEYS) {
          const field = fields[key];
          expect(field.key).toBe(key);
          expect(field.needsReview).toBe(field.text === '' || field.score < REVIEW_THRESHOLD);
          expect(field.source).toBe('auto');
          if (field.text === '') {
            expect(field.score).toBe(0);
            expect(field.lineIndexes).toEqual([]);
            expect(field.box).toBeUndefined();
          }
          if (field.labelBox === undefined) expect(field.text).toBe('');
          expect(field.lineIndexes).toEqual([...new Set(field.lineIndexes)].sort((a, b) => a - b));
          for (const i of field.lineIndexes) expect(i >= 0 && i < lines.length).toBe(true);
        }
      }),
      { numRuns: 300 },
    );
  });

  it('P5 orderLines returns a permutation of the indexes — Req 5.1', () => {
    fc.assert(
      fc.property(mixedLinesArb, (lines) => {
        const order = orderLines(lines);
        expect([...order].sort((a, b) => a - b)).toEqual(lines.map((_, i) => i));
      }),
      { numRuns: 300 },
    );
  });

  it('P6 parseCertificateDate and parseAge never throw and stay in range — Req 6.2, 6.6, 6.7', () => {
    const pieces = ['Nov.', 'November', 'Sept', 'may', '3rd', '31', '32', '0', '1911', '1699', '2101', '11/3/1911',
      '13/40/1911', '1-1-1700', 'yrs.', 'mos', 'ds.', 'd', 'm', 'y', '131', '64', ',', '.', 'l9l1', '2 hrs'];
    const dateTextArb = fc.oneof(
      fc.string(),
      fc.string({ unit: 'binary' }),
      fc.array(fc.constantFrom(...pieces), { maxLength: 8 }).map((w) => w.join(' ')),
      fc.array(fc.constantFrom(...pieces), { maxLength: 8 }).map((w) => w.join('')),
    );
    const inRange = (value: number | undefined, min: number, max: number) =>
      value === undefined || (Number.isInteger(value) && value >= min && value <= max);
    fc.assert(
      fc.property(dateTextArb, (text) => {
        const date = parseCertificateDate(text);
        expect(inRange(date.year, 1700, 2100) && inRange(date.month, 1, 12) && inRange(date.day, 1, 31)).toBe(true);
        const age = parseAge(text);
        expect(inRange(age.years, 0, 130) && inRange(age.months, 0, 12) && inRange(age.days, 0, 31)).toBe(true);
        for (const value of [...Object.values(date), ...Object.values(age)]) expect(value).not.toBeUndefined();
      }),
      { numRuns: 500 },
    );
  });

  it('P7 edits and crops are well-formed — Req 5.2–5.6', () => {
    const pointArb = fc.tuple(fc.integer({ min: -200, max: 1200 }), fc.integer({ min: -200, max: 1200 }));
    const fieldArb: fc.Arbitrary<FieldSuggestion> = fc.record(
      {
        key: fc.constantFrom(...FIELD_KEYS),
        text: fc.string(),
        score: fc.double({ min: 0, max: 1, noNaN: true }),
        box: fc.record({ x: fc.nat(), y: fc.nat(), w: fc.nat(), h: fc.nat() }),
        labelBox: fc.record({ x: fc.nat(), y: fc.nat(), w: fc.nat(), h: fc.nat() }),
        lineIndexes: fc.array(fc.nat({ max: 50 })),
        needsReview: fc.boolean(),
        source: fc.constantFrom('auto' as const, 'user-box' as const, 'typed' as const),
      },
      { requiredKeys: ['key', 'text', 'score', 'lineIndexes', 'needsReview', 'source'] },
    );
    const imageArb = fc.record({ width: fc.integer({ min: 0, max: 1000 }), height: fc.integer({ min: 0, max: 1000 }) });
    fc.assert(
      fc.property(fieldArb, linesArb, pointArb, pointArb, fc.string(), imageArb, (field, cropLines, a, b, typed, image) => {
        const box = boxFromDrag(a, b);
        expect(boxFromDrag(b, a)).toEqual(box);
        expect(box.w >= 0 && box.h >= 0).toBe(true);

        const reread = applyBoxReading(field, cropLines, box);
        expect(reread.key).toBe(field.key);
        expect(reread.labelBox).toEqual(field.labelBox);
        expect(reread.box).toEqual(box);
        expect(reread.lineIndexes).toEqual([]);
        expect(reread.source).toBe('user-box');
        expect(reread.needsReview).toBe(reread.text === '' || reread.score < REVIEW_THRESHOLD);

        const typedField = applyTypedText(field, typed);
        expect(typedField).toMatchObject({ key: field.key, text: typed.trim(), score: 1, lineIndexes: [], source: 'typed' });
        expect(typedField.needsReview).toBe(typed.trim() === '');
        expect(typedField.box).toEqual(field.box);
        expect(typedField.labelBox).toEqual(field.labelBox);

        const crop: Box | null = cropRect(box, image);
        const overlaps = box.x < image.width && box.x + box.w > 0 && box.y < image.height && box.y + box.h > 0;
        if (crop === null) {
          expect(overlaps && image.width >= 1 && image.height >= 1).toBe(false);
        } else {
          expect([crop.x, crop.y, crop.w, crop.h].every(Number.isInteger)).toBe(true);
          expect(crop.w >= 1 && crop.h >= 1).toBe(true);
          expect(crop.x >= 0 && crop.y >= 0 && crop.x + crop.w <= image.width && crop.y + crop.h <= image.height).toBe(true);
          expect(crop.x <= Math.max(0, box.x) && crop.y <= Math.max(0, box.y)).toBe(true);
          expect(crop.x + crop.w >= Math.min(image.width, box.x + box.w)).toBe(true);
          expect(crop.y + crop.h >= Math.min(image.height, box.y + box.h)).toBe(true);
        }
      }),
      { numRuns: 300 },
    );
  });

  it('P8 adding sideways lines (h > 1.5·w, ≥ 3 visible characters) changes no field’s text — Req 2.2', () => {
    const insertionsArb = fc.array(fc.tuple(sidewaysArb, fc.nat()), { minLength: 1, maxLength: 12 });
    const texts = (fields: CertificateFields) => FIELD_KEYS.map((key) => fields[key].text);
    fc.assert(
      fc.property(fc.oneof(formArb.map(formLines), formArb.map(formLines), linesArb), insertionsArb, (lines, insertions) => {
        const withSideways = [...lines];
        for (const [sideways, at] of insertions) withSideways.splice(at % (withSideways.length + 1), 0, sideways);
        expect(texts(locateFields(withSideways))).toEqual(texts(locateFields(lines)));
      }),
      { numRuns: 300 },
    );
  });
});
