import { useLayoutEffect } from 'react';
import { getStage } from './stage';

/**
 * Whether the blackout can play now: at night, with motion welcome and WebGL (S). Read while rendering, so the tree
 * knows whether its new portraits start under a cloth or simply cross-fade in.
 */
export function canBlackout(): boolean {
  return typeof window !== 'undefined' && getStage().canBlackout();
}

/**
 * Plays the blackout once while `active` (kickoff/acceptance/11-haunting.md, S): armed before the first frame, it
 * starts after the view transition to the tree and ends by itself after 2.2 s, or at once on any key, press, wheel
 * or touch. Leaving the tree ends it.
 */
export function useBlackout(active: boolean): void {
  useLayoutEffect(() => {
    if (!active) return;
    const stage = getStage();
    stage.blackout();
    return () => stage.endBlackout();
  }, [active]);
}
