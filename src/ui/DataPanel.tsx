import { useRef, useState } from 'react';
import { exportRecord, importRecord } from '../core/record';
import type { FamilyRecord } from '../core/record';
import { familyRecordCopy as copy } from '../content/family-record';
import { ConfirmDialog } from './ConfirmDialog';
import { downloadText, localDateStamp } from './download';
import { alertClass, dangerButton, noticeClass, secondaryButton } from './ui-classes';

interface DataPanelProps {
  record: FamilyRecord;
  onImport: (record: FamilyRecord) => void;
  onDeleteEverything: () => Promise<void>;
  onMessage: (message: string) => void;
}

/** U10: export, import and delete everything, with the privacy sentence. Files stay on this device. */
export function DataPanel({ record, onImport, onDeleteEverything, onMessage }: DataPanelProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, setPending] = useState<FamilyRecord | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  function exportNow() {
    const fileName = copy.data.fileName(localDateStamp());
    downloadText(fileName, exportRecord(record));
    setProblem(null);
    onMessage(copy.data.exported(fileName));
  }

  async function readFile(file: File | undefined) {
    if (file === undefined) return;
    let textContent: string;
    try {
      textContent = await file.text();
    } catch {
      setProblem(copy.data.importInvalid);
      return;
    }
    const imported = importRecord(textContent);
    if (!imported.ok) {
      setProblem(copy.data.importInvalid);
      return;
    }
    setProblem(null);
    setPending(imported.value);
  }

  async function deleteNow() {
    setDeleting(true);
    try {
      await onDeleteEverything();
      setConfirmDelete(false);
      setProblem(null);
      onMessage(copy.data.deleted);
    } catch (error) {
      console.error('Deleting the family record failed:', error);
      setProblem(copy.data.deleteFailed);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section aria-labelledby="data-heading" className="rounded-lg border border-rule bg-card p-4">
      <h2 id="data-heading" className="font-display text-xl">
        {copy.data.heading}
      </h2>
      <p className={`mt-2 inline-block font-semibold ${noticeClass}`}>{copy.privacy}</p>
      <div className="mt-3 flex flex-wrap gap-3">
        <button type="button" className={secondaryButton} onClick={exportNow}>
          {copy.data.export}
        </button>
        <button type="button" className={secondaryButton} onClick={() => fileInput.current?.click()}>
          {copy.data.import}
        </button>
        <button type="button" className={dangerButton} onClick={() => setConfirmDelete(true)}>
          {copy.data.delete}
        </button>
      </div>
      <p className="mt-2 text-sm text-ink-soft">{copy.data.exportNote}</p>
      <input
        ref={fileInput}
        type="file"
        accept="application/json,.json"
        className="hidden"
        tabIndex={-1}
        aria-hidden="true"
        data-testid="import-file"
        onChange={(event) => {
          void readFile(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      {problem !== null && (
        <p role="alert" className={`mt-3 ${alertClass}`}>
          {problem}
        </p>
      )}

      <ConfirmDialog
        open={pending !== null}
        title={copy.data.importTitle}
        confirmLabel={copy.data.importConfirm}
        cancelLabel={copy.common.cancel}
        onConfirm={() => {
          if (pending !== null) onImport(pending);
          setPending(null);
          onMessage(copy.data.imported);
        }}
        onCancel={() => setPending(null)}
      >
        <p>{copy.data.importText(pending === null ? 0 : Object.keys(pending.family.people).length)}</p>
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmDelete}
        title={copy.data.deleteTitle}
        confirmLabel={copy.data.deleteButton}
        cancelLabel={copy.common.cancel}
        danger
        busy={deleting}
        onConfirm={() => void deleteNow()}
        onCancel={() => setConfirmDelete(false)}
      >
        <p>{copy.deleteConfirm}</p>
      </ConfirmDialog>
    </section>
  );
}
