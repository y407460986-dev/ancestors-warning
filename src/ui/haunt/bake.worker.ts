// Bakes pictures off the page (kickoff/acceptance/11-haunting.md, C): 50–150 ms each, so the page never waits.
// Started by bake-client.ts with `new Worker(new URL('./bake.worker.ts', import.meta.url), { type: 'module' })`.
import { bake } from './bake';
import type { BakeInput } from './bake';

export interface BakeRequest {
  id: number;
  input: BakeInput;
}

export type BakeResponse = { id: number; bytes: Uint8ClampedArray } | { id: number; error: string };

/** The worker's own scope, typed by hand (the app's TypeScript settings know the window, not workers). */
const scope = self as unknown as {
  onmessage: ((event: MessageEvent<BakeRequest>) => void) | null;
  postMessage: (message: BakeResponse, transfer?: Transferable[]) => void;
};

scope.onmessage = (event) => {
  const { id, input } = event.data;
  try {
    const bytes = bake(input);
    scope.postMessage({ id, bytes }, [bytes.buffer]);
  } catch (error) {
    scope.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  }
};
