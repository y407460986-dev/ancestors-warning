import type { GraphError } from '../core/graph';
import type { FamilyRecord } from '../core/record';
import { AddToFamily } from './AddToFamily';
import { CertificateReader } from './CertificateReader';
import type { ReaderActivity } from './CertificateReader';
import type { RecordChange } from './changes';

export type { ReaderActivity } from './CertificateReader';

interface ReaderViewProps {
  /** Step 13 A6: a sample to read as soon as the reader opens (a new `n` for each request). */
  sample?: { id: string; n: number } | null;
  record: FamilyRecord;
  /** False while the stored record is loading or could not be read: nothing may be saved over it. */
  canSave: boolean;
  /** G1: the certificate is applied to the latest record; `done` runs inside the app's view transition. */
  onSave: (change: RecordChange, name: string, done: () => void) => GraphError | null;
  /** D4: records "me" without leaving the reader. */
  onStartMe: (name: string) => GraphError | null;
  /** N2: what the nav shows about this reader. */
  onActivity: (activity: ReaderActivity) => void;
  /** Step 13 review fix: whether the reader holds work that is not saved. */
  onUnsaved?: (unsaved: boolean) => void;
  /** Step 13 review fix: the reader is the view on screen. */
  shown?: boolean;
}

/**
 * "Read a certificate", loaded on demand (React.lazy in App.tsx) so the reader and the certificate review stay out of
 * the main bundle.
 */
export default function ReaderView({ sample = null, record, canSave, onSave, onStartMe, onActivity, onUnsaved, shown = true }: ReaderViewProps) {
  return (
    <CertificateReader
      sample={sample}
      shown={shown}
      onActivity={onActivity}
      onUnsaved={onUnsaved}
      renderActions={(read, flow) => (
        <AddToFamily read={read} record={record} canSave={canSave} flow={flow} onSave={onSave} onStartMe={onStartMe} />
      )}
    />
  );
}
