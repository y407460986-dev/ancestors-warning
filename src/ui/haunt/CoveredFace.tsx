import { useLayoutEffect, useRef } from 'react';
import { useFirstContentfulPaint } from './first-paint';
import { SCENE } from './settings';
import { getStage } from './stage';
import type { StageHandle, StageInput } from './stage';

/**
 * The breathing linen cloth behind the page header, at night only (kickoff/acceptance/11-haunting.md, C): someone
 * not recorded yet. With no people recorded the header is tall and the title stands below the face on a scrim that
 * reaches the page colour (`tall`); otherwise the scene sits dimly behind the normal header. Drawn at half resolution.
 * Step 12b Q3: the scene's box is there from the first frame (sized by CSS, so nothing moves), but its canvas joins
 * only after the first contentful paint: a canvas in the first frame delayed the page's text by about 80 ms here.
 */
export function CoveredFace({ tall }: { tall: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const handle = useRef<StageHandle | null>(null);
  const input: StageInput = { kind: 'scene', tall };
  const latest = useRef(input);
  latest.current = input;
  const painted = useFirstContentfulPaint();

  useLayoutEffect(() => {
    if (!painted || canvas.current === null) return;
    const added = getStage().add(canvas.current, latest.current);
    handle.current = added;
    return () => {
      added.remove();
      handle.current = null;
    };
  }, [painted]);

  useLayoutEffect(() => {
    handle.current?.update(latest.current);
  });

  return (
    <div className="haunt haunt-scene" data-tall={tall ? '' : undefined} aria-hidden="true">
      <div className="haunt-scene-fade">
        {painted && <canvas ref={canvas} aria-hidden="true" className="haunt-canvas" width={SCENE.width / 2} height={SCENE.height / 2} />}
      </div>
    </div>
  );
}
