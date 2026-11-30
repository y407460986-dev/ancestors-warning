import { useRef } from 'react';
import type { ReactNode } from 'react';
import { usePresence } from './use-presence';

/**
 * Step 12 M7: a note or label that leaves fades out instead of vanishing (and fades in when it comes). It keeps its
 * last content while it fades, like `Disclosure`, but never changes the height: for reserved lines and labels.
 */
export function Fade({ show, children, className }: { show: boolean; children?: ReactNode; className?: string }) {
  const { mounted, state } = usePresence(show);
  const last = useRef<ReactNode>(children);
  if (show) last.current = children;
  if (!mounted) {
    last.current = null;
    return null;
  }
  return (
    <span className={className === undefined || className === '' ? 'motion-presence' : `motion-presence ${className}`} data-state={state}>
      {show ? children : last.current}
    </span>
  );
}
