// Baking for the page (kickoff/acceptance/11-haunting.md, C): every picture is baked once in a worker and cached by
// everything that changes its bytes. If the worker cannot start, pictures are baked on the main thread when the
// browser is idle. Nothing here leaves the browser.
import type { BakeInput } from './bake';
import type { BakeRequest, BakeResponse } from './bake.worker';

export interface Baked {
  key: string;
  bytes: Uint8ClampedArray;
  width: number;
  height: number;
}

/** Everything that changes the bytes of a picture. */
export function bakeKey({ picture, look, width, height, scale, centerX, centerY }: BakeInput): string {
  // cloth and paper only read the seed; a face also reads how gaunt it is, the hair and the beard
  const shape = picture === 'face' ? [look.seed, look.gaunt, look.woman, look.beard] : [look.seed];
  return JSON.stringify([picture, ...shape, width, height, scale, centerX, centerY]);
}

const cache = new Map<string, Promise<Baked>>();
const MAX_CACHED = 160;

type Pending = { input: BakeInput; key: string; resolve: (baked: Baked) => void; reject: (error: Error) => void };

/** One worker and the bake it is working on (each takes one at a time, so urgent bakes can go first). */
interface Slot {
  worker: Worker;
  busy: { id: number; entry: Pending } | null;
}

/** Two workers where the computer has four or more threads, else one. */
const WORKERS = Math.max(1, Math.min(2, Math.floor(((globalThis as { navigator?: { hardwareConcurrency?: number } }).navigator?.hardwareConcurrency ?? 1) / 2)));
const slots: Slot[] = [];
let workerBroken = false;
let nextId = 1;
/** Waiting to be sent: urgent ones (a portrait about to be revealed) at the front. */
const queue: Pending[] = [];

function finish(entry: Pending, bytes: Uint8ClampedArray): void {
  entry.resolve({ key: entry.key, bytes, width: entry.input.width, height: entry.input.height });
}

/** Bakes on the main thread, one picture per idle period (or after a short wait where idle callbacks are missing). */
function bakeWhenIdle(entry: Pending): void {
  const run = () => {
    import('./bake')
      .then(({ bake }) => finish(entry, bake(entry.input)))
      .catch((error: unknown) => entry.reject(error instanceof Error ? error : new Error(String(error))));
  };
  const idle = (globalThis as { requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number }).requestIdleCallback;
  if (typeof idle === 'function') idle(run, { timeout: 2000 });
  else setTimeout(run, 50);
}

function giveUpOnWorker(): void {
  workerBroken = true;
  const waiting = [...slots.flatMap((slot) => (slot.busy === null ? [] : [slot.busy.entry])), ...queue.splice(0)];
  for (const slot of slots.splice(0)) slot.worker.terminate();
  for (const entry of waiting) bakeWhenIdle(entry);
}

/** Starts the workers on the first bake; false when no worker can start. */
function startWorkers(): boolean {
  if (workerBroken) return false;
  while (slots.length < WORKERS) {
    try {
      const slot: Slot = { worker: new Worker(new URL('./bake.worker.ts', import.meta.url), { type: 'module' }), busy: null };
      slot.worker.onmessage = (event: MessageEvent<BakeResponse>) => {
        const busy = slot.busy;
        if (busy === null || busy.id !== event.data.id) return;
        slot.busy = null;
        if ('bytes' in event.data) finish(busy.entry, event.data.bytes);
        else bakeWhenIdle(busy.entry); // a bake that failed in the worker gets one more try on the page
        pump();
      };
      slot.worker.onerror = (event) => {
        event.preventDefault();
        giveUpOnWorker();
      };
      slots.push(slot);
    } catch {
      break;
    }
  }
  if (slots.length === 0) workerBroken = true;
  return slots.length > 0;
}

/** Sends waiting bakes to the workers that are free, or bakes them on the page without workers. */
function pump(): void {
  if (queue.length === 0) return;
  if (!startWorkers()) {
    for (const entry of queue.splice(0)) bakeWhenIdle(entry);
    return;
  }
  for (const slot of slots) {
    if (slot.busy !== null) continue;
    const entry = queue.shift();
    if (entry === undefined) return;
    const id = nextId++;
    slot.busy = { id, entry };
    const request: BakeRequest = { id, input: entry.input };
    try {
      slot.worker.postMessage(request);
    } catch {
      slot.busy = null;
      bakeWhenIdle(entry);
    }
  }
}

/**
 * The baked bytes of a picture: from the cache, the worker, or (without a worker) the main thread when idle.
 * `urgent` bakes (the portraits a blackout is about to reveal) go before the others that are still waiting.
 */
export function requestBake(input: BakeInput, urgent = false): Promise<Baked> {
  const key = bakeKey(input);
  const known = cache.get(key);
  if (known !== undefined) {
    cache.delete(key);
    cache.set(key, known); // most recently used last
    if (urgent) {
      const waiting = queue.findIndex((entry) => entry.key === key);
      if (waiting > 0) queue.unshift(...queue.splice(waiting, 1));
    }
    return known;
  }
  const promise = new Promise<Baked>((resolve, reject) => {
    const entry: Pending = { input, key, resolve, reject };
    if (urgent) queue.unshift(entry);
    else queue.push(entry);
    pump();
  });
  promise.catch(() => cache.delete(key)); // a failed bake may be tried again later
  cache.set(key, promise);
  while (cache.size > MAX_CACHED) cache.delete(cache.keys().next().value as string);
  return promise;
}
