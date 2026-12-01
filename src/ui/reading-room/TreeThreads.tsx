import type { CSSProperties } from 'react';
import type { TreeGeometry } from '../tree-geometry';
import { alongLines } from './index';
import type { XY } from './index';

interface TreeThreadsProps {
  geometry: TreeGeometry;
  /** The routes that reach me (`threadRoutes`): the caller also lights my ring from them, so ring and threads agree. */
  routes: readonly (readonly XY[])[];
  /** The CSS colour of the threads: the illness group's. */
  colour: string;
}

const lengthOf = (piece: readonly XY[]) =>
  piece.slice(1).reduce((sum, point, i) => sum + Math.hypot(point[0] - (piece[i] as XY)[0], point[1] - (piece[i] as XY)[1]), 0);
const pathOf = (piece: readonly XY[]) => 'M' + piece.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' L');

/**
 * Step 13 T: from each marked relative, a thread in the group's colour runs along the connector lines to me (the
 * cards hide it where it passes behind them). All threads start together and take `--motion-sweep`, so they reach me
 * together; a one-shot CSS animation, which a change of the family does not replay (the caller gives a new `key`
 * only for a new choice, and keeps the threads mounted while the cards are measured again). Decorative: what it shows is said in text (T4).
 */
export function TreeThreads({ geometry, routes, colour }: TreeThreadsProps) {
  if (routes.length === 0) return null;
  return (
    <g className="tree-threads haunt" aria-hidden="true" style={{ '--thread': colour } as CSSProperties}>
      {routes.map((route, index) => {
        // Each piece along the lines draws in its turn: its delay is the share of the route before it.
        const pieces = alongLines(geometry, route);
        const total = pieces.reduce((sum, piece) => sum + lengthOf(piece), 0) || 1;
        let before = 0;
        return (
          <g key={index}>
            {pieces.map((piece, k) => {
              const length = lengthOf(piece);
              const style = { '--len': length.toFixed(1), '--from': (before / total).toFixed(3), '--part': (length / total).toFixed(3) } as CSSProperties;
              before += length;
              const d = pathOf(piece);
              return (
                <g key={k} style={style}>
                  <path className="tree-thread-glow" d={d} />
                  <path className="tree-thread" d={d} />
                </g>
              );
            })}
          </g>
        );
      })}
    </g>
  );
}
