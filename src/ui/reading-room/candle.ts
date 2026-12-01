// Step 13 A2: where the candle is over the desk and how bright it burns. Pure: the time and the pointer come in.
// Coordinates are fractions of the sheet (x to the right, y down), the height a fraction of the sheet's height.

export interface Candle {
  x: number;
  y: number;
  /** Height over the paper: low (0.115) rakes across it; higher lights it more evenly. */
  z: number;
}

export interface CandleInput {
  /** Where the pointer is over the desk, or null when it is not over the desk. */
  pointer: { x: number; y: number } | null;
  /** Milliseconds since the pointer last moved over the desk. */
  sinceMove: number;
  /** Milliseconds since the page started (the time of the frame). */
  now: number;
}

/** The candle's height at rest: low over the paper, so the folds and the pen strokes catch the light (A2). */
export const LOW = 0.115;
/** After this long without a pointer move the candle drifts by itself (A2). */
export const DRIFT_AFTER_MS = 2600;
/** Where the candle stands under reduced motion: over the name line (A4). */
export const STILL: Candle = { x: 0.4, y: 0.24, z: LOW };

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** The slow path the candle takes when nobody holds it. */
export function driftAt(now: number): { x: number; y: number } {
  const s = now / 1000;
  return { x: 0.5 + 0.3 * Math.sin(s * 0.21), y: 0.44 + 0.22 * Math.sin(s * 0.29 + 1.3) };
}

/** One step of the candle towards where it should be: the pointer at once, the drift slowly. */
export function stepCandle(candle: Candle, input: CandleInput, dt: number): Candle {
  const held = input.pointer !== null && input.sinceMove < DRIFT_AFTER_MS;
  const target = held && input.pointer !== null ? input.pointer : driftAt(input.now);
  const step = Math.max(0, Math.min(0.1, dt));
  const k = 1 - Math.exp(-step * (held ? 10 : 1.4));
  const z = candle.z + (LOW - candle.z) * (1 - Math.exp(-step * 2.5));
  return { x: clamp01(candle.x + (target.x - candle.x) * k), y: clamp01(candle.y + (target.y - candle.y) * k), z };
}

function smoothNoise(t: number): number {
  const i = Math.floor(t);
  const f = t - i;
  const u = f * f * (3 - 2 * f);
  const at = (n: number) => {
    const s = Math.sin(n * 127.1) * 43758.5453;
    return s - Math.floor(s);
  };
  return at(i) * (1 - u) + at(i + 1) * u;
}

/** The flame's brightness: 1 ± at most 6 % (Step 11 E: a flicker of at most 10 %). */
export function flicker(now: number): number {
  const s = now / 1000;
  return 1 + 0.045 * (smoothNoise(s * 2.1) * 2 - 1) + 0.015 * Math.sin(s * 13);
}
