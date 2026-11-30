import { useLayoutEffect, useRef } from 'react';
import { getStage } from './stage';
import type { StageHandle, StageInput } from './stage';

/**
 * A sheet of paper with a face pressing through it (kickoff/acceptance/11-haunting.md, C): `amount` 0..1 says how far
 * it has come through, and eases there (tau 400 ms). 220 px high (260 px from 640 px wide); the face sits on the
 * right, or in the middle of a narrow sheet. Decorative: the text next to it says what it means.
 */
export function PaperFace({ amount }: { amount: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const handle = useRef<StageHandle | null>(null);
  const input: StageInput = { kind: 'paper', amount: Number.isFinite(amount) ? Math.min(1, Math.max(0, amount)) : 0 };
  const latest = useRef(input);
  latest.current = input;

  useLayoutEffect(() => {
    if (canvas.current === null) return;
    const added = getStage().add(canvas.current, latest.current);
    handle.current = added;
    return () => {
      added.remove();
      handle.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    handle.current?.update(latest.current);
  });

  return (
    <div className="haunt haunt-paper" aria-hidden="true">
      <canvas ref={canvas} aria-hidden="true" className="haunt-canvas" width={300} height={110} />
    </div>
  );
}
