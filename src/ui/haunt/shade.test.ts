// R shade.ts and Property 6: one candle lights baked bytes; it never blinds, and the header scene keeps the header
// text readable (E5, design.md H5).
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { bake } from './bake';
import type { BakeLook } from './bake';
import { contrast, luminance } from './contrast';
import { eyeLuminance, shade, softCeiling, toneColour } from './shade';
import type { ShadeOptions } from './shade';
import { HEADER_CEILING, HEADER_LIGHT, SCENE } from './settings';

const LOOK: BakeLook = { seed: 0.137, gaunt: 0.95, woman: false, beard: false };
const W = 40;
const H = 52;
const face = bake({ picture: 'face', look: LOOK, width: W, height: H, scale: 2.28, centerX: 0, centerY: 0.1 });
const base: ShadeOptions = {
  width: W,
  height: H,
  scale: 2.28,
  centerX: 0,
  centerY: 0.1,
  light: [0.6, 0.9],
  lit: 1.1,
  ambient: 0.3,
  open: null,
  tone: 'silver',
  day: false,
};

describe('shade', () => {
  it('returns opaque bytes of the picture size', () => {
    const out = shade(face, base);
    expect(out).toBeInstanceOf(Uint8ClampedArray);
    expect(out.length).toBe(W * H * 4);
    for (let p = 0; p < W * H; p++) expect(out[p * 4 + 3]).toBe(255);
    expect(shade(new Uint8ClampedArray(0), { ...base, width: 0, height: 0 }).length).toBe(0);
  });

  it('gives the dark end of the tone without any light', () => {
    for (const tone of ['silver', 'warm', 'paper'] as const) {
      const out = shade(face, { ...base, lit: 0, ambient: 0, tone });
      const [r, g, b] = toneColour(0, tone).map((c) => Math.round(c * 255));
      for (let p = 0; p < W * H; p++) expect([out[p * 4], out[p * 4 + 1], out[p * 4 + 2]]).toEqual([r, g, b]);
    }
  });

  it('lights the side of the face that faces the candle', () => {
    const left = shade(face, { ...base, light: [-0.9, 0.1] });
    const right = shade(face, { ...base, light: [0.9, 0.1] });
    const at = (bytes: Uint8ClampedArray, i: number, j: number) => bytes[(j * W + i) * 4 + 1] as number;
    // a cheek on the left (i = 12) and on the right (i = 27), at the height of the nose
    expect(at(left, 12, 28)).toBeGreaterThan(at(left, 27, 28));
    expect(at(right, 27, 28)).toBeGreaterThan(at(right, 12, 28));
  });

  it('by day lifts the dark behind the sitter', () => {
    const night = shade(face, base);
    const day = shade(face, { ...base, day: true, ambient: 0.95 });
    expect(day[1]).toBeGreaterThan(night[1] as number); // the top-left corner is behind the sitter
  });

  it('property: more candle light never darkens a pixel', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 2, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.tuple(fc.double({ min: -2, max: 2, noNaN: true }), fc.double({ min: -2, max: 2, noNaN: true })),
        fc.constantFrom<ShadeOptions['open']>(null, 0, 0.82, 1.45),
        fc.constantFrom('silver' as const, 'warm' as const, 'paper' as const),
        (lit, more, ambient, light, open, tone) => {
          const a = shade(face, { ...base, lit, ambient, light, open, tone });
          const b = shade(face, { ...base, lit: lit + more, ambient, light, open, tone });
          let darker = -1;
          for (let k = 0; k < a.length && darker < 0; k++) if ((b[k] as number) < (a[k] as number)) darker = k;
          expect(darker).toBe(-1);
        },
      ),
      { numRuns: 40 },
    );
  });

  it('draws eyes only for open ≥ 0.05, and only inside the eyes', () => {
    const plain = shade(face, base);
    const open = shade(face, { ...base, open: 1.45 });
    const step = 2.28 / H;
    let changed = 0;
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        const k = (j * W + i) * 4;
        if (plain[k] === open[k] && plain[k + 1] === open[k + 1]) continue;
        changed++;
        const x = (i + 0.5 - W / 2) * step;
        const y = (H / 2 - j - 0.5) * step + 0.1;
        expect(Math.abs(Math.abs(x) - 0.235)).toBeLessThanOrEqual(0.122);
        expect(Math.abs(y - 0.112)).toBeLessThan(0.08);
      }
    }
    expect(changed).toBeGreaterThan(0);
  });

  it('keeps a silver glint in the dark and makes warm irises dark', () => {
    // the glint sits up and to the left of the iris centre
    expect(eyeLuminance(0.219, 0.128, 0.1, 0, 1.45, true, 0)).toBe(1.2);
    const silverIris = eyeLuminance(0.235 + 0.03, 0.112, 0.1, 0.4, 1.45, true, 1);
    const warmIris = eyeLuminance(0.235 + 0.03, 0.112, 0.1, 0.4, 1.45, false, 1);
    expect(silverIris).toBeGreaterThan(warmIris);
    expect(eyeLuminance(0.235, 0.112, 0.1, 0.4, 1.45, false, 1)).toBe(0.01); // the pupil
    expect(eyeLuminance(0, 0.112, 0.3, 0.4, 1.45, true, 1)).toBe(0.3); // between the eyes: skin
  });

  it('softCeiling keeps low values and never reaches the ceiling', () => {
    expect(softCeiling(0.5, 1)).toBe(0.5);
    expect(softCeiling(0.1, 0.26)).toBe(0.1);
    fc.assert(
      fc.property(fc.double({ min: 0, max: 5, noNaN: true }), fc.double({ min: 0, max: 5, noNaN: true }), (a, b) => {
        expect(softCeiling(a, 0.26)).toBeLessThanOrEqual(0.26);
        if (a <= b) expect(softCeiling(a, 0.26)).toBeLessThanOrEqual(softCeiling(b, 0.26));
      }),
    );
  });
});

describe('the header scene keeps header text at 4.5:1 (E5, H5)', () => {
  // The cloth of the header at a quarter of its size: the same scale and centre, the same light.
  const width = SCENE.width / 4;
  const height = SCENE.height / 4;
  const cloth = bake({ picture: 'cloth', look: { seed: SCENE.seed, gaunt: 0.95, woman: false, beard: false }, width, height, scale: SCENE.scale, centerX: SCENE.centerX, centerY: SCENE.centerY });
  const brightest = (ceiling: number) => {
    let max = 0;
    for (const lx of [-1.5, -0.6, 0, 0.3, 0.9]) {
      for (const ly of [-1, -0.3, 0.2, 0.7]) {
        const out = shade(cloth, {
          width,
          height,
          scale: SCENE.scale,
          centerX: SCENE.centerX,
          centerY: SCENE.centerY,
          light: [lx, ly],
          lit: SCENE.lit * HEADER_LIGHT,
          ambient: SCENE.ambient * HEADER_LIGHT,
          open: null,
          tone: 'silver',
          day: false,
        });
        for (let p = 0; p < width * height; p++) {
          // the brightest the GPU can make it: the pixel plus the film grain's top, then the ceiling
          const value = (k: number) => Math.min(1, softCeiling((out[p * 4 + k] as number) / 255 + 0.0175, ceiling));
          const hex = (k: number) => Math.round(value(k) * 255).toString(16).padStart(2, '0');
          max = Math.max(max, luminance(`#${hex(0)}${hex(1)}${hex(2)}`));
        }
      }
    }
    return max;
  };

  it('is too bright at × 0.38 alone, so it also has a ceiling', () => {
    expect(HEADER_LIGHT).toBe(0.38);
    expect(contrast(luminance('#efe4d3'), brightest(1))).toBeLessThan(4.5);
  });

  it('with the ceiling, ink, soft ink and the warning colour stay at 4.5:1 or more over every pixel', () => {
    const max = brightest(HEADER_CEILING);
    for (const text of ['#efe4d3', '#bfb09b', '#f0a596']) expect(contrast(luminance(text), max), text).toBeGreaterThanOrEqual(4.5);
  });
});
