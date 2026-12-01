// Step 13 R and A2: the pure parts of the reading room. Every person here is the invented example family.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Box, FieldKey } from '../../core/certificate';
import { FIELD_KEYS } from '../../core/certificate';
import { CONDITION_GROUPS } from '../../core/insights';
import { layoutTree } from '../../core/tree';
import { createFictionalFamily } from '../../demo/fictional-family';
import { CARD, treeGeometry } from '../tree-geometry';
import { DRIFT_AFTER_MS, LOW, driftAt, flicker, stepCandle } from './candle';
import { groupSendsThread, liftOrder, sendsThread, threadRoute, threadRoutes } from './index';
import type { XY } from './index';

describe('liftOrder (W)', () => {
  const key = (i: number) => FIELD_KEYS[i] as FieldKey;
  it('top to bottom, then left to right; the scan from the highest top to the lowest bottom', () => {
    const boxes: Partial<Record<FieldKey, Box>> = {
      [key(0)]: { x: 500, y: 400, w: 600, h: 80 },
      [key(1)]: { x: 90, y: 580, w: 170, h: 70 },
      [key(2)]: { x: 1160, y: 575, w: 670, h: 70 },
    };
    const out = liftOrder(boxes, 1000);
    expect(out.map((o) => o.key)).toEqual([key(0), key(2), key(1)]);
    expect(out[0]?.at).toBeCloseTo((40 / 250) * 1000, 6);
  });
  it('leaves out details without a box', () => {
    expect(liftOrder({}, 1400)).toEqual([]);
  });
  it('property: every detail once, in [0, scanMs], never going back', () => {
    const box = fc.record({ x: fc.nat(3000), y: fc.nat(3000), w: fc.integer({ min: 1, max: 900 }), h: fc.integer({ min: 1, max: 200 }) });
    fc.assert(
      fc.property(fc.array(box, { minLength: 1, maxLength: FIELD_KEYS.length }), fc.integer({ min: 1, max: 4000 }), (list, ms) => {
        const out = liftOrder(Object.fromEntries(list.map((b, i) => [key(i), b])) as Partial<Record<FieldKey, Box>>, ms);
        expect(new Set(out.map((o) => o.key)).size).toBe(list.length);
        out.forEach((o, i) => {
          expect(o.at).toBeGreaterThanOrEqual(0);
          expect(o.at).toBeLessThanOrEqual(ms);
          if (i > 0) expect(o.at).toBeGreaterThanOrEqual((out[i - 1] as { at: number }).at);
        });
      }),
    );
  });
});

describe('threadRoute (T)', () => {
  const family = createFictionalFamily().family;
  const geometry = treeGeometry(layoutTree(family));
  const me = family.meId as string;
  const id = (k: string) => `fictional-${k}`;
  const box = (p: string) => geometry.boxes.get(p) as NonNullable<ReturnType<typeof geometry.boxes.get>>;
  const onEdge = (p: XY, person: string) => {
    const b = box(person);
    const r = b.left + CARD.width;
    const e = 0.6;
    const inX = p[0] >= b.left - e && p[0] <= r + e;
    const inY = p[1] >= b.top - e && p[1] <= b.bottom + e;
    return (inX && (Math.abs(p[1] - b.top) <= e || Math.abs(p[1] - b.bottom) <= e)) || (inY && (Math.abs(p[0] - b.left) <= e || Math.abs(p[0] - r) <= e));
  };
  const onSegment = (p: XY, s: { x1: number; y1: number; x2: number; y2: number }) => {
    const dx = s.x2 - s.x1;
    const dy = s.y2 - s.y1;
    const l2 = dx * dx + dy * dy;
    const t = l2 === 0 ? 0 : ((p[0] - s.x1) * dx + (p[1] - s.y1) * dy) / l2;
    return t >= -0.001 && t <= 1.001 && Math.hypot(p[0] - (s.x1 + t * dx), p[1] - (s.y1 + t * dy)) <= 0.6;
  };

  it.each(['walter', 'edna', 'arthur', 'thomas', 'margaret', 'ruth', 'josiah', 'hannah'])('%s reaches me along the lines or through a card', (who) => {
    const route = threadRoute(geometry, id(who), me) as XY[];
    expect(route.length).toBeGreaterThanOrEqual(2);
    expect(onEdge(route[0] as XY, id(who))).toBe(true);
    expect(Math.abs((route.at(-1) as XY)[1] - box(me).top)).toBeLessThanOrEqual(0.6);
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1] as XY;
      const b = route[i] as XY;
      const along = geometry.segments.some((s) => onSegment(a, s) && onSegment(b, s));
      const through = [...geometry.boxes.keys()].some((p) => onEdge(a, p) && onEdge(b, p));
      expect(along || through).toBe(true);
    }
  });

  it('a grandfather passes through the father', () => {
    expect((threadRoute(geometry, id('walter'), me) as XY[]).some((p) => onEdge(p, id('arthur')))).toBe(true);
  });

  it('someone not in the tree: null', () => {
    expect(threadRoute(geometry, 'nobody', me)).toBeNull();
  });
});

describe('groupSendsThread (T5)', () => {
  it('only heart, cancer and diabetes', () => {
    expect(CONDITION_GROUPS.filter(groupSendsThread)).toEqual(['heart', 'cancer', 'diabetes']);
  });
});

describe('sendsThread (T5, review fix)', () => {
  const cancer = (heritability?: 'may_run_in_families' | 'unclear' | 'not_a_family_risk') => ({
    id: 'c',
    originalText: 'cancer',
    category: 'other-cancer',
    certainty: 'confirmed' as const,
    ...(heritability === undefined ? {} : { heritability }),
  });

  it('no thread for an illness marked "not a family risk" (R0 reassures about it)', () => {
    expect(sendsThread({ conditions: [cancer('not_a_family_risk')] }, 'cancer')).toBe(false);
  });

  it('a thread for the same illness that may run in families, is unclear or has no heritability', () => {
    expect(sendsThread({ conditions: [cancer('may_run_in_families')] }, 'cancer')).toBe(true);
    expect(sendsThread({ conditions: [cancer('unclear')] }, 'cancer')).toBe(true);
    expect(sendsThread({ conditions: [cancer()] }, 'cancer')).toBe(true);
    expect(sendsThread({ conditions: [cancer('not_a_family_risk'), cancer('unclear')] }, 'cancer')).toBe(true);
  });

  it('only for the chosen group, and never for a group that is not a family risk', () => {
    expect(sendsThread({ conditions: [cancer('unclear')] }, 'heart')).toBe(false);
    const injury = { id: 'i', originalText: 'fall', category: 'injury', certainty: 'confirmed' as const };
    expect(sendsThread({ conditions: [injury] }, 'not-inherited')).toBe(false);
  });
});

describe('threadRoutes (T2, T3, review fix)', () => {
  const family = createFictionalFamily().family;
  const geometry = treeGeometry(layoutTree(family));
  const me = family.meId as string;

  it('me alone, or someone with no line to me, sends no thread, so my ring stays unlit', () => {
    expect(threadRoutes(geometry, [me], me)).toEqual([]);
    expect(threadRoutes(geometry, ['nobody'], me)).toEqual([]);
    expect(threadRoutes(geometry, ['fictional-walter'], null)).toEqual([]);
  });

  it('one route for each relative with a line to me', () => {
    expect(threadRoutes(geometry, [me, 'fictional-walter', 'nobody', 'fictional-edna'], me)).toHaveLength(2);
  });
});

describe('the candle (A2)', () => {
  it('follows a pointer that moved lately, drifts after 2.6 s without one', () => {
    let c = { x: 0.5, y: 0.5, z: LOW };
    for (let i = 0; i < 60; i++) c = stepCandle(c, { pointer: { x: 0.1, y: 0.9 }, sinceMove: 100, now: i * 16 }, 1 / 60);
    expect(c.x).toBeCloseTo(0.1, 2);
    expect(c.y).toBeCloseTo(0.9, 2);
    const resting = stepCandle(c, { pointer: { x: 0.1, y: 0.9 }, sinceMove: DRIFT_AFTER_MS + 1, now: 5000 }, 1 / 60);
    const drift = driftAt(5000);
    expect(Math.hypot(resting.x - drift.x, resting.y - drift.y)).toBeLessThan(Math.hypot(c.x - drift.x, c.y - drift.y));
  });
  it('property: stays over the sheet, and the flame flickers by at most 6 %', () => {
    fc.assert(
      fc.property(fc.double({ min: -2, max: 3, noNaN: true }), fc.double({ min: -2, max: 3, noNaN: true }), fc.nat(10_000_000), fc.double({ min: 0, max: 1, noNaN: true }), (px, py, now, dt) => {
        const c = stepCandle({ x: 0.5, y: 0.5, z: 0.3 }, { pointer: { x: px, y: py }, sinceMove: 0, now }, dt);
        expect(c.x).toBeGreaterThanOrEqual(0);
        expect(c.x).toBeLessThanOrEqual(1);
        expect(c.y).toBeGreaterThanOrEqual(0);
        expect(c.y).toBeLessThanOrEqual(1);
        const g = flicker(now);
        expect(g).toBeGreaterThanOrEqual(0.94);
        expect(g).toBeLessThanOrEqual(1.06);
      }),
    );
  });
});
