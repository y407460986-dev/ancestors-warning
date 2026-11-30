// Where each person card and connector line of the family tree goes, in CSS pixels. Pure; no React or DOM.
import type { PersonId } from '../core/graph';
import type { TreeLayout, TreePosition } from '../core/tree';

/**
 * Card size and spacing. All cards of a tree share one size so the connector lines meet them exactly (Step 07 D4);
 * `height` is the smallest card height, and Step 08 lets the whole tree's cards grow together (family-insights D3).
 * Step 11: each card is a portrait (150 × 196) with its text beside it, straight on the dark wall.
 */
export const CARD = { width: 328, height: 214, gapX: 16, gapY: 56, pad: 12 } as const;

export interface TreeBox {
  left: number;
  top: number;
  centerX: number;
  bottom: number;
}

export interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface TreeGeometry {
  width: number;
  height: number;
  boxes: Map<PersonId, TreeBox>;
  segments: Segment[];
}

function boxAt({ row, x }: TreePosition, widest: number, height: number): TreeBox {
  const left = CARD.pad + ((widest - 1) / 2 + x) * (CARD.width + CARD.gapX);
  const top = CARD.pad + row * (height + CARD.gapY);
  return { left, top, centerX: left + CARD.width / 2, bottom: top + height };
}

/**
 * Boxes from each person's row and x, and the U2 connectors of each union:
 * parents in one row are joined by a line, a line drops from their middle (or from under the only parent) to a bar
 * half a gap above the highest child row, and a line drops from the bar to each child; parents in different rows
 * get a straight line from each parent to each child.
 * `cardHeight` is one height for every card of the tree (Step 08: cards grow to fit their illness chips).
 */
export function treeGeometry(layout: TreeLayout, cardHeight: number = CARD.height): TreeGeometry {
  const height = Number.isFinite(cardHeight) && cardHeight > 0 ? cardHeight : CARD.height;
  const widest = Math.max(0, ...layout.rows.map((row) => row.length));
  const boxes = new Map<PersonId, TreeBox>();
  for (const row of layout.rows) {
    for (const id of row) {
      if (Object.hasOwn(layout.position, id)) boxes.set(id, boxAt(layout.position[id] as TreePosition, widest, height));
    }
  }
  const segments: Segment[] = [];
  for (const union of layout.unions) {
    const parents = union.parentIds.flatMap((id) => (boxes.has(id) ? [boxes.get(id) as TreeBox] : []));
    const children = union.childIds.flatMap((id) => (boxes.has(id) ? [boxes.get(id) as TreeBox] : []));
    if (parents.length === 0 || children.length === 0) continue;

    if (!parents.every((box) => box.top === (parents[0] as TreeBox).top)) {
      for (const parent of parents) {
        for (const child of children) segments.push({ x1: parent.centerX, y1: parent.bottom, x2: child.centerX, y2: child.top });
      }
      continue;
    }

    let dropX: number;
    let dropY: number;
    if (parents.length >= 2) {
      const sorted = [...parents].sort((a, b) => a.left - b.left);
      const first = sorted[0] as TreeBox;
      const last = sorted[sorted.length - 1] as TreeBox;
      const middleY = first.top + height / 2;
      segments.push({ x1: first.left + CARD.width, y1: middleY, x2: last.left, y2: middleY });
      dropX = (first.centerX + last.centerX) / 2;
      dropY = middleY;
    } else {
      const only = parents[0] as TreeBox;
      dropX = only.centerX;
      dropY = only.bottom;
    }
    const barY = Math.min(...children.map((child) => child.top)) - CARD.gapY / 2;
    segments.push({ x1: dropX, y1: dropY, x2: dropX, y2: barY });
    const xs = [dropX, ...children.map((child) => child.centerX)];
    const barLeft = Math.min(...xs);
    const barRight = Math.max(...xs);
    if (barRight > barLeft) segments.push({ x1: barLeft, y1: barY, x2: barRight, y2: barY });
    for (const child of children) segments.push({ x1: child.centerX, y1: barY, x2: child.centerX, y2: child.top });
  }
  const rows = layout.rows.length;
  return {
    width: widest === 0 ? 0 : 2 * CARD.pad + widest * CARD.width + (widest - 1) * CARD.gapX,
    height: rows === 0 ? 0 : 2 * CARD.pad + rows * height + (rows - 1) * CARD.gapY,
    boxes,
    segments,
  };
}
