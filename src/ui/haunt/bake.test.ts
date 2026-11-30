// R bake.ts: heightAt and paleAt against the contract's text, and Property 5: every baked byte is the R pixel formula.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { HEIGHT_SCALE, bake, heightAt, paleAt } from './bake';
import type { BakeLook, Picture } from './bake';
import { bodyHeight, bump, clothHeight, faceHeight, fbm, hairHeight, noise, paperHeight, smooth } from './heights';

const looks: BakeLook[] = [
  { seed: 0.137, gaunt: 0.95, woman: false, beard: true },
  { seed: 0.62, gaunt: 0.12, woman: true, beard: false },
  { seed: 0.4, gaunt: 0.95, woman: false, beard: false },
];
const PICTURES: Picture[] = ['face', 'cloth', 'cloth-breath', 'paper', 'paper-face'];

function close(a: number, b: number): void {
  if (!(Math.abs(a - b) < 1e-9)) expect.fail(`expected ${a} to be within 1e-9 of ${b}`);
}

/** The face paleness of R, steps 1–5, read again from the contract. */
function referenceFacePale({ seed, gaunt, woman, beard }: BakeLook, x: number, y: number): number {
  const ax = Math.abs(x);
  const fh = faceHeight(x, y, { seed, gaunt });
  const bh = bodyHeight(x, y);
  const strands = fbm(26 * x + 3 * seed, 5 * y + 3 * seed);
  let pale = (0.8 + 0.1 * (fbm(9 * x + seed, 9 * y + seed) - 0.5)) *
    (1 - 0.28 * gaunt * bump(ax, y, 0.235, 0.1, 0.15, 0.09)) *
    (1 - 0.55 * bump(ax, y, 0.225, 0.285 + 0.02 * Math.sin(11 * seed), 0.125, 0.022)) *
    (1 - 0.65 * bump(x, y, 0, -0.447, 0.15, 0.01));
  if (bh > fh) {
    const coat = 0.1 + 0.05 * strands;
    let collar = 0;
    if (-1.2 < y && y < -0.8) collar = smooth(0.035, 0, Math.abs(ax - (0.16 + 0.3 * (-0.8 - y))));
    pale = y > -0.86 && ax < 0.26 ? 0.66 : coat + (0.72 - coat) * collar;
  }
  if (Math.max(fh, bh) < 0.004) pale = 0.05 + 0.06 * fbm(2.2 * x + seed, 2.2 * y + seed);
  const [a, b] = woman ? [0.7, 0.96] : [0.645, 0.93];
  const edge = woman ? 0.46 - 1.25 * Math.pow(Math.max(ax - 0.05, 0), 1.35) : 0.5 - 0.75 * x * x + 0.04 * Math.sin(9 * x + 4 * seed);
  const head = smooth(0, 0.03, 1 - (x / a) ** 2 - ((y - 0.1) / b) ** 2);
  const candidates = [head * smooth(edge - 0.02, edge + 0.03, y)];
  candidates.push(woman ? head * smooth(0.44, 0.49, ax) * smooth(-0.28, -0.18, y) : head * smooth(0.49, 0.53, ax) * smooth(-0.02, 0.06, y));
  if (woman) candidates.push(smooth(0.205, 0.19, Math.hypot(x, 1.15 * (y - 1.02))));
  if (beard && fh > 0.004 && y < -0.22) {
    candidates.push(smooth(-0.3, -0.4, y - 0.45 * ax * ax) * (1 - bump(x, y, 0, -0.44, 0.12, 0.05)) * (0.55 + 0.45 * strands));
  }
  const hair = Math.max(...candidates);
  const hairPale = beard ? 0.55 + 0.25 * strands : 0.1 + 0.2 * strands;
  return pale + (hairPale - pale) * hair;
}

function referenceClothPale(seed: number, breath: boolean, x: number, y: number): number {
  if (clothHeight(x, y, seed, 0) < 0.004) return 0.05 + 0.05 * fbm(2.2 * x + seed, 2.2 * y + seed);
  return (
    0.82 *
    (0.95 + 0.1 * (noise(60 * x, 60 * y) - 0.5)) *
    (0.86 + 0.28 * (fbm(3.5 * x + seed, 3.5 * y + seed) - 0.5)) *
    (1 - 0.45 * smooth(-0.5, -1.35, y)) *
    (1 - (breath ? 0.55 : 0.22) * bump(x, y, 0, -0.5, 0.1, 0.13)) *
    (1 - 0.4 * bump(Math.abs(x), y, 0.23, 0.13, 0.11, 0.085))
  );
}

function referencePaperPale(x: number, y: number): number {
  const v = 5 * (y + 0.02 * noise(4 * x, 4 * y));
  const line = 0.12 * smooth(0.012, 0, Math.abs(v - Math.floor(v) - 0.5) * 0.2);
  return 0.62 + 0.2 * (fbm(14 * x, 14 * y) - 0.5) - 0.26 * smooth(0.45, 0.75, fbm(1.6 * x + 3, 1.6 * y + 3)) - line;
}

const grid: Array<[number, number]> = [];
for (let y = -1.5; y <= 1.2; y += 0.047) for (let x = -1.2; x <= 1.2; x += 0.043) grid.push([x, y]);

describe('heightAt and paleAt', () => {
  it('pick the heights of R for each picture', () => {
    for (const look of looks) {
      for (const [x, y] of grid) {
        close(heightAt('face', look, x, y), Math.max(faceHeight(x, y, look), bodyHeight(x, y), hairHeight(x, y, look.woman), 0));
        close(heightAt('cloth', look, x, y), clothHeight(x, y, look.seed, 0));
        close(heightAt('cloth-breath', look, x, y), clothHeight(x, y, look.seed, 1));
        close(heightAt('paper', look, x, y), paperHeight(x, y, look.seed, 0));
        close(heightAt('paper-face', look, x, y), paperHeight(x, y, look.seed, 1));
      }
    }
  });

  it('give the paleness of R for each picture (1e-9)', () => {
    for (const look of looks) {
      for (const [x, y] of grid) {
        close(paleAt('face', look, x, y), referenceFacePale(look, x, y));
        close(paleAt('cloth', look, x, y), referenceClothPale(look.seed, false, x, y));
        close(paleAt('cloth-breath', look, x, y), referenceClothPale(look.seed, true, x, y));
        close(paleAt('paper', look, x, y), referencePaperPale(x, y));
        expect(paleAt('paper-face', look, x, y)).toBe(paleAt('paper', look, x, y));
      }
    }
  });

  it('give a beard its grey strands and a woman her bun', () => {
    const man = { seed: 0.137, gaunt: 0.95, woman: false, beard: false };
    const bearded = paleAt('face', { ...man, beard: true }, 0, -0.62);
    expect(bearded).not.toBe(paleAt('face', man, 0, -0.62));
    expect(bearded).toBeGreaterThanOrEqual(0.55);
    expect(bearded).toBeLessThanOrEqual(0.8);
    const woman = { seed: 0.62, gaunt: 0.12, woman: true, beard: false };
    expect(heightAt('face', woman, 0, 1.02)).toBeGreaterThan(heightAt('face', { ...woman, woman: false }, 0, 1.02));
  });
});

/** One pixel of R, computed on its own. */
function referencePixel(picture: Picture, look: BakeLook, width: number, height: number, scale: number, cx: number, cy: number, i: number, j: number) {
  const step = scale / height;
  const x = (i + 0.5 - width / 2) * step + cx;
  const y = (height / 2 - j - 0.5) * step + cy;
  const h = (px: number, py: number) => heightAt(picture, look, px, py);
  const dx = (h(x + step, y) - h(x - step, y)) / (2 * step);
  const dy = (h(x, y + step) - h(x, y - step)) / (2 * step);
  const len = Math.sqrt(dx * dx + dy * dy + 1);
  const byte = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 255);
  return [byte(0.5 - (0.5 * dx) / len), byte(0.5 - (0.5 * dy) / len), byte(h(x, y) / HEIGHT_SCALE), byte(paleAt(picture, look, x, y))];
}

describe('bake (Property 5)', () => {
  it('bakes a portrait pixel by pixel as R says, row 0 at the top', () => {
    const look = looks[0] as BakeLook;
    const [width, height, scale, cx, cy] = [40, 52, 2.28, 0, 0.1];
    const bytes = bake({ picture: 'face', look, width, height, scale, centerX: cx, centerY: cy });
    expect(bytes).toBeInstanceOf(Uint8ClampedArray);
    expect(bytes.length).toBe(width * height * 4);
    for (let j = 0; j < height; j++) {
      for (let i = 0; i < width; i++) {
        const ref = referencePixel('face', look, width, height, scale, cx, cy, i, j);
        const got = Array.from(bytes.slice((j * width + i) * 4, (j * width + i) * 4 + 4));
        for (let c = 0; c < 4; c++) if (Math.abs((got[c] as number) - (ref[c] as number)) > 1) expect.fail(`pixel ${i},${j} channel ${c}: ${got[c]} vs ${ref[c]}`);
      }
    }
    // the top row is above the head (dark, flat), a middle row crosses the face (high)
    const blue = (i: number, j: number) => bytes[(j * width + i) * 4 + 2] as number;
    expect(blue(20, 0)).toBeLessThan(blue(20, 26));
  });

  it('property: any picture, size, scale and centre', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...PICTURES),
        fc.constantFrom(...looks),
        fc.integer({ min: 1, max: 9 }),
        fc.integer({ min: 1, max: 9 }),
        fc.double({ min: 0.5, max: 3, noNaN: true }),
        fc.double({ min: -1, max: 1, noNaN: true }),
        fc.double({ min: -1, max: 1, noNaN: true }),
        (picture, look, width, height, scale, cx, cy) => {
          const bytes = bake({ picture, look, width, height, scale, centerX: cx, centerY: cy });
          expect(bytes.length).toBe(width * height * 4);
          let worst = 0;
          for (let j = 0; j < height; j++) {
            for (let i = 0; i < width; i++) {
              const ref = referencePixel(picture, look, width, height, scale, cx, cy, i, j);
              for (let c = 0; c < 4; c++) worst = Math.max(worst, Math.abs((bytes[(j * width + i) * 4 + c] as number) - (ref[c] as number)));
            }
          }
          expect(worst).toBeLessThanOrEqual(1);
        },
      ),
      { numRuns: 60 },
    );
  });

  it('flat paper has its normal pointing up and its paleness in the alpha byte', () => {
    const bytes = bake({ picture: 'paper', look: looks[2] as BakeLook, width: 8, height: 4, scale: 2.4, centerX: 0, centerY: 0 });
    for (let p = 0; p < 32; p++) {
      expect(Math.abs((bytes[p * 4] as number) - 128)).toBeLessThanOrEqual(40);
      expect(bytes[p * 4 + 2]).toBeLessThanOrEqual(3);
      expect(bytes[p * 4 + 3]).toBeGreaterThan(20);
    }
  });
});
