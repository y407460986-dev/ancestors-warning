// The two ways a user fixes a field: draw a box to re-read it, or type the value.
import { orderLines } from './geometry';
import { REVIEW_THRESHOLD } from './phrases';
import type { Box, FieldSuggestion, OcrLine } from './types';

function withoutBoxes(field: FieldSuggestion): Omit<FieldSuggestion, 'box' | 'labelBox'> {
  const { box: _box, labelBox: _labelBox, ...rest } = field;
  return rest;
}

/** The field re-read from the lines OCR found inside the user's box (lines of the crop, in any order). */
export function applyBoxReading(field: FieldSuggestion, cropLines: readonly OcrLine[], box: Box): FieldSuggestion {
  const used = orderLines(cropLines)
    .map((index) => cropLines[index] as OcrLine)
    .map((line) => ({ text: line.text.trim().replace(/\s+/g, ' '), score: line.score }))
    .filter((line) => line.text !== '');
  const text = used.map((line) => line.text).join(' ');
  const scores = used.map((line) => (Number.isFinite(line.score) ? line.score : 0));
  const score = scores.length === 0 ? 0 : Math.min(...scores);

  const result: FieldSuggestion = {
    ...withoutBoxes(field),
    text,
    score,
    box: { ...box },
    lineIndexes: [],
    needsReview: text === '' || score < REVIEW_THRESHOLD,
    source: 'user-box',
  };
  if (field.labelBox !== undefined) result.labelBox = { ...field.labelBox };
  return result;
}

/** The field as typed by the user. */
export function applyTypedText(field: FieldSuggestion, text: string): FieldSuggestion {
  const trimmed = text.trim();
  const result: FieldSuggestion = {
    ...withoutBoxes(field),
    text: trimmed,
    score: 1,
    lineIndexes: [],
    needsReview: trimmed === '',
    source: 'typed',
  };
  if (field.box !== undefined) result.box = { ...field.box };
  if (field.labelBox !== undefined) result.labelBox = { ...field.labelBox };
  return result;
}
