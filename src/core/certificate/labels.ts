// Finds the printed labels on the form (Step 05b rules 6–11): one-line phrase matches, two-line field labels, item
// markers, bare BIRTHPLACE reassignment, the label chosen for each field, and the right-column markers.
import { groupRows } from './geometry';
import {
  FIELD_KEYS,
  FIELD_LABELS,
  NUMBERED_NAME_LABEL,
  PRINTED_FILLERS,
  RIGHT_COLUMN_MARKERS,
  STOP_LABELS,
} from './phrases';
import { wordMatches } from './tokens';
import type { LineInfo, Token } from './tokens';
import type { FieldKey } from './types';

export type MatchKind = 'field' | 'stop' | 'filler';

export interface PhraseDef {
  readonly kind: MatchKind;
  readonly key?: FieldKey;
  /** FIELD_KEYS index for field labels; FIELD_KEYS.length for stop labels and fillers ("non-field phrases last"). */
  readonly keyRank: number;
  /** Position in the phrase list order: FIELD_LABELS (FIELD_KEYS order), NUMBERED_NAME_LABEL, STOP_LABELS, PRINTED_FILLERS. */
  readonly order: number;
  readonly phrase: string;
  readonly words: readonly string[];
  /** NUMBERED_NAME_LABEL: counts only right after a 1–2 digit token (rule 6.2). */
  readonly numbered: boolean;
  /** Rule 5: a phrase word needs this many letters for a 1-edit match (6 for a one-word stop label, else 5). */
  readonly minFuzzyLength: number;
}

export interface Match {
  readonly def: PhraseDef;
  /** Matched tokens in reading order (line A then line B for a two-line label). */
  readonly tokens: readonly Token[];
  readonly twoLine: boolean;
}

export interface LabelAnalysis {
  /** Accepted field, stop and filler matches after two-line resolution. */
  readonly matches: readonly Match[];
  /** The match each matched token belongs to. */
  readonly matchOf: ReadonlyMap<Token, Match>;
  /** The field of every field match, after rule 9 (bare BIRTHPLACE may become a parent's birthplace). */
  readonly fieldOf: ReadonlyMap<Match, FieldKey>;
  /** Rule 8: item markers (label tokens that end values but are never part of a labelBox). */
  readonly itemMarkers: ReadonlySet<Token>;
  /** Rule 8: item tokens followed by a filler, treated as fillers. */
  readonly fillerItems: ReadonlySet<Token>;
  /** The chosen label of each field that has one (rule 10). */
  readonly labels: Readonly<Partial<Record<FieldKey, Match>>>;
  /** Rule 11: accepted field and stop matches whose phrase is in RIGHT_COLUMN_MARKERS. */
  readonly markers: readonly Match[];
  /** Rule 11: the smallest cy of the line of a marker's first token (+∞ if none). */
  readonly topMarkerCy: number;
}

const KIND_RANK: Record<MatchKind, number> = { field: 0, stop: 1, filler: 2 };
const MARKER_PHRASES: ReadonlySet<string> = new Set(RIGHT_COLUMN_MARKERS);
const ONE_OR_TWO_DIGITS = /^\d{1,2}$/;
const NUMBER_ITEM_TEXT = /^\d{1,2}[a-z][.)]?$/i;
const LETTER_ITEM_TEXTS = [/^\(?[a-hA-H][.)]$/, /^\([a-hA-H]\)$/];
const LONE_ITEM_NUMBER = /^\d{1,2}\.?$/;

function definitions(): PhraseDef[] {
  const defs: PhraseDef[] = [];
  const add = (kind: MatchKind, phrase: string, keyRank: number, key?: FieldKey, numbered = false) => {
    const words = phrase.split(' ');
    const minFuzzyLength = kind === 'stop' && words.length === 1 ? 6 : 5;
    const def: PhraseDef = { kind, keyRank, order: defs.length, phrase, words, numbered, minFuzzyLength };
    defs.push(key === undefined ? def : { ...def, key });
  };
  FIELD_KEYS.forEach((key, keyIndex) => {
    for (const phrase of FIELD_LABELS[key]) add('field', phrase, keyIndex, key);
  });
  add('field', NUMBERED_NAME_LABEL, FIELD_KEYS.indexOf('fatherName'), 'fatherName', true);
  for (const phrase of STOP_LABELS) add('stop', phrase, FIELD_KEYS.length);
  for (const phrase of PRINTED_FILLERS) add('filler', phrase, FIELD_KEYS.length);
  return defs;
}

const DEFINITIONS: readonly PhraseDef[] = definitions();
const TWO_LINE_DEFINITIONS: readonly PhraseDef[] = DEFINITIONS.filter(
  (def) => def.kind === 'field' && def.words.length >= 2,
);

export function isMarkerPhrase(phrase: string): boolean {
  return MARKER_PHRASES.has(phrase);
}

function allMatch(def: PhraseDef, tokens: readonly Token[]): boolean {
  return def.words.every((word, i) => wordMatches(word, (tokens[i] as Token).norm, def.minFuzzyLength));
}

/** Rule 6: every phrase on one line's non-empty tokens, accepted longest first, skipping candidates that overlap. */
function oneLineMatches(line: LineInfo): Match[] {
  const words = line.words;
  const candidates: Array<{ def: PhraseDef; start: number }> = [];
  for (const def of DEFINITIONS) {
    const n = def.words.length;
    for (let start = 0; start + n <= words.length; start++) {
      if (def.numbered && !(start > 0 && ONE_OR_TWO_DIGITS.test((words[start - 1] as Token).norm))) continue;
      if (allMatch(def, words.slice(start, start + n))) candidates.push({ def, start });
    }
  }
  candidates.sort(
    (a, b) =>
      b.def.words.length - a.def.words.length ||
      KIND_RANK[a.def.kind] - KIND_RANK[b.def.kind] ||
      a.def.keyRank - b.def.keyRank ||
      a.def.order - b.def.order ||
      a.start - b.start,
  );

  const used = new Set<Token>();
  const accepted: Match[] = [];
  for (const { def, start } of candidates) {
    const tokens = words.slice(start, start + def.words.length);
    if (tokens.some((token) => used.has(token))) continue;
    for (const token of tokens) used.add(token);
    accepted.push({ def, tokens, twoLine: false });
  }
  return accepted;
}

/** Rule 7.1: line B is under line A. */
export function isUnder(a: LineInfo, b: LineInfo): boolean {
  const h = a.box.h;
  return b.cy > a.cy + 0.5 * h && b.box.y - (a.box.y + a.box.h) <= h;
}

interface TwoLineCandidate {
  readonly match: Match;
  readonly aPosition: number;
  readonly start: number;
  readonly bPosition: number;
}

/** Rule 7.2–7.4: the two-line candidates of all line pairs, in acceptance order. */
function twoLineCandidates(lines: readonly LineInfo[], position: ReadonlyMap<number, number>): TwoLineCandidate[] {
  const candidates: TwoLineCandidate[] = [];
  for (const a of lines) {
    if (a.words.length === 0) continue;
    for (const b of lines) {
      if (b === a || b.words.length === 0 || !isUnder(a, b)) continue;
      for (const def of TWO_LINE_DEFINITIONS) {
        const n = def.words.length;
        for (let m = 1; m < n; m++) {
          const start = a.words.length - m;
          if (start < 0 || b.words.length < n - m) continue;
          const first = a.words[start] as Token;
          if (Math.abs(b.box.x - first.x0) > 1.5 * a.box.h) continue;
          const tokens = [...a.words.slice(start), ...b.words.slice(0, n - m)];
          if (!allMatch(def, tokens)) continue;
          candidates.push({
            match: { def, tokens, twoLine: true },
            aPosition: position.get(a.index) ?? 0,
            start,
            bPosition: position.get(b.index) ?? 0,
          });
        }
      }
    }
  }
  // Ties: FIELD_KEYS order, phrase list order, orderLines position of A, then s. The contract gives no tie-break
  // between two lines B under the same A; B's orderLines position decides (design.md, "Contract issues found", C4).
  candidates.sort(
    (x, y) =>
      y.match.def.words.length - x.match.def.words.length ||
      x.match.def.keyRank - y.match.def.keyRank ||
      x.match.def.order - y.match.def.order ||
      x.aPosition - y.aPosition ||
      x.start - y.start ||
      x.bPosition - y.bPosition,
  );
  return candidates;
}

/** Reading position (orderLines order) of every given line. */
export function readingPositions(lines: readonly LineInfo[]): Map<number, number> {
  const boxes: LineInfo['box'][] = [];
  for (const line of lines) boxes[line.index] = line.box;
  const order = groupRows(
    lines.map((line) => line.index),
    boxes,
  ).flat();
  return new Map(order.map((index, position) => [index, position]));
}

function isNumberMarker(token: Token): boolean {
  return ONE_OR_TWO_DIGITS.test(token.norm) || NUMBER_ITEM_TEXT.test(token.text);
}

function isLetterMarker(token: Token): boolean {
  return LETTER_ITEM_TEXTS.some((pattern) => pattern.test(token.text));
}

/**
 * Analyses the label structure of the page. `lines` are the lines that take part (not sideways), `byIndex` maps a
 * line index to its line, and `position` gives each line's orderLines position.
 */
export function analyzeLabels(
  lines: readonly LineInfo[],
  byIndex: ReadonlyMap<number, LineInfo>,
  position: ReadonlyMap<number, number>,
): LabelAnalysis {
  const lineOf = (token: Token): LineInfo => byIndex.get(token.line) as LineInfo;
  const tokenOrder = (a: Token, b: Token): number =>
    (position.get(a.line) ?? 0) - (position.get(b.line) ?? 0) || a.pos - b.pos;

  // Rule 6: one-line matches.
  let oneLine: Match[] = lines.flatMap(oneLineMatches);

  // Rule 7: two-line field labels, accepted only over shorter one-line matches.
  const twoLine: Match[] = [];
  const twoLineTokens = new Set<Token>();
  for (const { match } of twoLineCandidates(lines, position)) {
    if (match.tokens.some((token) => twoLineTokens.has(token))) continue;
    const tokens = new Set(match.tokens);
    const overlapping = oneLine.filter((other) => other.tokens.some((token) => tokens.has(token)));
    if (overlapping.some((other) => other.def.words.length >= match.def.words.length)) continue;
    oneLine = oneLine.filter((other) => !overlapping.includes(other));
    twoLine.push(match);
    for (const token of match.tokens) twoLineTokens.add(token);
  }
  const matches = [...oneLine, ...twoLine];
  const matchOf = new Map<Token, Match>();
  for (const match of matches) for (const token of match.tokens) matchOf.set(token, match);
  const kindOf = (token: Token | undefined): MatchKind | undefined =>
    token === undefined ? undefined : matchOf.get(token)?.def.kind;

  // Rule 8: item markers ("10." in "10. NAME OF", "(a)" in "(a) FULL NAME") and item fillers.
  const itemMarkers = new Set<Token>();
  const fillerItems = new Set<Token>();
  for (const line of lines) {
    line.words.forEach((token, i) => {
      if (matchOf.has(token) || !(isNumberMarker(token) || isLetterMarker(token))) return;
      const next = line.words[i + 1];
      if (next === undefined) return;
      if (i > 0 && kindOf(line.words[i - 1]) === 'field') return;
      const nextKind = kindOf(next);
      if (nextKind === 'field' || nextKind === 'stop') itemMarkers.add(token);
      else if (nextKind === 'filler') fillerItems.add(token);
    });
  }
  // Rule 8, lone item number: "17." on its own line beside "I HEREBY CERTIFY".
  for (const a of lines) {
    const only = a.words[0];
    // "a line whose only non-empty token is plain and whose text is 1–2 digits with an optional '.'" (C6).
    if (a.words.length !== 1 || only === undefined || matchOf.has(only) || !LONE_ITEM_NUMBER.test(a.text)) continue;
    let nearest: LineInfo | undefined;
    for (const other of lines) {
      if (other === a || other.words.length === 0) continue;
      if (!(other.box.x > a.box.x + a.box.w - 1) || Math.abs(other.cy - a.cy) > 0.5 * a.box.h) continue;
      // Nearest = smallest box.x; ties go to the lower line index.
      if (nearest === undefined || (other.box.x - nearest.box.x || other.index - nearest.index) < 0) nearest = other;
    }
    const kind = kindOf(nearest?.words[0]);
    if (kind === 'field' || kind === 'stop') itemMarkers.add(only);
  }

  // Rule 9: a bare BIRTHPLACE under a father's or mother's name label is that parent's birthplace.
  const fieldOf = new Map<Match, FieldKey>();
  for (const match of matches) if (match.def.key !== undefined) fieldOf.set(match, match.def.key);
  for (const match of oneLine) {
    if (match.def.kind !== 'field' || match.def.phrase !== 'BIRTHPLACE') continue;
    const token = match.tokens[0] as Token;
    const { cy } = lineOf(token);
    const h = lineOf(token).box.h;
    let best: { match: Match; ocy: number; dx: number } | undefined;
    for (const other of matches) {
      if (other === match || other.def.kind !== 'field') continue;
      const ocy = lineOf(other.tokens[other.tokens.length - 1] as Token).cy;
      const dx = Math.abs((other.tokens[0] as Token).x0 - token.x0);
      if (!(ocy < cy - 0.5 * h) || !(cy - ocy <= 6 * h) || !(dx <= 3 * h)) continue;
      // Largest ocy, then smallest x difference; a remaining tie goes to reading order (contract issue C5).
      const order =
        best === undefined
          ? -1
          : best.ocy - ocy || dx - best.dx || tokenOrder(other.tokens[0] as Token, best.match.tokens[0] as Token);
      if (order < 0) best = { match: other, ocy, dx };
    }
    if (best?.match.def.key === 'fatherName') fieldOf.set(match, 'fatherBirthplace');
    else if (best?.match.def.key === 'motherMaidenName') fieldOf.set(match, 'motherBirthplace');
  }

  // Rule 10: the label of each field: most words, then reading order of its first token.
  const labels: Partial<Record<FieldKey, Match>> = {};
  for (const key of FIELD_KEYS) {
    const own = matches.filter((match) => fieldOf.get(match) === key);
    own.sort(
      (a, b) => b.def.words.length - a.def.words.length || tokenOrder(a.tokens[0] as Token, b.tokens[0] as Token),
    );
    const best = own[0];
    if (best !== undefined) labels[key] = best;
  }

  // Rule 11: right-column markers.
  const markers = matches.filter((match) => match.def.kind !== 'filler' && isMarkerPhrase(match.def.phrase));
  const topMarkerCy = Math.min(Infinity, ...markers.map((match) => lineOf(match.tokens[0] as Token).cy));

  return { matches, matchOf, fieldOf, itemMarkers, fillerItems, labels, markers, topMarkerCy };
}
