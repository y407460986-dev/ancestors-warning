import { describe, expect, it } from 'vitest';
import { boxFromDrag, cropRect, orderLines, polyToBox } from './index';
import { line } from './test-fixtures';

describe('polyToBox', () => {
  it('is the axis-aligned bounding box of the points', () => {
    expect(polyToBox([[10, 20], [110, 18], [112, 45], [9, 47]])).toEqual({ x: 9, y: 18, w: 103, h: 29 });
  });

  it('handles a single point and no points', () => {
    expect(polyToBox([[5, 6]])).toEqual({ x: 5, y: 6, w: 0, h: 0 });
    expect(polyToBox([])).toEqual({ x: 0, y: 0, w: 0, h: 0 });
  });
});

describe('orderLines', () => {
  it('reads rows top to bottom and left to right inside a row', () => {
    const lines = [
      line('right', 500, 102), // cy 112
      line('below', 100, 160),
      line('left', 100, 100), // cy 110
    ];
    expect(orderLines(lines)).toEqual([2, 0, 1]);
  });

  it('joins a line to the row while its cy ≤ cy(first) + 0.5·h(first)', () => {
    // First line cy 110, h 20: the limit is 120.
    expect(orderLines([line('a', 300, 100), line('b', 100, 110)])).toEqual([1, 0]); // cy 120 joins
    expect(orderLines([line('a', 300, 100), line('b', 100, 111)])).toEqual([0, 1]); // cy 121 starts a new row
  });

  it('measures the limit from the first line of the row, not the last one added', () => {
    // cy 110, 119, 128: the third line is within 0.5h of the second but not of the first.
    const lines = [line('a', 100, 100), line('b', 300, 109), line('c', 200, 118)];
    expect(orderLines(lines)).toEqual([0, 1, 2]);
  });

  it('breaks ties by box.x, then index', () => {
    expect(orderLines([line('x', 100, 100), line('y', 100, 100)])).toEqual([0, 1]);
  });

  it('returns [] for no lines', () => {
    expect(orderLines([])).toEqual([]);
  });
});

describe('boxFromDrag', () => {
  it('works for corners in any order', () => {
    expect(boxFromDrag([10, 20], [50, 80])).toEqual({ x: 10, y: 20, w: 40, h: 60 });
    expect(boxFromDrag([50, 80], [10, 20])).toEqual({ x: 10, y: 20, w: 40, h: 60 });
    expect(boxFromDrag([50, 20], [10, 80])).toEqual({ x: 10, y: 20, w: 40, h: 60 });
    expect(boxFromDrag([7, 7], [7, 7])).toEqual({ x: 7, y: 7, w: 0, h: 0 });
  });
});

describe('cropRect', () => {
  const image = { width: 1000, height: 800 };

  it('grows the box by 8 px by default and rounds outward', () => {
    expect(cropRect({ x: 100.4, y: 200.6, w: 50.2, h: 20.1 }, image)).toEqual({ x: 92, y: 192, w: 67, h: 37 });
  });

  it('uses the given padding', () => {
    expect(cropRect({ x: 100, y: 200, w: 50, h: 20 }, image, 0)).toEqual({ x: 100, y: 200, w: 50, h: 20 });
    expect(cropRect({ x: 100, y: 200, w: 50, h: 20 }, image, 20)).toEqual({ x: 80, y: 180, w: 90, h: 60 });
  });

  it('clamps to the image', () => {
    expect(cropRect({ x: -30, y: 790, w: 60, h: 50 }, image)).toEqual({ x: 0, y: 782, w: 38, h: 18 });
    expect(cropRect({ x: 990, y: -5, w: 100, h: 10 }, image)).toEqual({ x: 982, y: 0, w: 18, h: 13 });
  });

  it('returns null when the box does not overlap the image', () => {
    expect(cropRect({ x: 1000, y: 10, w: 20, h: 20 }, image)).toBeNull();
    expect(cropRect({ x: -50, y: 10, w: 50, h: 20 }, image)).toBeNull();
    expect(cropRect({ x: 10, y: 900, w: 20, h: 20 }, image)).toBeNull();
    expect(cropRect({ x: 10, y: 10, w: 20, h: 20 }, { width: 0, height: 0 })).toBeNull();
  });

  it('is at least 1 × 1 for a click without a drag', () => {
    const rect = cropRect({ x: 999.5, y: 799.5, w: 0, h: 0 }, image, 0);
    expect(rect).toEqual({ x: 999, y: 799, w: 1, h: 1 });
  });
});
