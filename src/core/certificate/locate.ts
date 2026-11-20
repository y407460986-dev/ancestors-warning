// locateFields: the handwriting beside or below each printed label (Step 05b rules 10–15). Pure and deterministic:
// every distance is relative to h (the label's line height, capped at 1.5× the page's median line height), and
// every sort ends on an index tie-break.
import { unionBoxes } from './geometry';
import { analyzeLabels, isMarkerPhrase, readingPositions } from './labels';
import type { LabelAnalysis, Match } from './labels';
import {
  DATE_AGE_FIELDS,
  DATE_AGE_WORDS,
  EDGE_CHARACTERS,
  FIELD_KEYS,
  MULTILINE_FIELDS,
  REVIEW_THRESHOLD,
  UNIT_WORD_FIELDS,
} from './phrases';
import { boundedLevenshtein, lineInfo, pageLineHeight, tokenBox } from './tokens';
import type { LineInfo, Token } from './tokens';
import type { CertificateFields, FieldKey, FieldSuggestion, OcrLine } from './types';

const UNIT_WORDS: ReadonlySet<string> = new Set(DATE_AGE_WORDS);
const LONG_UNIT_WORDS: readonly string[] = DATE_AGE_WORDS.filter((word) => word.length >= 5);
const EDGE_SET: ReadonlySet<string> = new Set([' ', ...EDGE_CHARACTERS]);
const DIGIT = /[0-9]/;

/** Strips leading and trailing spaces and characters from `.,:;*()[]-_'"`. */
export function stripEdges(text: string): string {
  let start = 0;
  let end = text.length;
  while (start < end && EDGE_SET.has(text[start] as string)) start++;
  while (end > start && EDGE_SET.has(text[end - 1] as string)) end--;
  return text.slice(start, end);
}

/** Rule 15.1: a unit word normalizes to an entry of DATE_AGE_WORDS, or is 1 edit from an entry of ≥ 5 letters. */
export function isUnitWord(norm: string): boolean {
  return UNIT_WORDS.has(norm) || LONG_UNIT_WORDS.some((word) => boundedLevenshtein(norm, word, 1) <= 1);
}

function emptySuggestion(key: FieldKey): FieldSuggestion {
  return { key, text: '', score: 0, lineIndexes: [], needsReview: true, source: 'auto' };
}

interface Page {
  /** Every input line, by input index (sideways lines included, but they have no tokens). */
  readonly all: readonly LineInfo[];
  /** The lines that take part: not sideways (rule 2). */
  readonly lines: readonly LineInfo[];
  readonly medianH: number;
  readonly analysis: LabelAnalysis;
}

/** Rule 13.3: by x0; ties go line top, line index, token position. */
function tokenComparer(all: readonly LineInfo[]) {
  return (a: Token, b: Token): number =>
    a.x0 - b.x0 || (all[a.line] as LineInfo).box.y - (all[b.line] as LineInfo).box.y || a.line - b.line || a.pos - b.pos;
}

/** Rule 10.2: tokens that end values for this label: other field matches, stop matches and item markers. */
function labelTokensFor(analysis: LabelAnalysis, label: Match): Set<Token> {
  const set = new Set<Token>(analysis.itemMarkers);
  for (const match of analysis.matches) {
    if (match === label || match.def.kind === 'filler') continue;
    for (const token of match.tokens) set.add(token);
  }
  return set;
}

/** Rule 14.3: rows of candidate lines; a line joins when cy ≤ cy(first) + 0.5·min(h(first), h). */
function belowRows(candidates: readonly LineInfo[], h: number): LineInfo[][] {
  const sorted = [...candidates].sort((a, b) => a.cy - b.cy || a.box.x - b.box.x || a.index - b.index);
  const rows: LineInfo[][] = [];
  let limit = -Infinity;
  for (const line of sorted) {
    const current = rows[rows.length - 1];
    if (current !== undefined && line.cy <= limit) {
      current.push(line);
    } else {
      rows.push([line]);
      limit = line.cy + 0.5 * Math.min(line.box.h, h);
    }
  }
  return rows;
}

function locateField(key: FieldKey, page: Page): FieldSuggestion {
  const { all, lines, medianH, analysis } = page;
  const label = analysis.labels[key];
  if (label === undefined) return emptySuggestion(key);

  // Rule 10: label box and the distances measured from it.
  const labelBox = unionBoxes(label.tokens.map(tokenBox));
  if (labelBox === undefined) return emptySuggestion(key);
  const firstToken = label.tokens[0] as Token;
  const firstLine = all[firstToken.line] as LineInfo;
  const h = Math.min(firstLine.box.h, 1.5 * medianH);
  const R = labelBox.x + labelBox.w;
  const T = labelBox.y;
  const B = labelBox.y + labelBox.h;
  const LC = T + labelBox.h / 2;
  const labelTokens = labelTokensFor(analysis, label);
  const byX = tokenComparer(all);

  /** Position of this label's last token on each of its lines ("after the label" on that line). */
  const lastOwnPos = new Map<number, number>();
  for (const token of label.tokens) lastOwnPos.set(token.line, Math.max(lastOwnPos.get(token.line) ?? -1, token.pos));
  const afterLabel = (token: Token): boolean => {
    const last = lastOwnPos.get(token.line);
    return last === undefined || token.pos > last;
  };

  // Rule 15.1: keep test.
  const dropUnits = UNIT_WORD_FIELDS.includes(key);
  const keep = (token: Token): boolean =>
    token.norm !== '' &&
    !analysis.matchOf.has(token) &&
    !analysis.itemMarkers.has(token) &&
    !analysis.fillerItems.has(token) &&
    !(dropUnits && isUnitWord(token.norm)) &&
    !(key === 'age' && !DIGIT.test(token.text));

  // Rule 12: stopX.
  let stopX = Infinity;
  for (const line of lines) {
    if (line.cy < T || line.cy > B) continue;
    for (const token of line.tokens) if (labelTokens.has(token) && token.x0 > R) stopX = Math.min(stopX, token.x0);
  }
  if (!isMarkerPhrase(label.def.phrase) && LC > analysis.topMarkerCy) {
    for (const marker of analysis.markers) {
      const x0 = (marker.tokens[0] as Token).x0;
      if (x0 > R) stopX = Math.min(stopX, x0 - 2 * h);
    }
  }

  // Rule 13: beside words.
  const besideCandidates: Token[] = [];
  for (const line of lines) {
    if (line.cy < LC - 0.6 * h || line.cy > LC + 0.6 * h) continue;
    for (const token of line.tokens) {
      if (!afterLabel(token) || labelTokens.has(token)) continue;
      if (token.x0 >= R - h && token.x0 < stopX) besideCandidates.push(token);
    }
  }
  besideCandidates.sort(byX);
  const labelLineIndexes = [...lastOwnPos.keys()];
  const taken: Token[] = [];
  for (const token of besideCandidates.filter(keep)) {
    const previous = taken[taken.length - 1];
    if (previous === undefined) {
      let leftEnd = R;
      for (const index of new Set([token.line, ...labelLineIndexes])) {
        for (const other of (all[index] as LineInfo).tokens) {
          if (other !== token && other.x1 <= token.x0) leftEnd = Math.max(leftEnd, other.x1);
        }
      }
      if (token.x0 - leftEnd > 10 * h) break;
    } else if (token.x0 - previous.x1 > 4 * h) {
      break;
    }
    taken.push(token);
  }

  // Rule 14: below words.
  const multiline = MULTILINE_FIELDS.includes(key);
  if (multiline || taken.length === 0) {
    let segX = firstLine.box.x;
    let segPos = -1;
    for (const token of firstLine.tokens) {
      if (token.pos < firstToken.pos && token.pos > segPos && labelTokens.has(token)) {
        segPos = token.pos;
        segX = token.x1;
      }
    }
    const leftX = Math.min(segX, firstToken.x0) - 2 * h;
    const eligible = (token: Token): boolean => token.x0 >= leftX && token.x0 < stopX && afterLabel(token);
    const candidates = lines.filter(
      (line) => line.cy > LC + 0.6 * h && line.cy <= B + 12 * h && line.tokens.some(eligible),
    );

    const stopsAtEmptyRow = DATE_AGE_FIELDS.includes(key);
    let prevCy = Math.max(B, LC + 0.6 * h);
    let colStop = stopX;
    walk: for (const row of belowRows(candidates, h)) {
      const rowCy = (row[0] as LineInfo).cy;
      if (rowCy > prevCy + 4 * h) break;
      prevCy = rowCy;
      const tokens = row
        .flatMap((line) => line.tokens)
        .filter((token) => eligible(token) && token.x0 < colStop)
        .sort(byX);
      let rowWords = 0;
      for (const token of tokens) {
        if (labelTokens.has(token)) {
          if (token.x0 <= R + 4 * h) break walk;
          colStop = token.x0; // printed text to the right ("If LESS than 1 day") narrows the column
          break;
        }
        if (keep(token)) {
          taken.push(token);
          rowWords++;
        }
      }
      if (!multiline && rowWords > 0) break;
      if (stopsAtEmptyRow && rowWords === 0 && taken.length > 0) break;
    }
  }

  // Rule 15: cleaning.
  const words = key === 'sex' ? taken.slice(0, 1) : taken;
  const lineIndexes = [...new Set(words.map((token) => token.line))].sort((a, b) => a - b);
  const text = stripEdges(words.map((token) => token.text).join(' '));
  const score = lineIndexes.length === 0 ? 0 : Math.min(...lineIndexes.map((index) => (all[index] as LineInfo).score));
  const box = unionBoxes(words.map(tokenBox));

  const suggestion: FieldSuggestion = {
    key,
    text,
    score: text === '' ? 0 : score,
    labelBox,
    lineIndexes: text === '' ? [] : lineIndexes,
    needsReview: text === '' || score < REVIEW_THRESHOLD,
    source: 'auto',
  };
  if (box !== undefined && text !== '') suggestion.box = box;
  return suggestion;
}

/** Suggests the 12 certificate fields from OCR lines, using the printed labels of the form. */
export function locateFields(input: readonly OcrLine[]): CertificateFields {
  const all = input.map(lineInfo);
  const lines = all.filter((line) => !line.sideways);
  const byIndex = new Map(lines.map((line) => [line.index, line]));
  const analysis = analyzeLabels(lines, byIndex, readingPositions(lines));
  const page: Page = { all, lines, medianH: pageLineHeight(lines), analysis };
  const fields = {} as CertificateFields;
  for (const key of FIELD_KEYS) fields[key] = locateField(key, page);
  return fields;
}
