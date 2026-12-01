// One light, two ways (kickoff/acceptance/11-haunting.md, R): `shade` lights baked bytes on the CPU, for browsers
// without WebGL (or after the WebGL context is lost); shader.ts does the same on the GPU every frame. Pure maths.
import { HEIGHT_SCALE } from './bake';

export interface ShadeOptions {
  width: number;
  height: number;
  /** Face units across the picture's height, and the face point at its middle (as when it was baked). */
  scale: number;
  centerX: number;
  centerY: number;
  /** Where the candle is, in face units; it hangs 0.95 above the picture. */
  light: [number, number];
  lit: number;
  ambient: number;
  /** How far the eyes are open (`EYE_OPENNESS`), or null for a picture without eyes. */
  open: number | null;
  tone: 'silver' | 'warm' | 'paper';
  day: boolean;
}

/** The light from below that keeps faces from going fully black: (0, −0.9216, 0.3871). */
const UNDER = [0, -0.9216, 0.3871] as const;
const SILVER_DARK = [0.012, 0.016, 0.02] as const;
const SILVER_LIGHT = [0.83, 0.92, 0.94] as const;
const WARM_DARK = [0.03, 0.016, 0.008] as const;
const WARM_LIGHT = [1, 0.84, 0.62] as const;
const PAPER_DARK = [0.02, 0.012, 0.006] as const;
const PAPER_LIGHT = [1, 0.83, 0.58] as const;

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/**
 * The eyes over the lit skin, at (sign(x)·0.235, 0.112): `light` is the light that reaches the point (before the
 * paleness), `gaze` moves the iris. Returns the new brightness, or `lum` where there is no eye.
 */
export function eyeLuminance(
  x: number,
  y: number,
  lum: number,
  light: number,
  open: number,
  silver: boolean,
  lit: number,
  gazeX = 0,
  gazeY = 0,
): number {
  const side = x < 0 ? -1 : 1;
  const ex = x - side * 0.235;
  const ey = y - 0.112;
  if (Math.abs(ex) > 0.122) return lum;
  const w = 1 - (ex * ex) / 0.0156;
  if (open < 0.05) {
    // closed lids: a dark seam where they meet
    return Math.abs(ex) < 0.11 && Math.abs(ey + 0.004) < 0.006 * w ? lum * 0.35 : lum;
  }
  const top = 0.052 * open * w;
  const bottom = -0.038 * open * w;
  if (!(ey < top && ey > bottom)) return lum;
  const ix = ex - gazeX * 0.052;
  const iy = ey - gazeY * 0.03;
  const r = Math.hypot(ix, iy);
  const brightness = clamp01(lit);
  let value = 0.62 * light + 0.03; // the white of the eye
  if (r < 0.05) {
    value = silver ? 0.55 * light + 0.3 : 0.1 * light + 0.015; // silver irises stay pale, warm ones are dark
    if (r > 0.042) value *= 0.6; // the iris rim
  }
  const pupil = silver ? 0.015 - 0.004 * brightness : 0.024 - 0.004 * brightness;
  if (r < pupil) value = 0.01;
  const glint = Math.hypot(ix + 0.016, iy - 0.016);
  if (glint < 0.007) value = silver ? 1.2 : Math.max(value, 0.9 * light + 0.05); // a silver glint even in the dark
  if (ey > top - 0.008) value *= 0.2; // the lash line
  return value;
}

/**
 * Step 13 F1: an old plate. The shadows are lifted and the range pressed, as on a long-exposed silver or albumen
 * print: 0 → 0.07, 1 → 0.93. The shader does the same (`0.07 + 0.86 * mix(k, sqrt(k), 0.5)`).
 */
export function plateTone(k: number): number {
  const v = Math.min(1, Math.max(0, k));
  return 0.07 + 0.86 * (0.5 * v + 0.5 * Math.sqrt(v));
}

/** The colour of a brightness in a tone, 0..1 per channel. */
export function toneColour(lum: number, tone: ShadeOptions['tone']): [number, number, number] {
  let dark: readonly number[];
  let light: readonly number[];
  let t: number;
  if (tone === 'paper') {
    dark = PAPER_DARK;
    light = PAPER_LIGHT;
    t = 1.15 * lum;
  } else {
    dark = tone === 'warm' ? WARM_DARK : SILVER_DARK;
    light = tone === 'warm' ? WARM_LIGHT : SILVER_LIGHT;
    t = plateTone(1 - Math.exp(-1.55 * lum));
  }
  return [0, 1, 2].map((c) => (dark[c] as number) + ((light[c] as number) - (dark[c] as number)) * t) as [number, number, number];
}

/**
 * A soft ceiling for one colour channel (0..1): unchanged up to 0.7·ceiling, then easing towards the ceiling and
 * never above it. The header scene uses it so header text keeps 4.5:1 over every pixel (the shader's `uCeiling`).
 */
export function softCeiling(value: number, ceiling: number): number {
  if (!(ceiling < 0.999)) return value;
  const knee = 0.7 * ceiling;
  if (value <= knee) return value;
  const room = 0.3 * ceiling;
  return knee + room * (1 - Math.exp(-(value - knee) / room));
}

/** Lights baked bytes (see bake.ts) with one candle; returns opaque RGBA bytes of the same size. */
export function shade(baked: Uint8ClampedArray, options: ShadeOptions): Uint8ClampedArray {
  const { scale, centerX, centerY, lit, ambient, open, tone, day } = options;
  const width = Math.max(0, Math.floor(options.width));
  const height = Math.max(0, Math.floor(options.height));
  const out = new Uint8ClampedArray(width * height * 4);
  if (width === 0 || height === 0) return out;
  const step = scale / options.height;
  const [lightX, lightY] = options.light;
  // the tone's two ends, read once (toneColour per pixel would make a small array for every pixel)
  const paper = tone === 'paper';
  const dark = paper ? PAPER_DARK : tone === 'warm' ? WARM_DARK : SILVER_DARK;
  const light = paper ? PAPER_LIGHT : tone === 'warm' ? WARM_LIGHT : SILVER_LIGHT;
  const [d0, d1, d2] = dark;
  const [s0, s1, s2] = [light[0] - dark[0], light[1] - dark[1], light[2] - dark[2]];
  // every pixel's height, read once from the blue bytes
  const heights = new Float64Array(width * height);
  for (let k = 0; k < heights.length; k++) heights[k] = ((baked[k * 4 + 2] ?? 0) / 255) * HEIGHT_SCALE;
  const halfW = options.width / 2 - 0.5;
  const halfH = options.height / 2 - 0.5;
  /** The height of the nearest baked pixel to a face point (clamped at the edges). */
  const heightOf = (px: number, py: number): number => {
    const i = Math.min(width - 1, Math.max(0, Math.round((px - centerX) / step + halfW)));
    const j = Math.min(height - 1, Math.max(0, Math.round(halfH - (py - centerY) / step)));
    return heights[j * width + i] as number;
  };
  for (let j = 0; j < height; j++) {
    const y = (options.height / 2 - j - 0.5) * step + centerY;
    for (let i = 0; i < width; i++) {
      const x = (i + 0.5 - options.width / 2) * step + centerX;
      const o = (j * width + i) * 4;
      const nx = ((baked[o] ?? 128) / 255) * 2 - 1;
      const ny = ((baked[o + 1] ?? 128) / 255) * 2 - 1;
      const nz = Math.sqrt(Math.max(0.02, 1 - nx * nx - ny * ny));
      const h = ((baked[o + 2] ?? 0) / 255) * HEIGHT_SCALE;
      const p = (baked[o + 3] ?? 0) / 255;

      // 1. the light and its fall-off
      const lx = lightX - x;
      const ly = lightY - y;
      const lz = 0.95 - h;
      const d = Math.sqrt(lx * lx + ly * ly + lz * lz);
      const fall = 1 / (1 + 0.34 * d * d);
      const inv = d > 1e-6 ? 1 / d : 0;
      const ux = lx * inv;
      const uy = ly * inv;
      const uz = lz * inv;

      // 2. the shadow: 6 steps towards the light
      let s = 1;
      for (let k = 1; k <= 6; k++) {
        const t = 0.075 * k;
        s = Math.min(s, clamp01(0.5 + 8 * (h + uz * t - heightOf(x + ux * t, y + uy * t))));
      }

      // 3. direct light, the light from below, and the dark behind the sitter
      const direct = lit * Math.max(nx * ux + ny * uy + nz * uz, 0) * (0.1 + 0.9 * s) * fall * 1.75;
      const under = Math.max(nx * UNDER[0] + ny * UNDER[1] + nz * UNDER[2], 0) * ambient + (0.5 + 0.5 * ny) * ambient * 0.12;
      let lum = (direct + under) * p;
      if (h < 0.004 && tone !== 'paper') lum = lit * fall * p * 1.1 + (day ? 0.34 : 0);

      // 4. the eyes
      if (open !== null) lum = eyeLuminance(x, y, lum, direct + under, open, tone === 'silver', lit);

      // 5. the tone (the same mix as toneColour)
      const t = paper ? 1.15 * lum : plateTone(1 - Math.exp(-1.55 * lum));
      out[o] = Math.round(clamp01(d0 + s0 * t) * 255);
      out[o + 1] = Math.round(clamp01(d1 + s1 * t) * 255);
      out[o + 2] = Math.round(clamp01(d2 + s2 * t) * 255);
      out[o + 3] = 255;
    }
  }
  return out;
}
