// Step 12b Q3: what can wait until the page's text is on screen. Measured on this machine (.kiro/specs/ease/design.md,
// Step 12b Verification): the header's blank scene <canvas>, present in the first frame, delays the first contentful
// paint by about 80 ms; added right after it, nothing moves (its box is sized by CSS) and nothing is lost (the
// pictures are drawn later anyway, once the renderer has started, P3).
import { useEffect, useState } from 'react';

/** The longest anything waits for the first contentful paint (a page opened in a background tab paints late). */
const FALLBACK_MS = 3000;

function painted(): boolean {
  try {
    return performance.getEntriesByName('first-contentful-paint').length > 0;
  } catch {
    return true;
  }
}

/**
 * Calls `then` once the first contentful paint has happened: at once when it already has, or when there is no way to
 * know, and at the latest after FALLBACK_MS. Returns a function that cancels it.
 */
export function afterFirstContentfulPaint(then: () => void): () => void {
  if (typeof performance === 'undefined' || typeof PerformanceObserver !== 'function' || painted()) {
    then();
    return () => {};
  }
  let done = false;
  let observer: PerformanceObserver | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    done = true;
    observer?.disconnect();
    if (timer !== undefined) clearTimeout(timer);
  };
  const finish = () => {
    if (done) return;
    stop();
    then();
  };
  try {
    observer = new PerformanceObserver((list) => {
      if (list.getEntries().some((entry) => entry.name === 'first-contentful-paint')) finish();
    });
    observer.observe({ type: 'paint', buffered: true });
  } catch {
    finish();
    return () => {};
  }
  timer = setTimeout(finish, FALLBACK_MS);
  return stop;
}

/** False until the first contentful paint has happened (true straight away for anything mounted after it). */
export function useFirstContentfulPaint(): boolean {
  const [done, setDone] = useState(() => typeof performance === 'undefined' || painted());
  useEffect(() => {
    if (done) return;
    return afterFirstContentfulPaint(() => setDone(true));
  }, [done]);
  return done;
}
