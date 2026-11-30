// R scene.ts (unit tests and Property 8), and the flicker and paper placement of settings.ts (E2).
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { BLACKOUT, approach, blackoutAt, faceAmount, gazeTo, lightIn, needsFrame, watchersOf } from './scene';
import type { FrameState } from './scene';
import { PAPER, flicker, paperCenterX } from './settings';

describe('approach', () => {
  it('eases towards the goal and snaps within 0.001', () => {
    expect(approach(0, 1, 100, 100)).toBeCloseTo(1 - Math.exp(-1), 12);
    expect(approach(2, 2, 16, 180)).toBe(2);
    expect(approach(0.9995, 1, 16, 180)).toBe(1);
    expect(approach(0, 1, 10_000, 180)).toBe(1);
    expect(approach(0.3, 1, 0, 180)).toBe(0.3);
    expect(approach(0.3, 1, -5, 180)).toBe(0.3);
    expect(approach(0.3, 1, Number.NaN, 180)).toBe(0.3);
  });

  it('property: never overshoots, and moves monotonically closer', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -10, max: 10, noNaN: true }),
        fc.double({ min: -10, max: 10, noNaN: true }),
        fc.double({ min: 0.001, max: 1000, noNaN: true }),
        fc.double({ min: 1, max: 1000, noNaN: true }),
        (current, goal, dt, tau) => {
          const next = approach(current, goal, dt, tau);
          expect(Math.abs(goal - next)).toBeLessThanOrEqual(Math.abs(goal - current) + 1e-12);
          if (goal >= current) expect(next).toBeGreaterThanOrEqual(current);
          else expect(next).toBeLessThanOrEqual(current);
          if (Math.abs(goal - next) <= 0.001) expect(next).toBe(goal);
        },
      ),
    );
  });
});

describe('lightIn and gazeTo', () => {
  const box = { left: 100, top: 50, width: 150, height: 196 };

  it('puts the pointer into face units, y up', () => {
    expect(lightIn(box, { x: 175, y: 148 }, 2.28, 0, 0.1)).toEqual([0, 0.1]);
    const [x, y] = lightIn(box, { x: 175 + 196, y: 148 - 98 }, 2.28, 0, 0.1);
    expect(x).toBeCloseTo(2.28, 12);
    expect(y).toBeCloseTo(0.1 + 1.14, 12);
    expect(lightIn(box, [175, 148], 2.28, 0.5, -0.2)).toEqual([0.5, -0.2]);
  });

  it('property: inverts the bake mapping of a pixel', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 159 }), fc.integer({ min: 0, max: 207 }), (i, j) => {
        const b = { left: 0, top: 0, width: 160, height: 208 };
        const [x, y] = lightIn(b, { x: i + 0.5, y: j + 0.5 }, 2.28, 0, 0.1);
        const step = 2.28 / 208;
        expect(x).toBeCloseTo((i + 0.5 - 80) * step, 9);
        expect(y).toBeCloseTo((104 - j - 0.5) * step + 0.1, 9);
      }),
    );
  });

  it('looks towards the pointer, clamped, y up', () => {
    expect(gazeTo(box, { x: 175, y: 148 })).toEqual([0, 0]);
    expect(gazeTo(box, { x: 175 + 160, y: 148 + 320 })).toEqual([0.5, -1]);
    expect(gazeTo(box, { x: -2000, y: -2000 })).toEqual([-1, 1]);
    expect(gazeTo(box, { x: 175 + 50, y: 148 }, 100)).toEqual([0.5, 0]);
    fc.assert(
      fc.property(fc.double({ min: -1e5, max: 1e5, noNaN: true }), fc.double({ min: -1e5, max: 1e5, noNaN: true }), (x, y) => {
        const [gx, gy] = gazeTo(box, { x, y });
        expect(Math.abs(gx)).toBeLessThanOrEqual(1);
        expect(Math.abs(gy)).toBeLessThanOrEqual(1);
      }),
    );
  });
});

describe('watchersOf', () => {
  const findings = [
    { relatives: [{ personId: 'walter' }, { personId: 'edna' }] },
    { relatives: [{ personId: 'thomas' }, { personId: 'walter' }] },
  ];

  it('is the highlighted ids when there are any, else everyone behind a finding', () => {
    expect(watchersOf(findings, ['edna'])).toEqual(new Set(['edna']));
    expect(watchersOf(findings, null)).toEqual(new Set(['walter', 'edna', 'thomas']));
    expect(watchersOf(findings, [])).toEqual(new Set(['walter', 'edna', 'thomas']));
    expect(watchersOf([], null)).toEqual(new Set());
    expect(watchersOf([], ['x', 'x'])).toEqual(new Set(['x']));
  });
});

describe('watchersOf, Step 12 P5', () => {
  it('skips R0 reassurance; highlighted ids are used as they are (Property 11)', () => {
    const withReassurance = [
      { ruleId: 'R0', relatives: [{ personId: 'hannah' }, { personId: 'walter' }] },
      { ruleId: 'R1', relatives: [{ personId: 'walter' }] },
    ];
    expect(watchersOf(withReassurance, null)).toEqual(new Set(['walter']));
    expect(watchersOf([{ ruleId: 'R0', relatives: [{ personId: 'hannah' }] }], null)).toEqual(new Set());
    expect(watchersOf(withReassurance, ['hannah'])).toEqual(new Set(['hannah']));
    const relative = fc.record({ personId: fc.constantFrom('a', 'b', 'c', 'd') });
    const finding = fc.record({ ruleId: fc.constantFrom('R0', 'R1', 'R2', 'R5'), relatives: fc.array(relative, { maxLength: 4 }) });
    fc.assert(
      fc.property(fc.array(finding), (list) => {
        const warned = new Set(list.filter((f) => f.ruleId !== 'R0').flatMap((f) => f.relatives.map((r) => r.personId)));
        expect(watchersOf(list, null)).toEqual(warned);
      }),
    );
  });
});

describe('faceAmount', () => {
  it('is the checked share, 0 without answers', () => {
    expect(faceAmount(0, 0)).toBe(0);
    expect(faceAmount(-1, 0)).toBe(0);
    expect(faceAmount(Number.NaN, 0)).toBe(0);
    expect(faceAmount(12, 0)).toBe(1);
    expect(faceAmount(12, 12)).toBe(0);
    expect(faceAmount(12, 3)).toBe(0.75);
    expect(faceAmount(4, 9)).toBe(0);
    expect(faceAmount(4, -2)).toBe(1);
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 50 }), fc.integer({ min: 0, max: 50 }), (answers, need) => {
        const v = faceAmount(answers, Math.min(need, answers));
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
        expect(v).toBeCloseTo((answers - Math.min(need, answers)) / answers, 12);
      }),
    );
  });
});

describe('blackoutAt', () => {
  it('has the contract timeline', () => {
    expect(BLACKOUT).toEqual({ dim: 500, dark: 900, relight: 800, total: 2200 });
    expect(blackoutAt(-100)).toEqual({ phase: 'dim', lit: 1, eyes: false, reveal: 0 });
    expect(blackoutAt(0)).toEqual({ phase: 'dim', lit: 1, eyes: false, reveal: 0 });
    expect(blackoutAt(250)).toEqual({ phase: 'dim', lit: 0.5, eyes: false, reveal: 0 });
    expect(blackoutAt(500)).toEqual({ phase: 'dark', lit: 0, eyes: true, reveal: 0 });
    expect(blackoutAt(1399)).toEqual({ phase: 'dark', lit: 0, eyes: true, reveal: 0 });
    expect(blackoutAt(1400)).toEqual({ phase: 'relight', lit: 0, eyes: true, reveal: 0 });
    expect(blackoutAt(1800)).toEqual({ phase: 'relight', lit: 0.5, eyes: true, reveal: 0.5 });
    expect(blackoutAt(2200)).toEqual({ phase: 'done', lit: 1, eyes: false, reveal: 1 });
    expect(blackoutAt(1e9)).toEqual({ phase: 'done', lit: 1, eyes: false, reveal: 1 });
  });

  it('property: lit and reveal stay in 0..1, reveal never goes back, every light change takes at least 500 ms', () => {
    fc.assert(
      fc.property(fc.double({ min: -1000, max: 5000, noNaN: true }), fc.double({ min: 0, max: 3000, noNaN: true }), (a, more) => {
        const first = blackoutAt(a);
        const later = blackoutAt(a + more);
        for (const s of [first, later]) {
          expect(s.lit).toBeGreaterThanOrEqual(0);
          expect(s.lit).toBeLessThanOrEqual(1);
          expect(s.reveal).toBeGreaterThanOrEqual(0);
          expect(s.reveal).toBeLessThanOrEqual(1);
        }
        expect(later.reveal).toBeGreaterThanOrEqual(first.reveal);
        // light changes at most 1/500 per millisecond (E1)
        expect(Math.abs(later.lit - first.lit)).toBeLessThanOrEqual(more / 500 + 1e-9);
      }),
    );
  });
});

describe('needsFrame', () => {
  const idle: FrameState = {
    pageVisible: true,
    reducedMotion: false,
    anyOnScreen: true,
    settling: false,
    blackout: false,
    breathing: false,
    msSincePointer: Number.POSITIVE_INFINITY,
    msSinceDraw: 0,
  };

  it('draws nothing on a resting page with nothing breathing', () => {
    expect(needsFrame(idle)).toBe(false);
    expect(needsFrame({ ...idle, msSinceDraw: 10_000 })).toBe(false);
  });

  it('draws in a blackout, while settling, and within 1500 ms of the pointer', () => {
    expect(needsFrame({ ...idle, blackout: true })).toBe(true);
    expect(needsFrame({ ...idle, settling: true })).toBe(true);
    expect(needsFrame({ ...idle, msSincePointer: 0 })).toBe(true);
    expect(needsFrame({ ...idle, msSincePointer: 1500 })).toBe(true);
    expect(needsFrame({ ...idle, msSincePointer: 1501 })).toBe(false);
  });

  it('breathes at most every 48 ms', () => {
    expect(needsFrame({ ...idle, breathing: true, msSinceDraw: 47 })).toBe(false);
    expect(needsFrame({ ...idle, breathing: true, msSinceDraw: 48 })).toBe(true);
  });

  it('property: never draws when hidden, with nothing on screen, or with reduced motion', () => {
    fc.assert(
      fc.property(fc.record({
        pageVisible: fc.boolean(),
        reducedMotion: fc.boolean(),
        anyOnScreen: fc.boolean(),
        settling: fc.boolean(),
        blackout: fc.boolean(),
        breathing: fc.boolean(),
        msSincePointer: fc.double({ min: 0, max: 1e5, noNaN: true }),
        msSinceDraw: fc.double({ min: 0, max: 1e5, noNaN: true }),
      }), (state) => {
        if (!state.pageVisible || !state.anyOnScreen || state.reducedMotion) expect(needsFrame(state)).toBe(false);
      }),
    );
  });
});

describe('the flicker and the paper (settings.ts)', () => {
  it('flickers by at most 10 % and slower than three times a second (E2)', () => {
    let low = 1;
    let high = 0;
    for (let ms = 0; ms < 20_000; ms += 4) {
      const v = flicker(ms / 1000);
      low = Math.min(low, v);
      high = Math.max(high, v);
      // a change of at most 10 % within a third of a second's half-cycle cannot be steeper than this
      expect(Math.abs(flicker((ms + 4) / 1000) - v)).toBeLessThan(0.0025);
    }
    expect(low).toBeGreaterThanOrEqual(0.9);
    expect(high).toBeLessThanOrEqual(1);
    expect(flicker(Number.NaN)).toBe(flicker(0));
  });

  it('puts the face in the middle of narrow sheets and on the right of wide ones', () => {
    expect(paperCenterX(2)).toBe(0);
    expect(paperCenterX(2.59)).toBe(0);
    expect(paperCenterX(2.6)).toBe(0);
    expect(paperCenterX(5.2)).toBeCloseTo(-(2.6 - PAPER.fromRight), 12);
    expect(paperCenterX(Number.NaN)).toBe(0);
  });
});
