// Step 13 W3: a detail rising off the certificate and flying to its place. The one Web Animation of W, so it lives
// in src/ui/motion/ (Step 10: `.animate(` only here). Only transform and opacity move; times and curves are tokens.
import { EASE, MOTION } from './tokens';

/** Where a flight starts and lands, in page coordinates (CSS pixels from the top left of the document). */
export interface FlightEnd {
  left: number;
  top: number;
  /** The text's size there. */
  fontSize: number;
}

/**
 * Flies `text` from `from` to `to` inside `layer` (an absolutely placed, `aria-hidden` element at the document's top
 * left): it rises a little off the paper, arcs upward, and lands at the size of its place; `onLand` runs as it lands,
 * then the copy fades away. Returns a function that stops it at once (nothing lands).
 */
export function flyText(layer: HTMLElement, text: string, fontFamily: string, from: FlightEnd, to: FlightEnd, onLand: () => void): () => void {
  const word = document.createElement('span');
  word.className = 'flight-word';
  word.textContent = text;
  word.style.left = `${from.left}px`;
  word.style.top = `${from.top}px`;
  word.style.fontSize = `${from.fontSize}px`;
  word.style.fontFamily = fontFamily;
  layer.appendChild(word);
  const dx = to.left - from.left;
  const dy = to.top - from.top;
  const scale = to.fontSize / Math.max(1, from.fontSize);
  const lift = Math.min(70, Math.abs(dy) * 0.25 + 30);
  let landed = false;
  const flight = word.animate(
    [
      { transform: 'translate(0px, 0px) scale(1)', opacity: 0 },
      { transform: `translate(0px, ${-from.fontSize * 0.5}px) scale(1.03)`, opacity: 1, offset: 0.2 },
      { transform: `translate(${dx * 0.55}px, ${dy * 0.55 - lift}px) scale(${(1 + scale) / 2})`, opacity: 1, offset: 0.62 },
      { transform: `translate(${dx}px, ${dy}px) scale(${scale})`, opacity: 1 },
    ],
    { duration: MOTION.flight, easing: EASE.inOut, fill: 'forwards' },
  );
  let fade: Animation | null = null;
  flight.onfinish = () => {
    landed = true;
    onLand();
    fade = word.animate([{ opacity: 1 }, { opacity: 0 }], { duration: MOTION.exit, easing: EASE.in, fill: 'forwards' });
    fade.onfinish = () => word.remove();
  };
  return () => {
    flight.cancel();
    fade?.cancel();
    word.remove();
    if (!landed) landed = true;
  };
}
