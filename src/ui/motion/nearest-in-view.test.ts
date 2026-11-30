// Step 11 P1: only the cards near the middle of the view keep their own view-transition name during a `change`.
import fc from 'fast-check';
import { afterEach, describe, expect, it } from 'vitest';
import { nearestInView, runViewTransition } from './index';
import type { ViewTransitionCard, ViewTransitionDocument, ViewTransitionKind } from './index';

describe('nearestInView', () => {
  it('picks the boxes that touch the view, nearest the middle first, returned in ascending order', () => {
    const boxes = [
      { top: -300, bottom: -10 }, // above the view
      { top: -10, bottom: 90 }, // touches the top
      { top: 350, bottom: 450 }, // the middle (400)
      { top: 700, bottom: 800 }, // touches the bottom
      { top: 800, bottom: 900 }, // starts at the bottom edge: not in view
      { top: 250, bottom: 350 }, // 100 above the middle
    ];
    expect(nearestInView(boxes, 800)).toEqual([1, 2, 3, 5]);
    expect(nearestInView(boxes, 800, 2)).toEqual([2, 5]);
    expect(nearestInView(boxes, 800, 1)).toEqual([2]);
  });

  it('breaks ties by the lower index', () => {
    const boxes = [
      { top: 500, bottom: 600 }, // middle 550: 150 below
      { top: 200, bottom: 300 }, // middle 250: 150 above
      { top: 600, bottom: 700 },
    ];
    expect(nearestInView(boxes, 800, 1)).toEqual([0]);
    expect(nearestInView([boxes[1]!, boxes[0]!], 800, 1)).toEqual([0]);
  });

  it('keeps at most 12 by default', () => {
    const boxes = Array.from({ length: 40 }, (_, i) => ({ top: i * 20, bottom: i * 20 + 18 }));
    const picked = nearestInView(boxes, 800);
    expect(picked).toHaveLength(12);
    expect(picked).toEqual([14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25]);
  });

  it('is empty for a view height that is not finite or not positive, or max < 1', () => {
    const boxes = [{ top: 0, bottom: 10 }];
    for (const height of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(nearestInView(boxes, height)).toEqual([]);
    }
    expect(nearestInView(boxes, 100, 0)).toEqual([]);
    expect(nearestInView(boxes, 100, 0.5)).toEqual([]);
    expect(nearestInView(boxes, 100, -3)).toEqual([]);
    expect(nearestInView([], 100)).toEqual([]);
  });

  it('property: ascending, at most max, only touching boxes, and nothing nearer was left out', () => {
    const box = fc
      .tuple(fc.double({ min: -2000, max: 2000, noNaN: true }), fc.double({ min: 0, max: 600, noNaN: true }))
      .map(([top, height]) => ({ top, bottom: top + height }));
    fc.assert(
      fc.property(fc.array(box, { maxLength: 60 }), fc.double({ min: 1, max: 1500, noNaN: true }), fc.integer({ min: 1, max: 20 }), (boxes, view, max) => {
        const picked = nearestInView(boxes, view, max);
        expect(picked.length).toBeLessThanOrEqual(max);
        for (let i = 1; i < picked.length; i++) expect(picked[i]!).toBeGreaterThan(picked[i - 1]!);
        const touches = (b: { top: number; bottom: number }) => b.bottom > 0 && b.top < view;
        const distance = (i: number) => Math.abs((boxes[i]!.top + boxes[i]!.bottom) / 2 - view / 2);
        for (const i of picked) expect(touches(boxes[i]!)).toBe(true);
        const touching = boxes.flatMap((b, i) => (touches(b) ? [i] : []));
        expect(picked.length).toBe(Math.min(max, touching.length));
        const kept = new Set(picked);
        for (const out of touching.filter((i) => !kept.has(i))) {
          for (const inside of picked) {
            const nearer = distance(out) < distance(inside) || (distance(out) === distance(inside) && out < inside);
            expect(nearer).toBe(false);
          }
        }
      }),
    );
  });
});

/** A card whose box can move between the old and the new state. */
function card(top: number, height = 100): ViewTransitionCard & { box: { top: number; bottom: number } } {
  const box = { top, bottom: top + height };
  return { box, dataset: {}, getBoundingClientRect: () => box };
}

function cardDocument(cards: () => ViewTransitionCard[]) {
  const callbacks: Array<() => void> = [];
  const settles: Array<() => void> = [];
  const selectors: string[] = [];
  const doc: ViewTransitionDocument = {
    documentElement: { dataset: {} },
    querySelectorAll(selector) {
      selectors.push(selector);
      return cards();
    },
    startViewTransition(update) {
      callbacks.push(update);
      return { finished: new Promise((resolve) => settles.push(() => resolve(undefined))) };
    },
  };
  return { doc, callbacks, settles, selectors };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const g = globalThis as { innerHeight?: number };
const savedHeight = g.innerHeight;
afterEach(() => {
  if (savedHeight === undefined) delete g.innerHeight;
  else g.innerHeight = savedHeight;
});

describe('runViewTransition marks (P1)', () => {
  it('marks the nearest cards before the capture and after the update, keeps earlier marks, clears them when settled', async () => {
    g.innerHeight = 800;
    const far = Array.from({ length: 30 }, (_, i) => card(1000 + i * 120)); // below the view
    const near = Array.from({ length: 14 }, (_, i) => card(i * 50));
    let current: ViewTransitionCard[] = [...near, ...far];
    const { doc, callbacks, settles, selectors } = cardDocument(() => current);
    const fresh = card(380);
    runViewTransition(() => {
      current = [fresh, ...far];
    }, 'change', doc);
    expect(selectors).toEqual(['.person-card, .tree-card']);
    expect(near.filter((c) => c.dataset.vt === '')).toHaveLength(12);
    expect(far.some((c) => c.dataset.vt !== undefined)).toBe(false);
    expect(fresh.dataset.vt).toBeUndefined();

    callbacks[0]!();
    expect(fresh.dataset.vt).toBe('');
    expect(near.filter((c) => c.dataset.vt === '')).toHaveLength(12); // a card marked before stays marked
    expect(doc.documentElement.dataset.motion).toBe('change');

    settles[0]!();
    await tick();
    expect(doc.documentElement.dataset.motion).toBeUndefined();
    for (const c of [...near, ...far, fresh]) expect(c.dataset.vt).toBeUndefined();
  });

  it('marks nothing for tab, push and pop, and skips the marks without querySelectorAll', async () => {
    g.innerHeight = 800;
    for (const kind of ['tab', 'push', 'pop'] as ViewTransitionKind[]) {
      const cards = [card(100), card(300)];
      const { doc, callbacks, selectors } = cardDocument(() => cards);
      runViewTransition(() => undefined, kind, doc);
      callbacks[0]!();
      expect(selectors).toEqual([]);
      for (const c of cards) expect(c.dataset.vt).toBeUndefined();
    }
    let ran = 0;
    const plain: ViewTransitionDocument = {
      documentElement: { dataset: {} },
      startViewTransition(update) {
        update();
        return { finished: Promise.resolve() };
      },
    };
    runViewTransition(() => ran++, 'change', plain);
    expect(ran).toBe(1);
    await tick();
    expect(plain.documentElement.dataset).toEqual({});
  });

  it('marks nothing when the view height is unknown, and clears the marks when the browser throws', () => {
    delete g.innerHeight;
    const cards = [card(100)];
    const { doc } = cardDocument(() => cards);
    runViewTransition(() => undefined, 'change', doc);
    expect(cards[0]!.dataset.vt).toBeUndefined();

    g.innerHeight = 800;
    let ran = 0;
    const throwing: ViewTransitionDocument = {
      documentElement: { dataset: {} },
      querySelectorAll: () => cards,
      startViewTransition() {
        throw new Error('no transition');
      },
    };
    runViewTransition(() => ran++, 'change', throwing);
    expect(ran).toBe(1);
    expect(cards[0]!.dataset.vt).toBeUndefined();
    expect(throwing.documentElement.dataset.motion).toBeUndefined();
  });

  it('property: once every change has settled, no card is marked', async () => {
    g.innerHeight = 700;
    await fc.assert(
      fc.asyncProperty(fc.array(fc.integer({ min: -400, max: 1400 }), { minLength: 1, maxLength: 30 }), fc.integer({ min: 1, max: 4 }), async (tops, count) => {
        const cards = tops.map((top) => card(top));
        const { doc, callbacks, settles } = cardDocument(() => cards);
        for (let i = 0; i < count; i++) runViewTransition(() => undefined, 'change', doc);
        for (const callback of callbacks) callback();
        expect(cards.filter((c) => c.dataset.vt === '').length).toBeLessThanOrEqual(12);
        for (const settle of settles) settle();
        await tick();
        expect(cards.some((c) => c.dataset.vt !== undefined)).toBe(false);
      }),
      { numRuns: 50 },
    );
  });
});
