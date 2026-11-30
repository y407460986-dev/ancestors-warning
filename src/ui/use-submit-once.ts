// Step 12 G2: a submit that is already being handled is ignored until it has finished, and a form that saved is done
// for good (opening its panel again mounts a new form, with a new React key).
import { useCallback, useRef } from 'react';

export function useSubmitOnce(): (run: () => boolean) => void {
  const state = useRef<'ready' | 'busy' | 'done'>('ready');
  return useCallback((run: () => boolean) => {
    if (state.current !== 'ready') return;
    state.current = 'busy';
    let saved = false;
    try {
      saved = run();
    } finally {
      state.current = saved ? 'done' : 'ready';
    }
  }, []);
}

/** The current year, for lifeFromYears (the flow module has no clock). */
export function thisYear(): number {
  return new Date().getFullYear();
}
