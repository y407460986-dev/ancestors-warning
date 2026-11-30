// The shapes of the haunted house (kickoff/acceptance/11-haunting.md, R): heights of faces, bodies, hair, the linen
// cloth and the paper, in face units (x to the right, y up, the middle of the face near (0, 0), the eyes at
// (±0.235, 0.112)). Pure maths, written term by term as in the contract: the same inputs always give the same
// numbers, with nothing random, no clock and nothing from the page.

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

/** Hermite step: `t = clamp((x−a)/(b−a), 0, 1)`, then `t²(3−2t)`. Works when `a > b` too (it then falls). */
export function smooth(a: number, b: number, x: number): number {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/** A round bump: `exp(−((x−cx)/sx)² − ((y−cy)/sy)²)`. */
export function bump(x: number, y: number, cx: number, cy: number, sx: number, sy: number): number {
  const u = (x - cx) / sx;
  const v = (y - cy) / sy;
  return Math.exp(-u * u - v * v);
}

/** A number in [0, 1) for each integer lattice point. */
export function hash2(ix: number, iy: number): number {
  let n = (Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Value noise on the `hash2` lattice, eased with `u = f²(3−2f)`, mixed along x first, then y. */
export function noise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  const bottom = a + (b - a) * ux;
  const top = c + (d - c) * ux;
  return bottom + (top - bottom) * uy;
}

/** Four octaves of `noise`, amplitude 0.5 halving; after each octave `x = 2.03x + 7.1`, `y = 2.03y + 7.1`. */
export function fbm(x0: number, y0: number): number {
  let x = x0;
  let y = y0;
  let sum = 0;
  let amplitude = 0.5;
  for (let octave = 0; octave < 4; octave++) {
    sum += amplitude * noise(x, y);
    amplitude *= 0.5;
    x = 2.03 * x + 7.1;
    y = 2.03 * y + 7.1;
  }
  return sum;
}

/** What shapes a face: the person's seed and how gaunt the face is. */
export interface FaceShape {
  seed: number;
  gaunt: number;
}

/** The face: an egg with a jaw, brows, sockets, eyeballs, cheeks, temples, nose, mouth and chin. */
export function faceHeight(x0: number, y: number, { seed, gaunt }: FaceShape): number {
  const x = x0 + 0.016 * Math.sin(2.7 * y + 5 * seed);
  const ax = Math.abs(x);
  const jaw = 1 + (0.64 + 0.05 * Math.sin(9 * seed) - 1) * smooth(0.1, -0.95, y);
  const rx = x / (0.6 * jaw);
  const ry = (y + 0.02) / 0.9;
  const r = 1 - rx * rx - ry * ry;
  if (r < -0.6) return 0;
  let h = 0.6 * Math.sqrt(Math.max(r, 0));
  h += 0.055 * bump(ax, y, 0.21, 0.28, 0.18, 0.05); // brow
  h -= (0.1 + 0.12 * gaunt) * bump(ax, y, 0.235, 0.13, 0.15, 0.105); // socket
  h += 0.085 * bump(ax, y, 0.235, 0.115, 0.095, 0.062); // eyeball
  h += (0.03 + 0.06 * gaunt) * bump(ax, y, 0.41, -0.03, 0.12, 0.075); // cheekbone
  h -= 0.13 * gaunt * bump(ax, y, 0.36, -0.33, 0.12, 0.18); // hollow cheek
  h -= 0.06 * gaunt * bump(ax, y, 0.52, 0.34, 0.1, 0.17); // temple
  const t = clamp((0.24 - y) / 0.42, 0, 1);
  const noseWidth = ax / (0.04 + 0.045 * t);
  h += (0.03 + 0.17 * t) * Math.exp(-noseWidth * noseWidth) * smooth(-0.265, -0.185, y) * smooth(0.36, 0.18, y); // nose
  h += 0.07 * bump(ax, y, 0.083, -0.19, 0.045, 0.04); // nostril wing
  h -= 0.06 * bump(ax, y, 0.048, -0.232, 0.022, 0.014); // nostril
  h -= 0.03 * bump(ax, y, 0.2 - 0.14 * (y + 0.3), -0.33, 0.035, 0.14); // fold beside the mouth
  h += 0.045 * bump(x, y, 0, -0.395, 0.16, 0.032); // upper lip
  h += 0.055 * bump(x, y, 0, -0.5, 0.13, 0.036); // lower lip
  h -= 0.06 * bump(x, y, 0, -0.447, 0.17, 0.013); // between the lips
  h += 0.06 * bump(x, y, 0, -0.72, 0.13, 0.09); // chin
  return h;
}

/** The neck and the shoulders. */
export function bodyHeight(x: number, y: number): number {
  const nx = x / 0.27;
  const neck = 0.3 * Math.sqrt(Math.max(0, 1 - nx * nx)) * smooth(-0.35, -0.6, y) - 0.12;
  const sx = x / 1.12;
  const sy = (y + 1.72) / 0.8;
  const shoulders = 0.42 * Math.sqrt(Math.max(0, 1 - sx * sx - sy * sy));
  return Math.max(neck, shoulders);
}

/** The hair over the head (a woman's a little wider, with a bun). Nothing below y = −0.28. */
export function hairHeight(x: number, y: number, woman: boolean): number {
  if (y < -0.28) return 0;
  const a = woman ? 0.7 : 0.645;
  const b = woman ? 0.96 : 0.93;
  const hx = x / a;
  const hy = (y - 0.1) / b;
  let h = 0.5 * Math.sqrt(Math.max(0, 1 - hx * hx - hy * hy));
  if (woman) {
    const bx = x / 0.2;
    const by = (y - 1.02) / 0.174;
    h = Math.max(h, 0.3 * Math.sqrt(Math.max(0, 1 - bx * bx - by * by)));
  }
  return h * smooth(-0.28, -0.05, y);
}

/** A linen cloth over a head and shoulders; `breath` 0..1 draws it in at the mouth. Never below 0. */
export function clothHeight(x: number, y: number, seed: number, breath: number): number {
  const ax = Math.abs(x);
  const rx = 0.6 + 0.42 * smooth(-0.25, -1.25, y);
  const k = y > -0.16 ? 1.12 : 1.75;
  const hx = x / rx;
  const hy = (y + 0.16) / k;
  const head = 0.64 * Math.sqrt(Math.max(0, 1 - hx * hx - hy * hy));
  const sx = x / 1.25;
  const sy = (y + 1.75) / 0.95;
  const shoulders = 0.4 * Math.sqrt(Math.max(0, 1 - sx * sx - sy * sy));
  const m = clamp(0.5 + (0.5 * (head - shoulders)) / 0.22, 0, 1);
  const on = smooth(0, 0.1, Math.max(head, shoulders));
  if (on === 0) return 0;
  let h = shoulders + (head - shoulders) * m + 0.11 * m * (1 - m);
  h += on * (-0.2 * bump(ax, y, 0.23, 0.14, 0.135, 0.105)); // the eyes sink in
  const t = clamp((0.28 - y) / 0.45, 0, 1);
  const noseWidth = ax / (0.06 + 0.05 * t);
  h += on * ((0.02 + 0.13 * t) * Math.exp(-noseWidth * noseWidth) * smooth(-0.3, -0.17, y) * smooth(0.36, 0.18, y)); // nose
  h += on * (-(0.1 + 0.16 * breath) * bump(x, y, 0, -0.5, 0.125, 0.165 + 0.02 * breath)); // the mouth, breathing
  h += on * (0.04 * bump(ax, y, 0.38, -0.05, 0.13, 0.1)); // cheeks
  h += on * (0.045 * Math.sin(46 * Math.atan2(x, y + 1.9) + 3 * noise(3 * x + seed, 3 * y + seed) + 8 * seed) * smooth(0.3, -1.1, y)); // folds
  h +=
    on *
    (0.02 *
      Math.sin(13 * x + 9 * y + 4 * noise(2.2 * x + seed, 2.2 * y + seed)) *
      smooth(0.9, 0.2, y) *
      (1 - 0.8 * bump(x, y, 0, -0.05, 0.42, 0.6))); // creases
  h += on * (0.01 * (noise(9 * x, 9 * y) - 0.5)); // weave
  return Math.max(h, 0);
}

/** A sheet of paper, with a face pressing through it by `amount` (0..1). */
export function paperHeight(x: number, y: number, seed: number, amount: number): number {
  const paper = 0.01 * noise(9 * x, 9 * y);
  if (amount === 0) return paper;
  const f = Math.max(0, faceHeight(x, y, { seed, gaunt: 0.95 }) - 0.1 * bump(x, y, 0, -0.48, 0.11, 0.13));
  return f * smooth(0, 0.34, f) * amount * 0.62 + paper;
}
