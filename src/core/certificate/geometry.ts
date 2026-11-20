// Boxes, reading order and crop maths. Pure functions over image-pixel coordinates.
import type { Box, OcrLine, Point } from './types';

/** Axis-aligned bounding box of the points (a zero box at the origin for no points). */
export function polyToBox(poly: readonly Point[]): Box {
  if (poly.length === 0) return { x: 0, y: 0, w: 0, h: 0 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of poly) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

/** Vertical centre of a box. */
export function centreY(box: Box): number {
  return box.y + box.h / 2;
}

/** Smallest box containing all the boxes (undefined for none). */
export function unionBoxes(boxes: readonly Box[]): Box | undefined {
  if (boxes.length === 0) return undefined;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const box of boxes) {
    minX = Math.min(minX, box.x);
    minY = Math.min(minY, box.y);
    maxX = Math.max(maxX, box.x + box.w);
    maxY = Math.max(maxY, box.y + box.h);
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

/**
 * The orderLines row rule, for any subset of lines: sort by cy, then box.x, then index; a line joins the current
 * row when its cy ≤ cy(first line of the row) + 0.5·h(first line of the row). Rows come top to bottom, each sorted
 * by box.x, then index.
 */
export function groupRows(indexes: readonly number[], boxes: readonly Box[]): number[][] {
  return groupRowsWithAnchors(indexes, boxes).map((row) => row.members);
}

export interface Row {
  /** The line that started the row (smallest cy); "the first line of the row". */
  anchor: number;
  /** All lines of the row, ordered by box.x, then index. */
  members: number[];
}

/** groupRows, also returning each row's first line (the one whose cy and h decide who joins the row). */
export function groupRowsWithAnchors(indexes: readonly number[], boxes: readonly Box[]): Row[] {
  const sorted = [...indexes].sort((a, b) => {
    const ba = boxes[a] as Box;
    const bb = boxes[b] as Box;
    return centreY(ba) - centreY(bb) || ba.x - bb.x || a - b;
  });
  const rows: Row[] = [];
  let current: Row | undefined;
  let limit = -Infinity;
  for (const index of sorted) {
    const box = boxes[index] as Box;
    if (current !== undefined && centreY(box) <= limit) {
      current.members.push(index);
    } else {
      current = { anchor: index, members: [index] };
      rows.push(current);
      limit = centreY(box) + 0.5 * box.h;
    }
  }
  for (const row of rows) row.members.sort((a, b) => (boxes[a] as Box).x - (boxes[b] as Box).x || a - b);
  return rows;
}

/** Line indexes in reading order: rows top to bottom, left to right inside a row. */
export function orderLines(lines: readonly OcrLine[]): number[] {
  const boxes = lines.map((line) => polyToBox(line.poly));
  return groupRows(
    lines.map((_, index) => index),
    boxes,
  ).flat();
}

/** The rectangle between two drag corners, in any order. */
export function boxFromDrag(a: Point, b: Point): Box {
  return {
    x: Math.min(a[0], b[0]),
    y: Math.min(a[1], b[1]),
    w: Math.abs(a[0] - b[0]),
    h: Math.abs(a[1] - b[1]),
  };
}

/**
 * The pixel rectangle to crop for re-reading a box: grown by `pad` on every side, clamped to the image, rounded
 * outward to whole pixels. null when the box does not overlap the image.
 */
export function cropRect(box: Box, image: { width: number; height: number }, pad = 8): Box | null {
  const { width, height } = image;
  const values = [box.x, box.y, box.w, box.h, width, height, pad];
  if (!values.every(Number.isFinite) || width < 1 || height < 1 || box.w < 0 || box.h < 0) return null;
  const overlaps = box.x < width && box.x + box.w > 0 && box.y < height && box.y + box.h > 0;
  if (!overlaps) return null;

  const left = Math.floor(Math.max(0, box.x - pad));
  const top = Math.floor(Math.max(0, box.y - pad));
  const right = Math.ceil(Math.min(width, box.x + box.w + pad));
  const bottom = Math.ceil(Math.min(height, box.y + box.h + pad));
  return { x: left, y: top, w: Math.max(1, right - left), h: Math.max(1, bottom - top) };
}
