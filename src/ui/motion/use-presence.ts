import { useEffect, useState } from 'react';
import { nextPresence } from './helpers';
import type { PresenceState } from './helpers';
import { MOTION } from './tokens';

/**
 * Keeps an element mounted while it plays its exit (C). Showing it again during the exit keeps the same element, so
 * its CSS transition reverses in place instead of starting over.
 */
export function usePresence(open: boolean, exitMs: number = MOTION.exit): { mounted: boolean; state: 'open' | 'closing' } {
  const [state, setState] = useState<PresenceState>(open ? 'open' : 'closed');
  const current = nextPresence(state, open ? 'show' : 'hide');
  if (current !== state) setState(current); // an update during render: React renders again before committing

  useEffect(() => {
    if (current !== 'closing') return;
    const timer = setTimeout(() => setState((now) => nextPresence(now, 'exit-done')), Math.max(0, exitMs));
    return () => clearTimeout(timer);
  }, [current, exitMs]);

  return { mounted: current !== 'closed', state: current === 'closing' ? 'closing' : 'open' };
}
