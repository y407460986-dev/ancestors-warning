// The saves of the family record in this browser, one after another (so the last change always wins), and Delete
// everything at the end of them. Step 12b R6: from the moment a deletion starts until it has finished, nothing is
// queued, so no change can write the record back after it was deleted. No React; the storage is passed in.
import type { FamilyRecord } from '../core/record';

export type SaveState = 'idle' | 'saving' | 'saved' | 'failed';

export interface SaveQueue {
  /** Queues saving `next`, now. False, and nothing queued, while a deletion runs. */
  persist(next: FamilyRecord): boolean;
  /**
   * Waits for the saves already queued, runs `remove` (the stored record is deleted), then `finish` (the record is
   * emptied and shown). Until both have run, or one has failed, `deleting()` is true and nothing can be saved.
   */
  deleteAll(remove: () => Promise<void>, finish: () => void | Promise<void>): Promise<void>;
  deleting(): boolean;
}

export function createSaveQueue(
  store: (record: FamilyRecord) => Promise<void>,
  report: (state: SaveState) => void,
  onError: (error: unknown) => void = () => {},
): SaveQueue {
  let chain: Promise<void> = Promise.resolve();
  let ticket = 0;
  let deleting = false;
  return {
    persist(next) {
      if (deleting) return false;
      report('saving');
      const mine = ++ticket;
      chain = chain
        .then(() => store(next))
        .then(
          () => {
            if (mine === ticket) report('saved');
          },
          (error: unknown) => {
            onError(error);
            if (mine === ticket) report('failed');
          },
        );
      return true;
    },
    async deleteAll(remove, finish) {
      deleting = true;
      ticket++; // the saves still queued no longer report
      try {
        await chain.catch(() => {});
        const done = remove();
        chain = done.catch(() => {});
        await done;
        await finish();
      } finally {
        deleting = false;
      }
    },
    deleting: () => deleting,
  };
}
