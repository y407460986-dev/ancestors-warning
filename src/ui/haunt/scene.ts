// Scene maths (kickoff/acceptance/11-haunting.md, R): easing, where the candle is in a picture, where a face looks,
// who watches, how far the face comes through the paper, the blackout's timeline and whether a frame is needed.
// Pure: times and positions are passed in; nothing here reads a clock or the page.

/** A box on the page, as `getBoundingClientRect()` gives it. */
export interface SceneBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** A pointer position on the page: `{ x, y }` or `[x, y]`. */
export type ScenePoint = { x: number; y: number } | readonly [number, number];

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

function pointOf(pointer: ScenePoint): [number, number] {
  if (Array.isArray(pointer)) return [Number(pointer[0]), Number(pointer[1])];
  const { x, y } = pointer as { x: number; y: number };
  return [x, y];
}

function boxOf(box: SceneBox & { x?: number; y?: number }): { left: number; top: number; width: number; height: number } {
  return {
    left: typeof box.left === 'number' ? box.left : Number(box.x),
    top: typeof box.top === 'number' ? box.top : Number(box.y),
    width: box.width,
    height: box.height,
  };
}

/** Eases `current` towards `goal` over `dtMs` with time constant `tauMs`; exactly `goal` once within 0.001. */
export function approach(current: number, goal: number, dtMs: number, tauMs: number): number {
  if (!(dtMs > 0)) return current;
  const next = current + (goal - current) * (1 - Math.exp(-dtMs / tauMs));
  return Math.abs(goal - next) <= 0.001 ? goal : next;
}

/** The pointer in the picture's face units (`unit = scale / box.height`, y up). */
export function lightIn(box: SceneBox, pointer: ScenePoint, scale: number, centerX: number, centerY: number): [number, number] {
  const b = boxOf(box);
  const [px, py] = pointOf(pointer);
  const unit = scale / b.height;
  return [(px - (b.left + b.width / 2)) * unit + centerX, (b.top + b.height / 2 - py) * unit + centerY];
}

/** Where a face in `box` looks to follow the pointer: each axis −1..1, y up. */
export function gazeTo(box: SceneBox, pointer: ScenePoint, reach = 320): [number, number] {
  const b = boxOf(box);
  const [px, py] = pointOf(pointer);
  return [clamp((px - (b.left + b.width / 2)) / reach, -1, 1), clamp((b.top + b.height / 2 - py) / reach, -1, 1)];
}

/**
 * The ids whose faces watch: the highlighted ones (as they are) when there are any, else everyone behind a finding
 * with a warning. Step 12 P5: R0 says an infection or injury is not usually a family risk, so its relatives keep
 * their eyes closed.
 */
export function watchersOf(
  findings: ReadonlyArray<{ ruleId?: string; relatives: ReadonlyArray<{ personId: string }> }>,
  highlighted: ReadonlyArray<string> | null,
): Set<string> {
  if (highlighted !== null && highlighted.length > 0) return new Set(highlighted);
  const ids = new Set<string>();
  for (const finding of findings) {
    if (finding.ruleId === 'R0') continue;
    for (const relative of finding.relatives) ids.add(relative.personId);
  }
  return ids;
}

/** How far the face comes through the paper: 0 without answers, else the share of answers already checked. */
export function faceAmount(answers: number, needChecking: number): number {
  if (!(answers > 0)) return 0;
  const share = (answers - needChecking) / answers;
  return share > 0 ? Math.min(1, share) : 0;
}

/** The blackout after a certificate is saved, in milliseconds. */
export const BLACKOUT = Object.freeze({ dim: 500, dark: 900, relight: 800, total: 2200 } as const);

/**
 * The darkest the page behind the portraits gets during the blackout: black at this opacity, which takes about 40 %
 * of the light (luminance × 0.60, under the contract's 45 %) and keeps every text pair at 4.5:1 (E5).
 */
export const VEIL_MAX = 0.2;

export type BlackoutPhase = 'dim' | 'dark' | 'relight' | 'done';

export interface BlackoutState {
  phase: BlackoutPhase;
  /** How much candle light there is (1 lit, 0 out). */
  lit: number;
  /** Whether every dead portrait has its eyes open. */
  eyes: boolean;
  /** How far the new portrait has turned from cloth to face. */
  reveal: number;
}

/** The blackout at `ms` after it starts: the candle dims, it is dark and the dead look, then the candle relights. */
export function blackoutAt(ms: number): BlackoutState {
  const t = ms > 0 ? ms : 0;
  if (t < BLACKOUT.dim) return { phase: 'dim', lit: 1 - t / BLACKOUT.dim, eyes: false, reveal: 0 };
  if (t < BLACKOUT.dim + BLACKOUT.dark) return { phase: 'dark', lit: 0, eyes: true, reveal: 0 };
  if (t < BLACKOUT.total) {
    const k = (t - BLACKOUT.dim - BLACKOUT.dark) / BLACKOUT.relight;
    return { phase: 'relight', lit: k, eyes: true, reveal: k };
  }
  return { phase: 'done', lit: 1, eyes: false, reveal: 1 };
}

export interface FrameState {
  pageVisible: boolean;
  reducedMotion: boolean;
  anyOnScreen: boolean;
  /** Something is still easing towards its goal (or waits for its first draw). */
  settling: boolean;
  blackout: boolean;
  /** The covered face in the header is on screen. */
  breathing: boolean;
  msSincePointer: number;
  msSinceDraw: number;
}

/** Whether to draw a frame now. A resting page with nothing breathing on screen draws nothing. */
export function needsFrame({ pageVisible, reducedMotion, anyOnScreen, settling, blackout, breathing, msSincePointer, msSinceDraw }: FrameState): boolean {
  if (!pageVisible || !anyOnScreen || reducedMotion) return false;
  if (blackout || settling || msSincePointer <= 1500) return true;
  return breathing && msSinceDraw >= 48;
}
