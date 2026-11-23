// U2: where the tree's cards and connector lines go.
import { describe, expect, it } from 'vitest';
import type { TreeLayout } from '../core/tree';
import { CARD, treeGeometry } from './tree-geometry';

describe('treeGeometry', () => {
  it('places cards by row and x, and joins two parents in one row, then drops to their child', () => {
    const layout: TreeLayout = {
      rows: [['a', 'b'], ['c']],
      position: { a: { row: 0, x: -0.5 }, b: { row: 0, x: 0.5 }, c: { row: 1, x: 0 } },
      unions: [{ parentIds: ['a', 'b'], childIds: ['c'] }],
      others: [],
    };
    const g = treeGeometry(layout);
    expect(CARD).toEqual({ width: 192, height: 196, gapX: 24, gapY: 56, pad: 12 });
    expect(g.width).toBe(432);
    expect(g.height).toBe(472);
    expect(g.boxes.get('a')).toEqual({ left: 12, top: 12, centerX: 108, bottom: 208 });
    expect(g.boxes.get('b')).toEqual({ left: 228, top: 12, centerX: 324, bottom: 208 });
    expect(g.boxes.get('c')).toEqual({ left: 120, top: 264, centerX: 216, bottom: 460 });
    expect(g.segments).toEqual([
      { x1: 204, y1: 110, x2: 228, y2: 110 }, // between the parents
      { x1: 216, y1: 110, x2: 216, y2: 236 }, // from their middle down to the bar
      { x1: 216, y1: 236, x2: 216, y2: 264 }, // from the bar to the child (the bar has no width here)
    ]);
  });

  it('drops from under a single parent to a bar above all the children', () => {
    const layout: TreeLayout = {
      rows: [['p'], ['a', 'b']],
      position: { p: { row: 0, x: 0 }, a: { row: 1, x: -0.5 }, b: { row: 1, x: 0.5 } },
      unions: [{ parentIds: ['p'], childIds: ['a', 'b'] }],
      others: [],
    };
    expect(treeGeometry(layout).segments).toEqual([
      { x1: 216, y1: 208, x2: 216, y2: 236 },
      { x1: 108, y1: 236, x2: 324, y2: 236 },
      { x1: 108, y1: 236, x2: 108, y2: 264 },
      { x1: 324, y1: 236, x2: 324, y2: 264 },
    ]);
  });

  it('draws a straight line from each parent to each child when the parents are in different rows', () => {
    const layout: TreeLayout = {
      rows: [['p'], ['q'], ['c']],
      position: { p: { row: 0, x: 0 }, q: { row: 1, x: 0 }, c: { row: 2, x: 0 } },
      unions: [{ parentIds: ['p', 'q'], childIds: ['c'] }],
      others: [],
    };
    expect(treeGeometry(layout).segments).toEqual([
      { x1: 108, y1: 208, x2: 108, y2: 516 },
      { x1: 108, y1: 460, x2: 108, y2: 516 },
    ]);
  });

  it('moves rows down for taller cards and keeps the connectors on the card edges (Step 08)', () => {
    const layout: TreeLayout = {
      rows: [['a', 'b'], ['c']],
      position: { a: { row: 0, x: -0.5 }, b: { row: 0, x: 0.5 }, c: { row: 1, x: 0 } },
      unions: [{ parentIds: ['a', 'b'], childIds: ['c'] }],
      others: [],
    };
    const g = treeGeometry(layout, 260);
    expect(g.height).toBe(12 + 260 + 56 + 260 + 12);
    expect(g.boxes.get('a')).toEqual({ left: 12, top: 12, centerX: 108, bottom: 272 });
    expect(g.boxes.get('c')).toEqual({ left: 120, top: 328, centerX: 216, bottom: 588 });
    expect(g.segments).toEqual([
      { x1: 204, y1: 142, x2: 228, y2: 142 }, // between the parents, at half the card height
      { x1: 216, y1: 142, x2: 216, y2: 300 },
      { x1: 216, y1: 300, x2: 216, y2: 328 }, // ends on the child's top edge
    ]);
    expect(treeGeometry(layout, Number.NaN)).toEqual(treeGeometry(layout));
  });

  it('is empty for an empty layout', () => {
    expect(treeGeometry({ rows: [], position: {}, unions: [], others: [] })).toEqual({
      width: 0,
      height: 0,
      boxes: new Map(),
      segments: [],
    });
  });
});
