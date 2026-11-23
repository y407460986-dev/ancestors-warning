// The family record of this browser: loaded on start, saved after every change (saves are queued, so the last
// change always wins), and never deleted without the user asking.
import { useCallback, useEffect, useRef, useState } from 'react';
import { createRecord } from '../core/record';
import type { FamilyRecord } from '../core/record';
import { deleteStoredRecord, loadStoredRecord, storeRecord } from '../storage/record-store';

export type LoadState = 'loading' | 'ready' | 'broken' | 'unavailable';
export type SaveState = 'idle' | 'saving' | 'saved' | 'failed';

export interface FamilyRecordStore {
  load: LoadState;
  record: FamilyRecord;
  /** The stored text that failed importRecord (load === 'broken'), so the user can download it. */
  brokenJson: string | null;
  save: SaveState;
  /** Shows `next` at once and saves it in this browser. */
  commit: (next: FamilyRecord) => void;
  /** Replaces a damaged stored record with an empty one (after the user confirmed). */
  startOver: () => void;
  /** Deletes the whole database and shows an empty record. */
  deleteEverything: () => Promise<void>;
}

export function useFamilyRecord(): FamilyRecordStore {
  const [load, setLoad] = useState<LoadState>('loading');
  const [record, setRecord] = useState<FamilyRecord>(createRecord);
  const [brokenJson, setBrokenJson] = useState<string | null>(null);
  const [save, setSave] = useState<SaveState>('idle');
  const queue = useRef<Promise<void>>(Promise.resolve());
  const saveCount = useRef(0);

  useEffect(() => {
    let active = true;
    void loadStoredRecord().then((outcome) => {
      if (!active) return;
      if (outcome.kind === 'ok') setRecord(outcome.record);
      if (outcome.kind === 'broken') setBrokenJson(outcome.json);
      setLoad(outcome.kind === 'broken' ? 'broken' : outcome.kind === 'unavailable' ? 'unavailable' : 'ready');
    });
    return () => {
      active = false;
    };
  }, []);

  const commit = useCallback((next: FamilyRecord) => {
    setRecord(next);
    setSave('saving');
    const ticket = ++saveCount.current;
    queue.current = queue.current
      .then(() => storeRecord(next))
      .then(
        () => {
          if (ticket === saveCount.current) setSave('saved');
        },
        (error: unknown) => {
          console.error('Saving the family record failed:', error);
          if (ticket === saveCount.current) setSave('failed');
        },
      );
  }, []);

  const startOver = useCallback(() => {
    setBrokenJson(null);
    setLoad('ready');
    commit(createRecord());
  }, [commit]);

  const deleteEverything = useCallback(async () => {
    saveCount.current++;
    await queue.current.catch(() => {});
    const done = deleteStoredRecord();
    queue.current = done.catch(() => {});
    await done;
    setRecord(createRecord());
    setBrokenJson(null);
    setSave('idle');
    setLoad((current) => (current === 'unavailable' ? current : 'ready'));
  }, []);

  return { load, record, brokenJson, save, commit, startOver, deleteEverything };
}
