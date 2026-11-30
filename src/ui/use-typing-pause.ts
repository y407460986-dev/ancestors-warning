// Step 12 N5: no red while typing. A note that a term is unknown waits until typing has paused or the field lost
// the focus, and until there are at least three letters; a match shows at once.
import { useCallback, useEffect, useState } from 'react';

/** How long typing must pause before an "Unknown term" note shows. */
export const TYPING_PAUSE_MS = 800;

/** The fewest letters an "Unknown term" note waits for. */
export const UNKNOWN_MIN_LETTERS = 3;

/** The number of letters (any script) in a text. */
export function letterCount(text: string): number {
  return (text.match(/\p{L}/gu) ?? []).length;
}

/**
 * Whether `text` has settled: it has not changed for TYPING_PAUSE_MS, or `settle()` was called (on blur). The first
 * text (for example one read from a certificate) counts as settled.
 */
export function useSettledText(text: string): { settled: boolean; settle: () => void } {
  const [settledText, setSettledText] = useState(text);
  useEffect(() => {
    if (settledText === text) return;
    const timer = setTimeout(() => setSettledText(text), TYPING_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [text, settledText]);
  const settle = useCallback(() => setSettledText(text), [text]);
  return { settled: settledText === text, settle };
}

/** Whether an "Unknown term" note may show for this text now. */
export function mayShowUnknown(text: string, settled: boolean): boolean {
  return settled && letterCount(text) >= UNKNOWN_MIN_LETTERS;
}
