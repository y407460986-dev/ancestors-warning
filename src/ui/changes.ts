// How a form hands a change to the app (Step 12 G1): never a finished record built from the snapshot the form was
// opened with, always an operation that the ledger runs on the latest record.
import type { Family, GraphError, Result } from '../core/graph';
import type { FamilyRecord } from '../core/record';
import type { ElderAction } from './flow';

/** An operation on the latest family. */
export type FamilyChange = (family: Family) => Result<Family>;

/** An operation on the latest record (a certificate adds a source too). */
export type RecordChange = (record: FamilyRecord) => Result<FamilyRecord>;

/** Runs a change on the latest record; the error to show in the form, or null once it is saved. */
export type ApplyChange = (change: FamilyChange, message: string | null) => GraphError | null;

/** The same for a record change; `name` is the person a saved certificate is about. */
export type ApplyRecordChange = (change: RecordChange, name: string) => GraphError | null;

/** A form on My family that another view asks to open (the tree's "Edit", an elder question's answer). */
export interface PanelRequest {
  action: ElderAction;
  /** Counts the requests, so asking for the same form twice opens it twice. */
  nonce: number;
}

/** The error a change gets while the stored record is loading or damaged (it would overwrite it). */
export const NOT_READY: GraphError = { code: 'invalid-schema', message: 'The family record is not ready to change.' };
