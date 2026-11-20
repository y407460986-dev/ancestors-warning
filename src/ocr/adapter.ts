// Converts PaddleOCR.js result items into our OcrLine. Pure: no SDK import.
import type { OcrLine, Point } from '../core/certificate';

export function toOcrLines(
  items: ReadonlyArray<{ poly?: ReadonlyArray<ReadonlyArray<number>>; text?: string; score?: number }>,
): OcrLine[] {
  const lines: OcrLine[] = [];
  for (const item of items) {
    const text = item.text;
    if (typeof text !== 'string' || text.trim() === '') continue;
    const raw = item.score;
    const score = typeof raw === 'number' && !Number.isNaN(raw) ? Math.min(1, Math.max(0, raw)) : 0;
    const poly: Point[] = (item.poly ?? []).map((point): Point => [Number(point[0] ?? 0), Number(point[1] ?? 0)]);
    lines.push({ poly, text, score });
  }
  return lines;
}
