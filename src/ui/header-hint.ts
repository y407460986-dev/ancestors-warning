// Step 12b Q3: one yes/no in this browser's local storage, "people were recorded the last time the record was shown",
// so the header knows before the record has loaded whether it must wait unseen (a returning visit with people: the
// nav and the header's height change once the record is known) or can be shown at once (a first visit, or nobody
// recorded: it is already in its final state). No names, no counts. It never decides what is loaded or saved; a wrong
// hint costs at most one wait or one change of the header. Nothing here leaves the browser.

export const HEADER_HINT_KEY = 'ancestors-warning.has-people';

/** The part of a Web Storage object the hint uses. */
export interface HintStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** The browser's local storage; throws where there is none (the hint is then simply "no"). */
export function browserHintStorage(): HintStorage {
  const storage = (globalThis as { localStorage?: HintStorage }).localStorage;
  if (storage === undefined || storage === null) throw new Error(`No storage for ${HEADER_HINT_KEY}.`);
  return storage;
}

/** True only when the hint says people were recorded; false when it is missing or cannot be read. */
export function readHeaderHint(storage: () => HintStorage): boolean {
  try {
    return storage().getItem(HEADER_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

/** Remembers whether people are recorded: `1`, or no key at all. Never throws. */
export function writeHeaderHint(storage: () => HintStorage, hasPeople: boolean): void {
  try {
    if (hasPeople) storage().setItem(HEADER_HINT_KEY, '1');
    else storage().removeItem(HEADER_HINT_KEY);
  } catch {
    // a full or blocked storage only means the header may wait once more, or change once
  }
}
