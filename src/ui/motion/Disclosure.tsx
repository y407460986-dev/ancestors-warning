import { useEffect, useRef, useState } from 'react';
import type { ReactNode, TransitionEvent } from 'react';
import { MOTION } from './tokens';
import { usePresence } from './use-presence';

interface DisclosureProps {
  open: boolean;
  children?: ReactNode;
  id?: string;
  className?: string;
  /**
   * Step 12 B3: for a panel, Escape inside it calls this, which closes the panel and returns the focus to its
   * control. The innermost panel answers first.
   */
  onEscape?: () => void;
  /**
   * Step 12b Q3: `false` shows a panel that is already open on its first render without its entrance, for what the
   * page restores when it arrives (no layout shift); later openings and closings animate as usual.
   */
  appear?: boolean;
}

/**
 * A panel that expands under the control that opens it (class D, and C when a message pushes content down).
 * Rows go 0fr → 1fr with a fade (`.disclosure` in src/motion.css); closing plays the reverse, and either can be
 * interrupted. While it closes, the last open content stays (inert), so callers may render nothing when closed.
 * The inner wrapper clips only while it animates, so focus rings are not cut off at rest.
 */
export function Disclosure({ open, children, id, className, onEscape, appear = true }: DisclosureProps) {
  const { mounted, state } = usePresence(open);
  const last = useRef<ReactNode>(children);
  if (open) last.current = children;

  // Step 12b Q3: open at once on the first render, without the entrance, until the next frame.
  const [quiet, setQuiet] = useState(() => !appear && open);
  useEffect(() => {
    if (!quiet || typeof requestAnimationFrame !== 'function') return;
    const frame = requestAnimationFrame(() => setQuiet(false));
    return () => cancelAnimationFrame(frame);
  }, [quiet]);

  // The state the panel last finished animating to; `null` right after mounting (already 'open' when quiet).
  const [restingIn, setRestingIn] = useState<'open' | 'closing' | null>(() => (!appear && open ? 'open' : null));
  const animating = restingIn !== state;

  useEffect(() => {
    if (!mounted || !animating) return;
    // A fallback for browsers that skip the transition (no transitionend then).
    const timer = setTimeout(() => setRestingIn(state), (state === 'open' ? MOTION.base : MOTION.exit) + 100);
    return () => clearTimeout(timer);
  }, [mounted, animating, state]);

  useEffect(() => {
    if (!mounted) setRestingIn(null);
  }, [mounted]);

  if (!mounted) {
    // Step 12 G4: once closed, the old content is forgotten (a reopened form never comes back with it).
    last.current = null;
    return null;
  }

  function onTransitionEnd(event: TransitionEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget && event.propertyName === 'grid-template-rows') setRestingIn(state);
  }

  return (
    <div
      id={id}
      className={className === undefined || className === '' ? 'disclosure' : `disclosure ${className}`}
      data-state={state}
      data-animating={animating ? '' : undefined}
      data-appear={quiet ? 'instant' : undefined}
      inert={state === 'closing'}
      onTransitionEnd={onTransitionEnd}
      onKeyDown={
        onEscape === undefined
          ? undefined
          : (event) => {
              if (event.key !== 'Escape' || event.defaultPrevented || state !== 'open') return;
              event.preventDefault();
              event.stopPropagation();
              onEscape();
            }
      }
    >
      <div className="disclosure-inner">{open ? children : last.current}</div>
    </div>
  );
}
