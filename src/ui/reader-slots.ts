// Step 12b R7: Cancel keeps the last read. The reader holds the read on screen and at most one finished read behind
// "Back to the last certificate" (design.md, decision 4). A finished read moves behind that button before a new image
// is prepared, so Cancel at any moment of the new read brings it back with its corrections. Pure: the reads, how to
// tell them apart and how to let one go are passed in.

export interface SlotRules<S, I> {
  /** The read has finished (it has details to check). */
  finished(read: S): boolean;
  /** The image a read holds; two reads with the same image are the same read. */
  imageOf(read: S): I | null;
  /** Releases a read's image (its object URL and bitmap). */
  letGo(read: S): void;
}

function sameRead<S, I>(a: S | null, b: S | null, rules: SlotRules<S, I>): boolean {
  if (a === null || b === null) return false;
  const image = rules.imageOf(a);
  return image !== null && image === rules.imageOf(b);
}

/**
 * Before a new image is prepared: a finished read on screen becomes the last read (the one that was there is let
 * go), and the screen may go on showing it, because it is kept. An unfinished read stays where it is; it is let go
 * once the new image is ready (`leaveBehind`) or the new read is cancelled (`bringBack`). Returns the new last read.
 */
export function makeRoom<S, I>(current: S, last: S | null, rules: SlotRules<S, I>): S | null {
  if (!rules.finished(current) || sameRead(current, last, rules)) return last;
  if (last !== null) rules.letGo(last);
  return current;
}

/** The new image is ready: the read on screen goes, unless it is the one kept behind "Back to the last certificate". */
export function leaveBehind<S, I>(current: S, last: S | null, rules: SlotRules<S, I>): void {
  if (!sameRead(current, last, rules)) rules.letGo(current);
}

/** Cancel, or "Back to the last certificate": the read on screen goes (unless it is the last one); the last comes back. */
export function bringBack<S, I>(current: S, last: S | null, rules: SlotRules<S, I>): S | null {
  leaveBehind(current, last, rules);
  return last;
}

/** Whether the read on screen is the one kept as the last read (then it must not be offered as a way back). */
export function isTheLast<S, I>(current: S, last: S | null, rules: SlotRules<S, I>): boolean {
  return sameRead(current, last, rules);
}
