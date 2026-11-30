import { useLayoutEffect, useRef } from 'react';
import { getStage } from './stage';

/**
 * The one flame and the blackout's veil (kickoff/acceptance/11-haunting.md, C and S). Both are decorative, take no
 * pointer events and are placed by the stage: the flame follows a fine pointer over the header scene and the tree
 * (never over controls, never under reduced motion, never by day); the veil dims the page behind the portraits by
 * at most about 45 % during the blackout, so text keeps 4.5:1.
 */
export function HauntLayer() {
  const flame = useRef<HTMLDivElement>(null);
  const veil = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const stage = getStage();
    stage.bindLayer(flame.current, veil.current);
    return () => stage.bindLayer(null, null);
  }, []);
  return (
    <>
      <div ref={veil} className="haunt haunt-veil" aria-hidden="true" />
      <div ref={flame} className="haunt haunt-flame" aria-hidden="true" />
    </>
  );
}
