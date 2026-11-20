import { describe, expect, it } from 'vitest';
import { toOcrLines } from './adapter';

describe('toOcrLines', () => {
  it('copies text, score and polygon as [x, y] pairs', () => {
    expect(
      toOcrLines([
        { poly: [[1, 2], [30, 2], [30, 12], [1, 12]], text: 'Dropsy', score: 0.91 },
      ]),
    ).toEqual([{ poly: [[1, 2], [30, 2], [30, 12], [1, 12]], text: 'Dropsy', score: 0.91 }]);
  });

  it('drops items whose text is missing, empty or only spaces, and keeps other text unchanged', () => {
    const lines = toOcrLines([
      { poly: [], text: '' },
      { poly: [], text: '   ' },
      { poly: [] },
      { poly: [], text: '  Male ', score: 0.9 },
    ]);
    expect(lines).toEqual([{ poly: [], text: '  Male ', score: 0.9 }]);
  });

  it('turns a missing or NaN score into 0 and clamps to 0..1', () => {
    const scores = toOcrLines([
      { text: 'a' },
      { text: 'b', score: Number.NaN },
      { text: 'c', score: 1.4 },
      { text: 'd', score: -0.2 },
      { text: 'e', score: 0.5 },
    ]).map((line) => line.score);
    expect(scores).toEqual([0, 0, 1, 0, 0.5]);
  });

  it('copies only the first two numbers of each point, and an empty polygon when it is missing', () => {
    const [line] = toOcrLines([{ poly: [[1, 2, 3], [4, 5]], text: 'x', score: 1 }]);
    expect(line?.poly).toEqual([[1, 2], [4, 5]]);
    expect(toOcrLines([{ text: 'x', score: 1 }])[0]?.poly).toEqual([]);
  });

  it('does not share arrays with the SDK result', () => {
    const point = [1, 2];
    const [line] = toOcrLines([{ poly: [point], text: 'x', score: 1 }]);
    point[0] = 99;
    expect(line?.poly[0]).toEqual([1, 2]);
  });
});
