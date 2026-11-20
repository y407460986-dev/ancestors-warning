import { describe, expect, it } from 'vitest';
import { applyBoxReading, applyTypedText, locateFields } from './index';
import type { FieldSuggestion } from './index';
import { hand, line } from './test-fixtures';

const found: FieldSuggestion = locateFields([line('SEX', 100, 100), hand('Mal', 200, 95, { score: 0.5 })]).sex;

describe('applyBoxReading', () => {
  const box = { x: 190, y: 90, w: 80, h: 40 };

  it('joins the crop lines in reading order and takes the lowest score', () => {
    const result = applyBoxReading(found, [hand('Carcinoma', 0, 50, { score: 0.95 }), hand('  of   the  ', 0, 0), hand('Colon', 200, 50, { score: 0.9 })], box);
    expect(result).toEqual({
      key: 'sex',
      text: 'of the Carcinoma Colon',
      score: 0.9,
      box,
      labelBox: found.labelBox,
      lineIndexes: [],
      needsReview: false,
      source: 'user-box',
    });
  });

  it('skips empty lines and flags a low score or no text', () => {
    expect(applyBoxReading(found, [hand('Male', 0, 0, { score: 0.8 }), hand('   ', 100, 0, { score: 0.1 })], box)).toMatchObject({
      text: 'Male',
      score: 0.8,
      needsReview: true,
    });
    expect(applyBoxReading(found, [], box)).toMatchObject({ text: '', score: 0, needsReview: true, source: 'user-box' });
  });

  it('works for a field whose label was never found (no labelBox)', () => {
    const missing: FieldSuggestion = { key: 'age', text: '', score: 0, lineIndexes: [], needsReview: true, source: 'auto' };
    const result = applyBoxReading(missing, [hand('64', 0, 0)], box);
    expect(result.labelBox).toBeUndefined();
    expect(result.text).toBe('64');
  });

  it('does not change the original field', () => {
    const before = structuredClone(found);
    applyBoxReading(found, [hand('Male', 0, 0)], box);
    expect(found).toEqual(before);
  });
});

describe('applyTypedText', () => {
  it('trims the text, trusts it fully and keeps the boxes', () => {
    expect(applyTypedText(found, '  Male  ')).toEqual({
      key: 'sex',
      text: 'Male',
      score: 1,
      box: found.box,
      labelBox: found.labelBox,
      lineIndexes: [],
      needsReview: false,
      source: 'typed',
    });
  });

  it('flags typed text that is empty', () => {
    expect(applyTypedText(found, '   ')).toMatchObject({ text: '', score: 1, needsReview: true, source: 'typed' });
  });
});
