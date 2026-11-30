// Step 12b R6: Delete everything is final. A change that arrives while the deletion runs is refused and queues no
// save, so the record cannot come back after a reload.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createRecord } from '../core/record';
import type { FamilyRecord } from '../core/record';
import { meOnly, recordOf } from './flow/test-families';
import { createSaveQueue } from './save-queue';
import type { SaveState } from './save-queue';

function deferred() {
  let resolve: () => void = () => {};
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('R6: the deletion closes the save queue', () => {
  it('refuses saves while it runs, runs the saves queued before it first, and opens again after', async () => {
    const log: string[] = [];
    const states: SaveState[] = [];
    const slowSave = deferred();
    const store = async (record: FamilyRecord) => {
      log.push(`store ${Object.keys(record.family.people).length}`);
      if (log.length === 1) await slowSave.promise;
    };
    const queue = createSaveQueue(store, (state) => states.push(state));
    expect(queue.persist(recordOf(meOnly()))).toBe(true); // a save still being written when the deletion starts

    const removal = deferred();
    const deletion = queue.deleteAll(
      async () => {
        log.push('remove');
        await removal.promise;
      },
      () => {
        log.push('finish');
      },
    );
    expect(queue.deleting()).toBe(true);
    // A change arrives while the deletion runs: it is refused and queues nothing.
    expect(queue.persist(recordOf(meOnly()))).toBe(false);
    slowSave.resolve();
    await flush();
    expect(log).toEqual(['store 1', 'remove']);
    expect(queue.persist(recordOf(meOnly()))).toBe(false);
    removal.resolve();
    await deletion;
    expect(log).toEqual(['store 1', 'remove', 'finish']);
    expect(queue.deleting()).toBe(false);
    // The save that was queued before no longer reports (the deletion's view shows the end state).
    expect(states).toEqual(['saving']);

    expect(queue.persist(createRecord())).toBe(true);
    await flush();
    await flush();
    expect(log.at(-1)).toBe('store 0');
    expect(states.at(-1)).toBe('saved');
  });

  it('opens again when the deletion fails', async () => {
    const queue = createSaveQueue(async () => {}, () => {});
    await expect(
      queue.deleteAll(
        () => Promise.reject(new Error('blocked')),
        () => {},
      ),
    ).rejects.toThrow('blocked');
    expect(queue.deleting()).toBe(false);
    expect(queue.persist(createRecord())).toBe(true);
  });

  it('is wired so: App refuses every change while the deletion runs, before the ledger changes', () => {
    const app = readFileSync(fileURLToPath(new URL('../App.tsx', import.meta.url)), 'utf8');
    expect(app).toMatch(/function canChange\(\): boolean \{\s*return latest\.current\.ready && !store\.deleting\(\);/);
    expect(app).toMatch(/if \(!canChange\(\)\) return NOT_READY;\s*const result = ledger\.apply\(change\)/);
    expect(app).toMatch(/if \(!canChange\(\)\) return NOT_READY;\s*const before = ledger\.current\(\);\s*const result = change\(before\)/);
    expect(app).toMatch(/if \(!canChange\(\)\) return;\s*const before = ledger\.current\(\);\s*ledger\.replace\(next\)/);
    expect(app).toMatch(/if \(entry === null \|\| !canChange\(\)\) return;/);
    expect(app).not.toMatch(/if \(!latest\.current\.ready\) return NOT_READY/);
    const hook = readFileSync(fileURLToPath(new URL('./use-family-record.ts', import.meta.url)), 'utf8');
    expect(hook).toMatch(/queue\.deleteAll\(deleteStoredRecord,/);
  });
});
