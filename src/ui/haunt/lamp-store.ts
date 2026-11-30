// The lamp in the page: `<html data-lamp="night|day">` (set by main.tsx before the first render), remembered in this
// browser's local storage through lamp.ts, and a tiny store so React and the stage hear when it changes.
import { useSyncExternalStore } from 'react';
import { LAMP_KEY, writeLamp } from './lamp';
import type { Lamp, LampStorage } from './lamp';

const listeners = new Set<() => void>();

/** The browser's storage, or one that throws (so lamp.ts falls back to night) when there is none. */
export function browserStorage(): LampStorage {
  const storage = (globalThis as { localStorage?: LampStorage }).localStorage;
  if (storage === undefined || storage === null) throw new Error(`No storage for ${LAMP_KEY}.`);
  return storage;
}

/** The lamp shown now; night when there is no document (tests, server rendering). */
export function currentLamp(): Lamp {
  const doc = (globalThis as { document?: Document }).document;
  return doc?.documentElement.dataset.lamp === 'day' ? 'day' : 'night';
}

/** Shows and remembers a lamp, and tells everyone who listens. */
export function setLamp(lamp: Lamp): void {
  const doc = (globalThis as { document?: Document }).document;
  if (doc !== undefined) doc.documentElement.dataset.lamp = lamp;
  writeLamp(browserStorage, lamp);
  for (const listener of [...listeners]) listener();
}

export function subscribeLamp(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The current lamp, re-rendering when it changes. */
export function useLamp(): Lamp {
  return useSyncExternalStore(subscribeLamp, currentLamp, () => 'night');
}
