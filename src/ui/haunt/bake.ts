// Baking (kickoff/acceptance/11-haunting.md, R): each picture's shape and paleness, computed once into RGBA bytes,
// so that a frame only has to light it. Pure maths on numbers; the bytes are the same on every run.
import { bodyHeight, bump, clothHeight, faceHeight, fbm, hairHeight, noise, paperHeight, smooth } from './heights';
import type { FaceShape } from './heights';

export type Picture = 'face' | 'cloth' | 'cloth-breath' | 'paper' | 'paper-face';

/** Heights are stored in the blue byte divided by this, so the tallest point still fits. */
export const HEIGHT_SCALE = 1.02;

/** What baking reads of a look: the face shape, plus the hair and beard choices. */
export interface BakeLook extends FaceShape {
  woman: boolean;
  beard: boolean;
}

/** The height of a picture at a face point. */
export function heightAt(picture: Picture, look: BakeLook, x: number, y: number): number {
  switch (picture) {
    case 'face':
      return Math.max(faceHeight(x, y, look), bodyHeight(x, y), hairHeight(x, y, look.woman), 0);
    case 'cloth':
      return clothHeight(x, y, look.seed, 0);
    case 'cloth-breath':
      return clothHeight(x, y, look.seed, 1);
    case 'paper':
      return paperHeight(x, y, look.seed, 0);
    case 'paper-face':
      return paperHeight(x, y, look.seed, 1);
  }
}

/** `still` is `clothHeight(x, y, seed, 0)`, passed in when it is already known. */
function clothPale(picture: 'cloth' | 'cloth-breath', seed: number, x: number, y: number, still = clothHeight(x, y, seed, 0)): number {
  if (still < 0.004) return 0.05 + 0.05 * fbm(2.2 * x + seed, 2.2 * y + seed);
  const ax = Math.abs(x);
  const c = picture === 'cloth' ? 0.22 : 0.55;
  let pale =
    0.82 *
    (0.95 + 0.1 * (noise(60 * x, 60 * y) - 0.5)) *
    (0.86 + 0.28 * (fbm(3.5 * x + seed, 3.5 * y + seed) - 0.5)) *
    (1 - 0.45 * smooth(-0.5, -1.35, y));
  pale *= 1 - c * bump(x, y, 0, -0.5, 0.1, 0.13);
  pale *= 1 - 0.4 * bump(ax, y, 0.23, 0.13, 0.11, 0.085);
  return pale;
}

function paperPale(x: number, y: number): number {
  const v = 5 * (y + 0.02 * noise(4 * x, 4 * y));
  const line = 0.12 * smooth(0.012, 0, Math.abs(v - Math.floor(v) - 0.5) * 0.2);
  return 0.62 + 0.2 * (fbm(14 * x, 14 * y) - 0.5) - 0.26 * smooth(0.45, 0.75, fbm(1.6 * x + 3, 1.6 * y + 3)) - line;
}

/** `fh` and `bh` are `faceHeight` and `bodyHeight` at the point, passed in when they are already known. */
function facePale(look: BakeLook, x: number, y: number, fh = faceHeight(x, y, look), bh = bodyHeight(x, y)): number {
  const { seed, gaunt, woman, beard } = look;
  const ax = Math.abs(x);
  // The strands are only needed for the coat, the hair and the beard; each value is computed when it is first used
  // (the same numbers as computing everything, only faster).
  let strandsValue = Number.NaN;
  const strands = (): number => {
    if (Number.isNaN(strandsValue)) strandsValue = fbm(26 * x + 3 * seed, 5 * y + 3 * seed);
    return strandsValue;
  };

  let pale: number;
  if (Math.max(fh, bh) < 0.004) {
    // 3. the dark behind the sitter (it replaces steps 1 and 2)
    pale = 0.05 + 0.06 * fbm(2.2 * x + seed, 2.2 * y + seed);
  } else if (bh > fh) {
    // 2. the coat and its collar, the shirt at the neck (it replaces step 1)
    if (y > -0.86 && ax < 0.26) {
      pale = 0.66;
    } else {
      const coat = 0.1 + 0.05 * strands();
      const collar = y > -1.2 && y < -0.8 ? smooth(0.035, 0, Math.abs(ax - (0.16 + 0.3 * (-0.8 - y)))) : 0;
      pale = coat + (0.72 - coat) * collar;
    }
  } else {
    // 1. skin, with darker sockets, the brows and the line of the mouth
    pale = 0.8 + 0.1 * (fbm(9 * x + seed, 9 * y + seed) - 0.5);
    pale *= 1 - 0.28 * gaunt * bump(ax, y, 0.235, 0.1, 0.15, 0.09);
    pale *= 1 - 0.55 * bump(ax, y, 0.225, 0.285 + 0.02 * Math.sin(11 * seed), 0.125, 0.022);
    pale *= 1 - 0.65 * bump(x, y, 0, -0.447, 0.15, 0.01);
  }

  // 4. hair (and a beard)
  const a = woman ? 0.7 : 0.645;
  const b = woman ? 0.96 : 0.93;
  const edge = woman
    ? 0.46 - 1.25 * Math.max(ax - 0.05, 0) ** 1.35
    : 0.5 - 0.75 * x * x + 0.04 * Math.sin(9 * x + 4 * seed);
  const hx = x / a;
  const hy = (y - 0.1) / b;
  const head = smooth(0, 0.03, 1 - hx * hx - hy * hy);
  let hair = head * smooth(edge - 0.02, edge + 0.03, y);
  hair = Math.max(
    hair,
    woman ? head * smooth(0.44, 0.49, ax) * smooth(-0.28, -0.18, y) : head * smooth(0.49, 0.53, ax) * smooth(-0.02, 0.06, y),
  );
  if (woman) hair = Math.max(hair, smooth(0.205, 0.19, Math.hypot(x, 1.15 * (y - 1.02))));
  if (beard && fh > 0.004 && y < -0.22) {
    const growth = smooth(-0.3, -0.4, y - 0.45 * ax * ax);
    if (growth > 0) hair = Math.max(hair, growth * (1 - bump(x, y, 0, -0.44, 0.12, 0.05)) * (0.55 + 0.45 * strands()));
  }

  // 5. mix in the hair's own paleness (nothing to mix where there is no hair)
  if (hair === 0) return pale;
  const hairPale = beard ? 0.55 + 0.25 * strands() : 0.1 + 0.2 * strands();
  return pale + (hairPale - pale) * hair;
}

/** How pale the surface of a picture is at a face point (0 dark, 1 white). */
export function paleAt(picture: Picture, look: BakeLook, x: number, y: number): number {
  switch (picture) {
    case 'cloth':
    case 'cloth-breath':
      return clothPale(picture, look.seed, x, y);
    case 'paper':
    case 'paper-face':
      return paperPale(x, y);
    case 'face':
      return facePale(look, x, y);
  }
}

export interface BakeInput {
  picture: Picture;
  look: BakeLook;
  width: number;
  height: number;
  /** How many face units the picture's height covers. */
  scale: number;
  centerX: number;
  centerY: number;
}

const toByte = (value: number): number => Math.round(Math.min(1, Math.max(0, value)) * 255);

/**
 * The picture as RGBA bytes, row 0 at the top: R and G the surface normal (`0.5 − 0.5·slope/len`), B the height over
 * `HEIGHT_SCALE`, A the paleness. The slopes are central differences one pixel either side, per face unit, y up.
 *
 * One pixel either side is exactly the neighbouring pixel's centre, so every height is computed once, on a grid with
 * one pixel of border (the same numbers as computing `heightAt` at x ± step, to the last bit or so), and a face's own
 * face and body heights are reused for its paleness. That keeps a portrait at about 50–150 ms.
 */
export function bake({ picture, look, width, height, scale, centerX, centerY }: BakeInput): Uint8ClampedArray {
  const w = Math.max(0, Math.floor(width));
  const h = Math.max(0, Math.floor(height));
  const bytes = new Uint8ClampedArray(w * h * 4);
  if (w === 0 || h === 0) return bytes;
  const step = scale / height;
  const gw = w + 2;
  const gh = h + 2;
  const face = picture === 'face';
  const heights = new Float64Array(gw * gh);
  const faces = face ? new Float64Array(gw * gh) : null;
  const bodies = face ? new Float64Array(gw * gh) : null;
  // grid cell (gi, gj) is pixel (gi − 1, gj − 1)
  for (let gj = 0; gj < gh; gj++) {
    const y = (height / 2 - (gj - 1) - 0.5) * step + centerY;
    for (let gi = 0; gi < gw; gi++) {
      const x = (gi - 1 + 0.5 - width / 2) * step + centerX;
      const k = gj * gw + gi;
      if (faces !== null && bodies !== null) {
        const fh = faceHeight(x, y, look);
        const bh = bodyHeight(x, y);
        faces[k] = fh;
        bodies[k] = bh;
        heights[k] = Math.max(fh, bh, hairHeight(x, y, look.woman), 0);
      } else {
        heights[k] = heightAt(picture, look, x, y);
      }
    }
  }
  for (let j = 0; j < h; j++) {
    const y = (height / 2 - j - 0.5) * step + centerY;
    for (let i = 0; i < w; i++) {
      const x = (i + 0.5 - width / 2) * step + centerX;
      const k = (j + 1) * gw + (i + 1);
      const here = heights[k] as number;
      const dx = ((heights[k + 1] as number) - (heights[k - 1] as number)) / (2 * step);
      const dy = ((heights[k - gw] as number) - (heights[k + gw] as number)) / (2 * step); // the row above is y + step
      const len = Math.hypot(dx, dy, 1);
      let pale: number;
      if (faces !== null && bodies !== null) pale = facePale(look, x, y, faces[k] as number, bodies[k] as number);
      else if (picture === 'cloth') pale = clothPale(picture, look.seed, x, y, here);
      else pale = paleAt(picture, look, x, y);
      const o = (j * w + i) * 4;
      bytes[o] = toByte(0.5 - (0.5 * dx) / len);
      bytes[o + 1] = toByte(0.5 - (0.5 * dy) / len);
      bytes[o + 2] = toByte(here / HEIGHT_SCALE);
      bytes[o + 3] = toByte(pale);
    }
  }
  return bytes;
}
