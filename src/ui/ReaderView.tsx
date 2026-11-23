import type { FamilyRecord } from '../core/record';
import { AddToFamily } from './AddToFamily';
import { CertificateReader } from './CertificateReader';

interface ReaderViewProps {
  record: FamilyRecord;
  onSaved: (record: FamilyRecord, name: string) => void;
  onGoToFamily: () => void;
}

/**
 * "Read a certificate", loaded on demand (React.lazy in App.tsx) so the reader and the certificate review stay out of
 * the main bundle. It renders exactly what App.tsx rendered before Step 07.
 */
export default function ReaderView({ record, onSaved, onGoToFamily }: ReaderViewProps) {
  return (
    <CertificateReader
      renderActions={(read) => <AddToFamily read={read} record={record} onSaved={onSaved} onGoToFamily={onGoToFamily} />}
    />
  );
}
