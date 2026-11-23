// The family record in this browser's IndexedDB (through Dexie). Nothing here touches the network.
// One database `ancestors-warning`, one table `records` (primary key `id`), one row `{ id: 'family', json }` where
// `json` is exportRecord(record). The certificate images are never stored.
import Dexie from 'dexie';
import type { Table } from 'dexie';
import type { GraphError } from '../core/graph';
import { exportRecord, importRecord } from '../core/record';
import type { FamilyRecord } from '../core/record';

export const DATABASE_NAME = 'ancestors-warning';
export const RECORD_ROW_ID = 'family';

export interface StoredRecordRow {
  id: string;
  json: string;
}

class RecordDatabase extends Dexie {
  records!: Table<StoredRecordRow, string>;

  constructor() {
    super(DATABASE_NAME);
    this.version(1).stores({ records: 'id' });
  }
}

export type LoadOutcome =
  | { kind: 'empty' }
  | { kind: 'ok'; record: FamilyRecord }
  | { kind: 'broken'; json: string; error: GraphError }
  | { kind: 'unavailable' };

let database: RecordDatabase | null = null;

function db(): RecordDatabase {
  database ??= new RecordDatabase();
  return database;
}

/** Reads the stored record. A stored text that fails importRecord is reported, never deleted. */
export async function loadStoredRecord(): Promise<LoadOutcome> {
  let row: StoredRecordRow | undefined;
  try {
    row = await db().records.get(RECORD_ROW_ID);
  } catch (error) {
    console.error('Opening the family record storage failed:', error);
    return { kind: 'unavailable' };
  }
  if (row === undefined) return { kind: 'empty' };
  const json = typeof row.json === 'string' ? row.json : String(row.json);
  const imported = importRecord(json);
  return imported.ok ? { kind: 'ok', record: imported.value } : { kind: 'broken', json, error: imported.error };
}

/** Saves the whole record as one row (replacing the previous one). */
export async function storeRecord(record: FamilyRecord): Promise<void> {
  await db().records.put({ id: RECORD_ROW_ID, json: exportRecord(record) });
}

/** Deletes the whole database. The next save creates a new, empty one. */
export async function deleteStoredRecord(): Promise<void> {
  const current = database;
  database = null;
  if (current !== null) current.close();
  await Dexie.delete(DATABASE_NAME);
}
