// Step 13 (kickoff/acceptance/13-reading-room.md, R): the pure part of the reading room. No React, no DOM, no clock, no
// randomness.
import type { Box, FieldKey } from '../../core/certificate';
import type { Person, PersonId } from '../../core/graph';
import { conditionGroup } from '../../core/insights';
import type { ConditionGroup } from '../../core/insights';
import { CARD } from '../tree-geometry';
import type { TreeGeometry } from '../tree-geometry';

export type XY = readonly [number, number];

export function liftOrder(boxes: Readonly<Partial<Record<FieldKey, Box>>>, scanMs: number): { key: FieldKey; at: number }[] {
  const list = (Object.keys(boxes) as FieldKey[]).flatMap((key) => {
    const b = boxes[key];
    return b === undefined ? [] : [{ key, b }];
  });
  if (list.length === 0) return [];
  const top = Math.min(...list.map(({ b }) => b.y));
  const bottom = Math.max(...list.map(({ b }) => b.y + b.h));
  const span = bottom - top;
  return list
    .map(({ key, b }) => ({ key, cy: b.y + b.h / 2, left: b.x }))
    .sort((p, q) => p.cy - q.cy || p.left - q.left)
    .map(({ key, cy }) => ({ key, at: span > 0 ? Math.min(scanMs, Math.max(0, ((cy - top) / span) * scanMs)) : 0 }));
}

const EPS = 0.5;
const near = (a: number, b: number) => Math.abs(a - b) <= EPS;
const key = (p: XY) => `${Math.round(p[0] * 2) / 2},${Math.round(p[1] * 2) / 2}`;

function onSegment(p: XY, s: { x1: number; y1: number; x2: number; y2: number }): boolean {
  const dx = s.x2 - s.x1, dy = s.y2 - s.y1, len2 = dx * dx + dy * dy;
  if (len2 === 0) return near(p[0], s.x1) && near(p[1], s.y1);
  const t = ((p[0] - s.x1) * dx + (p[1] - s.y1) * dy) / len2;
  if (t < -0.001 || t > 1.001) return false;
  const cx = s.x1 + t * dx, cy = s.y1 + t * dy;
  return Math.hypot(p[0] - cx, p[1] - cy) <= EPS;
}

function onCardEdge(p: XY, box: { left: number; top: number; bottom: number }): boolean {
  const right = box.left + CARD.width;
  const inX = p[0] >= box.left - EPS && p[0] <= right + EPS;
  const inY = p[1] >= box.top - EPS && p[1] <= box.bottom + EPS;
  return (inX && (near(p[1], box.top) || near(p[1], box.bottom))) || (inY && (near(p[0], box.left) || near(p[0], right)));
}

export function threadRoute(geometry: TreeGeometry, from: PersonId, to: PersonId): XY[] | null {
  const start = geometry.boxes.get(from), end = geometry.boxes.get(to);
  if (start === undefined || end === undefined) return null;
  const points = new Map<string, XY>();
  for (const s of geometry.segments) for (const p of [[s.x1, s.y1], [s.x2, s.y2]] as XY[]) points.set(key(p), p);
  const all = [...points.values()];
  const edges = new Map<string, { to: string; w: number }[]>();
  const link = (a: XY, b: XY) => {
    const ka = key(a), kb = key(b);
    if (ka === kb) return;
    const w = Math.hypot(a[0] - b[0], a[1] - b[1]);
    (edges.get(ka) ?? edges.set(ka, []).get(ka)!).push({ to: kb, w });
    (edges.get(kb) ?? edges.set(kb, []).get(kb)!).push({ to: ka, w });
  };
  for (const s of geometry.segments) {
    const on = all.filter((p) => onSegment(p, s));
    const dx = s.x2 - s.x1, dy = s.y2 - s.y1;
    on.sort((p, q) => (p[0] - s.x1) * dx + (p[1] - s.y1) * dy - ((q[0] - s.x1) * dx + (q[1] - s.y1) * dy));
    for (let i = 1; i < on.length; i++) link(on[i - 1]!, on[i]!);
  }
  // Through a card: every point on a card's edge reaches every other point on the same card's edge.
  for (const box of geometry.boxes.values()) {
    const touching = all.filter((p) => onCardEdge(p, box));
    for (let i = 0; i < touching.length; i++) for (let j = i + 1; j < touching.length; j++) link(touching[i]!, touching[j]!);
  }
  const sources = all.filter((p) => onCardEdge(p, start));
  const targets = new Set(all.filter((p) => near(p[1], end.top) && p[0] >= end.left - EPS && p[0] <= end.left + CARD.width + EPS).map(key));
  if (sources.length === 0 || targets.size === 0) return null;
  const dist = new Map<string, number>(), prev = new Map<string, string>(), done = new Set<string>();
  for (const s of sources) dist.set(key(s), 0);
  for (;;) {
    let best: string | null = null;
    for (const [k, d] of dist) if (!done.has(k) && (best === null || d < (dist.get(best) as number))) best = k;
    if (best === null) return null;
    if (targets.has(best)) {
      const route: XY[] = [];
      for (let k: string | undefined = best; k !== undefined; k = prev.get(k)) route.unshift(points.get(k) as XY);
      return route;
    }
    done.add(best);
    for (const e of edges.get(best) ?? []) {
      const d = (dist.get(best) as number) + e.w;
      if (d < (dist.get(e.to) ?? Infinity)) { dist.set(e.to, d); prev.set(e.to, best); }
    }
  }
}

/**
 * T1: the pieces of a route that lie on the connector lines, for drawing: where the route passes through a card it
 * is cut (the tree's cards are transparent, so a line there would cross a name).
 */
export function alongLines(geometry: TreeGeometry, route: readonly XY[]): XY[][] {
  const pieces: XY[][] = [];
  let piece: XY[] = [];
  for (let i = 0; i < route.length; i++) {
    const point = route[i] as XY;
    if (piece.length === 0) {
      piece.push(point);
      continue;
    }
    const before = piece[piece.length - 1] as XY;
    if (geometry.segments.some((s) => onSegment(before, s) && onSegment(point, s))) piece.push(point);
    else {
      if (piece.length > 1) pieces.push(piece);
      piece = [point];
    }
  }
  if (piece.length > 1) pieces.push(piece);
  return pieces;
}

export const groupSendsThread = (group: ConditionGroup): boolean => group === 'heart' || group === 'cancer' || group === 'diabetes';

/**
 * T5 (review fix): a relative sends a thread for a chosen group only for an illness in that group that is not marked
 * "not a family risk". R0 reassures about such an illness; a thread would say the opposite.
 */
export function sendsThread(person: Pick<Person, 'conditions'>, group: ConditionGroup): boolean {
  return groupSendsThread(group) && person.conditions.some((c) => conditionGroup(c) === group && c.heritability !== 'not_a_family_risk');
}

/** T1, T3: the routes of the threads that reach me (me left out; a relative with no line to me gets none). */
export function threadRoutes(geometry: TreeGeometry, from: readonly PersonId[], meId: PersonId | null): XY[][] {
  if (meId === null) return [];
  return from.flatMap((id) => {
    if (id === meId) return [];
    const route = threadRoute(geometry, id, meId);
    return route === null || route.length < 2 ? [] : [route];
  });
}
