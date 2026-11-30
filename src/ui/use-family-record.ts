// The family record of this browser: loaded on start, saved after every change (saves are queued, so the last
// change always wins), and never deleted without the user asking. Step 12 G1: the latest record lives in one ledger
// (src/ui/flow); every change runs on it, the save is queued at once, and only what is shown waits for the view.
// Step 12b R6: while Delete everything runs, nothing is saved (src/ui/save-queue.ts) and `deleting()` is true.
import { useCallback, useEffect, useState } from 'react';
import { createRecord } from '../core/record';
import type { FamilyRecord } from '../core/record';
import { deleteStoredRecord, loadStoredRecord, storeRecord } from '../storage/record-store';
import { createLedger } from './flow';
import type { Ledger } from './flow';
import { createSaveQueue } from './save-queue';
import type { SaveState } from './save-queue';

export type LoadState = 'loading' | 'ready' | 'broken' | 'unavailable';
export type { SaveState } from './save-queue';

export interface FamilyRecordStore {
  load: LoadState;
  /** The record that is shown. It follows `ledger.current()`, inside a view transition. */
  record: FamilyRecord;
  /** The stored text that failed importRecord (load === 'broken'), so the user can download it. */
  brokenJson: string | null;
  save: SaveState;
  /** The latest record: every change runs on it (G1). */
  ledger: Ledger;
  /** Queues saving `next` in this browser, now (nothing while a deletion runs). */
  persist: (next: FamilyRecord) => void;
  /** Shows a record (normally the ledger's latest). */
  show: (next: FamilyRecord) => void;
  /** Step 12b R6: true from the moment Delete everything starts until it has finished; read synchronously. */
  deleting: () => boolean;
  /** Replaces a damaged stored record with an empty one (after the user confirmed). */
  startOver: () => void;
  /**
   * Deletes the whole database and shows an empty record. `present` may run the final state change itself, for
   * example inside a view transition (Step 10, E); the promise settles after it has run.
   */
  deleteEverything: (present?: (update: () => void) => void | Promise<void>) => Promise<void>;
}

export function useFamilyRecord(): FamilyRecordStore {
  const [ledger] = useState<Ledger>(() => createLedger(createRecord()));
  const [load, setLoad] = useState<LoadState>('loading');
  const [record, setRecord] = useState<FamilyRecord>(() => ledger.current());
  const [brokenJson, setBrokenJson] = useState<string | null>(null);
  const [save, setSave] = useState<SaveState>('idle');
  const [queue] = useState(() =>
    createSaveQueue(storeRecord, setSave, (error) => console.error('Saving the family record failed:', error)),
  );

  useEffect(() => {
    let active = true;
    void loadStoredRecord().then((outcome) => {
      if (!active) return;
      if (outcome.kind === 'ok') {
        ledger.replace(outcome.record);
        setRecord(outcome.record);
      }
      if (outcome.kind === 'broken') setBrokenJson(outcome.json);
      setLoad(outcome.kind === 'broken' ? 'broken' : outcome.kind === 'unavailable' ? 'unavailable' : 'ready');
    });
    return () => {
      active = false;
    };
  }, [ledger]);

  const persist = useCallback((next: FamilyRecord) => {
    queue.persist(next);
  }, [queue]);

  const show = useCallback((next: FamilyRecord) => setRecord(next), []);

  const deleting = useCallback(() => queue.deleting(), [queue]);

  const startOver = useCallback(() => {
    const empty = createRecord();
    ledger.replace(empty);
    setBrokenJson(null);
    setLoad('ready');
    setRecord(empty);
    persist(empty);
  }, [ledger, persist]);

  const deleteEverything = useCallback(
    (present?: (update: () => void) => void | Promise<void>) =>
      queue.deleteAll(deleteStoredRecord, async () => {
        const empty = createRecord();
        ledger.replace(empty);
        const update = () => {
          setRecord(empty);
          setBrokenJson(null);
          setSave('idle');
          setLoad((current) => (current === 'unavailable' ? current : 'ready'));
        };
        if (present === undefined) update();
        else await present(update);
      }),
    [ledger, queue],
  );

  return { load, record, brokenJson, save, ledger, persist, show, deleting, startOver, deleteEverything };
}
