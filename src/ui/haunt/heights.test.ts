// R heights.ts: every function against a second, independent reading of the contract's formulas (written as tables of
// terms here), to 1e-9, plus the properties of Property 3.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { bodyHeight, bump, clothHeight, faceHeight, fbm, hairHeight, hash2, noise, paperHeight, smooth } from './heights';

const EPS = 1e-9;

/** Fails (with both values) unless a and b agree to 1e-9; cheap enough for thousands of points. */
function close(a: number, b: number): void {
  if (!(Math.abs(a - b) < EPS)) expect.fail(`expected ${a} to be within 1e-9 of ${b}`);
}
const sq = (v: number) => Math.pow(v, 2);

// ---- the reference, from the text of R ----
const rSmooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const rBump = (x: number, y: number, cx: number, cy: number, sx: number, sy: number) => Math.exp(-sq((x - cx) / sx) - sq((y - cy) / sy));
const rHash = (ix: number, iy: number) => {
  let n = (Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 2 ** 32;
};
const rNoise = (x: number, y: number) => {
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  const u = (f: number) => f * f * (3 - 2 * f);
  const [ux, uy] = [u(x - ix), u(y - iy)];
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  return lerp(lerp(rHash(ix, iy), rHash(ix + 1, iy), ux), lerp(rHash(ix, iy + 1), rHash(ix + 1, iy + 1), ux), uy);
};
const rFbm = (x: number, y: number) => {
  let total = 0;
  for (let o = 0; o < 4; o++) {
    total += 0.5 ** (o + 1) * rNoise(x, y);
    x = 2.03 * x + 7.1;
    y = 2.03 * y + 7.1;
  }
  return total;
};
function rFace(x0: number, y: number, seed: number, gaunt: number): number {
  const x = x0 + 0.016 * Math.sin(2.7 * y + 5 * seed);
  const ax = Math.abs(x);
  const jaw = 1 + (0.64 + 0.05 * Math.sin(9 * seed) - 1) * rSmooth(0.1, -0.95, y);
  const r = 1 - sq(x / (0.6 * jaw)) - sq((y + 0.02) / 0.9);
  if (r < -0.6) return 0;
  const t = Math.max(0, Math.min(1, (0.24 - y) / 0.42));
  const terms: number[] = [
    0.055 * rBump(ax, y, 0.21, 0.28, 0.18, 0.05),
    -(0.1 + 0.12 * gaunt) * rBump(ax, y, 0.235, 0.13, 0.15, 0.105),
    0.085 * rBump(ax, y, 0.235, 0.115, 0.095, 0.062),
    (0.03 + 0.06 * gaunt) * rBump(ax, y, 0.41, -0.03, 0.12, 0.075),
    -0.13 * gaunt * rBump(ax, y, 0.36, -0.33, 0.12, 0.18),
    -0.06 * gaunt * rBump(ax, y, 0.52, 0.34, 0.1, 0.17),
    (0.03 + 0.17 * t) * Math.exp(-sq(ax / (0.04 + 0.045 * t))) * rSmooth(-0.265, -0.185, y) * rSmooth(0.36, 0.18, y),
    0.07 * rBump(ax, y, 0.083, -0.19, 0.045, 0.04),
    -0.06 * rBump(ax, y, 0.048, -0.232, 0.022, 0.014),
    -0.03 * rBump(ax, y, 0.2 - 0.14 * (y + 0.3), -0.33, 0.035, 0.14),
    0.045 * rBump(x, y, 0, -0.395, 0.16, 0.032),
    0.055 * rBump(x, y, 0, -0.5, 0.13, 0.036),
    -0.06 * rBump(x, y, 0, -0.447, 0.17, 0.013),
    0.06 * rBump(x, y, 0, -0.72, 0.13, 0.09),
  ];
  return 0.6 * Math.sqrt(Math.max(r, 0)) + terms.reduce((a, b) => a + b, 0);
}
const rBody = (x: number, y: number) =>
  Math.max(
    0.3 * Math.sqrt(Math.max(0, 1 - sq(x / 0.27))) * rSmooth(-0.35, -0.6, y) - 0.12,
    0.42 * Math.sqrt(Math.max(0, 1 - sq(x / 1.12) - sq((y + 1.72) / 0.8))),
  );
const rHair = (x: number, y: number, woman: boolean) => {
  if (y < -0.28) return 0;
  const [a, b] = woman ? [0.7, 0.96] : [0.645, 0.93];
  const shapes = [0.5 * Math.sqrt(Math.max(0, 1 - sq(x / a) - sq((y - 0.1) / b)))];
  if (woman) shapes.push(0.3 * Math.sqrt(Math.max(0, 1 - sq(x / 0.2) - sq((y - 1.02) / 0.174))));
  return Math.max(...shapes) * rSmooth(-0.28, -0.05, y);
};
function rCloth(x: number, y: number, seed: number, breath: number): number {
  const ax = Math.abs(x);
  const rx = 0.6 + 0.42 * rSmooth(-0.25, -1.25, y);
  const k = y > -0.16 ? 1.12 : 1.75;
  const head = 0.64 * Math.sqrt(Math.max(0, 1 - sq(x / rx) - sq((y + 0.16) / k)));
  const shoulders = 0.4 * Math.sqrt(Math.max(0, 1 - sq(x / 1.25) - sq((y + 1.75) / 0.95)));
  const m = Math.max(0, Math.min(1, 0.5 + (0.5 * (head - shoulders)) / 0.22));
  const on = rSmooth(0, 0.1, Math.max(head, shoulders));
  if (on === 0) return 0;
  const t = Math.max(0, Math.min(1, (0.28 - y) / 0.45));
  const terms = [
    -0.2 * rBump(ax, y, 0.23, 0.14, 0.135, 0.105),
    (0.02 + 0.13 * t) * Math.exp(-sq(ax / (0.06 + 0.05 * t))) * rSmooth(-0.3, -0.17, y) * rSmooth(0.36, 0.18, y),
    -(0.1 + 0.16 * breath) * rBump(x, y, 0, -0.5, 0.125, 0.165 + 0.02 * breath),
    0.04 * rBump(ax, y, 0.38, -0.05, 0.13, 0.1),
    0.045 * Math.sin(46 * Math.atan2(x, y + 1.9) + 3 * rNoise(3 * x + seed, 3 * y + seed) + 8 * seed) * rSmooth(0.3, -1.1, y),
    0.02 * Math.sin(13 * x + 9 * y + 4 * rNoise(2.2 * x + seed, 2.2 * y + seed)) * rSmooth(0.9, 0.2, y) * (1 - 0.8 * rBump(x, y, 0, -0.05, 0.42, 0.6)),
    0.01 * (rNoise(9 * x, 9 * y) - 0.5),
  ];
  const base = shoulders + (head - shoulders) * m + 0.11 * m * (1 - m);
  return Math.max(0, base + on * terms.reduce((a, b) => a + b, 0));
}
const rPaper = (x: number, y: number, seed: number, amount: number) => {
  const paper = 0.01 * rNoise(9 * x, 9 * y);
  if (amount === 0) return paper;
  const f = Math.max(0, rFace(x, y, seed, 0.95) - 0.1 * rBump(x, y, 0, -0.48, 0.11, 0.13));
  return f * rSmooth(0, 0.34, f) * amount * 0.62 + paper;
};

// ---- a grid over the pictures ----
const points: Array<[number, number]> = [];
for (let y = -1.6; y <= 1.25; y += 0.0617) for (let x = -1.3; x <= 1.3; x += 0.0533) points.push([x, y]);
points.push([0, 0], [0.235, 0.112], [-0.235, 0.112], [0, -0.447], [0, -0.5], [0.083, -0.19], [0, 1.02], [0, -0.28], [0, -0.16]);
const seeds = [0, 0.4, 0.137, 0.9999, 0.5];

describe('heights.ts against the reference (1e-9)', () => {
  it('smooth, also when a > b, and bump', () => {
    expect(smooth(0, 1, 0.5)).toBe(0.5);
    expect(smooth(0, 1, -1)).toBe(0);
    expect(smooth(0, 1, 2)).toBe(1);
    expect(smooth(1, 0, 0.25)).toBeCloseTo(rSmooth(1, 0, 0.25), 12);
    expect(smooth(0.1, -0.95, 0.1)).toBe(0);
    expect(smooth(0.1, -0.95, -0.95)).toBe(1);
    expect(bump(1, 2, 1, 2, 0.3, 0.4)).toBe(1);
    for (const [x, y] of points) {
      close(smooth(-0.3, 0.4, x), rSmooth(-0.3, 0.4, x));
      close(smooth(0.36, 0.18, y), rSmooth(0.36, 0.18, y));
      close(bump(x, y, 0.2, -0.1, 0.3, 0.17), rBump(x, y, 0.2, -0.1, 0.3, 0.17));
    }
  });

  it('hash2 has known values and matches on any integers', () => {
    expect(hash2(0, 0)).toBe(0);
    expect(hash2(1, 0)).toBe(rHash(1, 0));
    expect(hash2(-3, 7)).toBe(rHash(-3, 7));
    expect(hash2(2 ** 31, 5)).toBe(rHash(2 ** 31, 5));
    fc.assert(
      fc.property(fc.integer(), fc.integer(), (a, b) => {
        const v = hash2(a, b);
        expect(v).toBe(rHash(a, b));
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThan(1);
      }),
    );
  });

  it('noise and fbm', () => {
    for (const [x, y] of points) {
      close(noise(9 * x, 9 * y), rNoise(9 * x, 9 * y));
      close(fbm(3.5 * x + 0.4, 3.5 * y + 0.4), rFbm(3.5 * x + 0.4, 3.5 * y + 0.4));
    }
    expect(noise(3, -2)).toBe(hash2(3, -2)); // on a lattice point
  });

  it('faceHeight, bodyHeight and hairHeight', () => {
    for (const seed of seeds) {
      for (const gaunt of [0.12, 0.95, 0]) {
        for (const [x, y] of points) {
          close(faceHeight(x, y, { seed, gaunt }), rFace(x, y, seed, gaunt));
        }
      }
    }
    for (const [x, y] of points) {
      close(bodyHeight(x, y), rBody(x, y));
      close(hairHeight(x, y, true), rHair(x, y, true));
      close(hairHeight(x, y, false), rHair(x, y, false));
    }
  });

  it('clothHeight and paperHeight', () => {
    for (const seed of seeds) {
      for (const [x, y] of points) {
        for (const breath of [0, 1, 0.37]) {
          close(clothHeight(x, y, seed, breath), rCloth(x, y, seed, breath));
        }
        for (const amount of [0, 1, 0.45]) {
          close(paperHeight(x, y, seed, amount), rPaper(x, y, seed, amount));
        }
      }
    }
  });
});

describe('heights.ts properties (Property 3)', () => {
  const unit = fc.double({ min: -3, max: 3, noNaN: true });
  const seed = fc.double({ min: 0, max: 0.999999, noNaN: true });

  it('smooth stays in 0..1 and reversing the edges mirrors it', () => {
    fc.assert(
      fc.property(unit, unit, unit, (a, b, x) => {
        fc.pre(Math.abs(a - b) > 1e-6);
        const v = smooth(a, b, x);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
        expect(Math.abs(smooth(b, a, x) - (1 - v))).toBeLessThan(1e-9);
      }),
    );
  });

  it('noise is in [0, 1) and fbm in [0, 0.9375)', () => {
    fc.assert(
      fc.property(fc.double({ min: -1e4, max: 1e4, noNaN: true }), fc.double({ min: -1e4, max: 1e4, noNaN: true }), (x, y) => {
        const n = noise(x, y);
        expect(n).toBeGreaterThanOrEqual(0);
        expect(n).toBeLessThan(1);
        const f = fbm(x, y);
        expect(f).toBeGreaterThanOrEqual(0);
        expect(f).toBeLessThan(0.9375);
      }),
    );
  });

  it('a face is flat far outside the egg; cloth, body and paper are never below 0; no hair below the jaw', () => {
    fc.assert(
      fc.property(unit, unit, seed, fc.double({ min: 0, max: 1, noNaN: true }), (x, y, s, k) => {
        if (Math.abs(x) > 1.5 || Math.abs(y) > 2) expect(faceHeight(x, y, { seed: s, gaunt: k })).toBe(0);
        expect(clothHeight(x, y, s, k)).toBeGreaterThanOrEqual(0);
        expect(bodyHeight(x, y)).toBeGreaterThanOrEqual(0);
        expect(paperHeight(x, y, s, k)).toBeGreaterThanOrEqual(0);
        if (y < -0.28) expect(hairHeight(x, y, k > 0.5)).toBe(0);
        expect(paperHeight(x, y, s, 0)).toBe(0.01 * noise(9 * x, 9 * y));
      }),
    );
  });

  it('the face is the tallest near the nose and the cloth breathes in at the mouth', () => {
    const shape = { seed: 0.3, gaunt: 0.5 };
    expect(faceHeight(0, -0.1, shape)).toBeGreaterThan(faceHeight(0.45, 0.4, shape));
    expect(clothHeight(0, -0.5, 0.4, 1)).toBeLessThan(clothHeight(0, -0.5, 0.4, 0));
    expect(paperHeight(0, -0.1, 0.2, 1)).toBeGreaterThan(paperHeight(0, -0.1, 0.2, 0.25));
  });
});
