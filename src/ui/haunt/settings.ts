// The numbers of the pieces (kickoff/acceptance/11-haunting.md, C): sizes, lights and timings of the portraits, the
// covered face in the header and the paper sheets. Pure constants and one pure function of time (the flicker).

/** Every portrait is baked at this size, scale and centre (face units). */
export const PORTRAIT = Object.freeze({ width: 160, height: 208, scale: 2.28, centerX: 0, centerY: 0.1 } as const);

/** The CSS size of a portrait frame, in pixels (`list` is 60 × 78 below 420 px, by CSS). */
export const PORTRAIT_SIZE = Object.freeze({ tree: [150, 196], list: [76, 99] } as const);

/** The light on portraits: `lit` (+ more for the living) times the flicker, and the ambient light by kind. */
export const PORTRAIT_LIGHT = Object.freeze({
  lit: 1.1,
  living: 0.18,
  ambient: Object.freeze({ dead: 0.3, covered: 0.5, living: 0.42 } as const),
  day: 0.95,
  dimmedLit: 0.25,
  dimmedAmbient: 0.35,
} as const);

/** How quickly gaze, eyelids and reveals follow their goals (ms). */
export const PORTRAIT_TAU = 180;

/** The light under reduced motion (face units): a still candle up and to the right. */
export const STILL_LIGHT: readonly [number, number] = Object.freeze([0.6, 0.9] as [number, number]);

/** The breathing cloth behind the header. */
export const SCENE = Object.freeze({
  seed: 0.4,
  width: 400,
  height: 220,
  scale: 2.5,
  centerX: 0,
  centerY: -0.35,
  lit: 1.1,
  ambient: 0.5,
  /** `0.5 + 0.5·sin(breath·seconds)` mixes `cloth` and `cloth-breath`. */
  breath: 1.25,
} as const);

/** Behind the normal header the scene's light is multiplied by this… */
export const HEADER_LIGHT = 0.38;
/** …and every colour channel is held below this soft ceiling, so header text keeps 4.5:1 (design.md H5). */
export const HEADER_CEILING = 0.26;

/** The paper sheet of the reader: baked this many pixels high, its height covering `scale` face units. */
export const PAPER = Object.freeze({
  bakeHeight: 160,
  scale: 2.4,
  seed: 0.27,
  /** Narrower than this many face units, the face is centred; wider, it sits on the right. */
  narrow: 2.6,
  /** How far the face's middle stays from the right edge, in face units. */
  fromRight: 1.5,
  /** Sheets are re-baked when their width changes by this many face units. */
  widthStep: 0.25,
  ambient: 0.35,
  tau: 400,
} as const);

/** The amount the face comes through the paper while the page is read (S). */
export const READING_AMOUNT = Object.freeze({ download: 0.25, starting: 0.3, reading: 0.45 } as const);

/** The candle's flicker at `seconds`: between 0.9 and 1 (at most 10 %), slower than three times a second (E2). */
export function flicker(seconds: number): number {
  const t = Number.isFinite(seconds) ? seconds : 0;
  return 0.95 + 0.05 * (0.6 * Math.sin(2 * Math.PI * 0.7 * t) + 0.4 * Math.sin(2 * Math.PI * 1.3 * t + 1));
}

/** Where the face sits on a paper sheet `units` face units wide: the face point at the sheet's middle. */
export function paperCenterX(units: number): number {
  if (!(units >= PAPER.narrow)) return 0;
  const shift = units / 2 - PAPER.fromRight;
  return shift > 0 ? -shift : 0;
}
