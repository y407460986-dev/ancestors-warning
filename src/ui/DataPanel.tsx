import { useRef, useState } from 'react';
import { exportRecord, importRecord } from '../core/record';
import type { FamilyRecord } from '../core/record';
import { familyRecordCopy as copy } from '../content/family-record';
import { AnswerButton } from './AnswerButton';
import { ConfirmDialog } from './ConfirmDialog';
import { downloadText, localDateStamp } from './download';
import { holdsSomeoneReal } from './example';
import { Disclosure } from './motion';
import { alertClass, dangerButton, noticeClass, secondaryButton } from './ui-classes';

interface DataPanelProps {
  record: FamilyRecord;
  /**
   * Step 12b R5: the latest record (`ledger.current()`). Whether a backup may replace it at once is decided on it,
   * after the file has been read, not on the record shown when the file was picked.
   */
  latest: () => FamilyRecord;
  /** Replaces the record with the backup (with Undo); the caller shows "imported" with it. */
  onImport: (record: FamilyRecord) => void;
  /** Deletes everything; the caller shows "deleted" with the emptied view. */
  onDeleteEverything: () => Promise<void>;
}

/**
 * U10, Step 12 H2: at the bottom of My family. With no people only "Open a saved backup", as a link under the start
 * form; with people, save a backup, open a backup, and "Delete everything" apart, at the far end. Files stay on this
 * device. A backup asks before it replaces someone real (B2, Step 12b R5: also someone added to the example);
 * otherwise it opens at once, with Undo.
 */
export function DataPanel({ record, latest, onImport, onDeleteEverything }: DataPanelProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, setPending] = useState<FamilyRecord | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  // GPT review round 2: a backup still being read when Delete everything starts must not open afterwards.
  const reads = useRef(0);
  const empty = Object.keys(record.family.people).length === 0;

  function exportNow(): boolean {
    downloadText(copy.data.fileName(localDateStamp()), exportRecord(record));
    setProblem(null);
    return true;
  }

  async function readFile(file: File | undefined) {
    if (file === undefined) return;
    const ticket = ++reads.current;
    let textContent: string;
    try {
      textContent = await file.text();
    } catch {
      if (ticket === reads.current) setProblem(copy.data.importInvalid);
      return;
    }
    if (ticket !== reads.current) return;
    const imported = importRecord(textContent);
    if (!imported.ok) {
      setProblem(copy.data.importInvalid);
      return;
    }
    setProblem(null);
    // B2, Step 12b R5: asks before replacing someone real, including people added to the example.
    if (holdsSomeoneReal(latest())) setPending(imported.value);
    else onImport(imported.value);
  }

  async function deleteNow() {
    reads.current++;
    setPending(null);
    setDeleting(true);
    try {
      await onDeleteEverything();
      setConfirmDelete(false);
      setProblem(null);
    } catch (error) {
      console.error('Deleting the family record failed:', error);
      setProblem(copy.data.deleteFailed);
    } finally {
      setDeleting(false);
    }
  }

  const picker = (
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
  );
  const problemLine = (
    <Disclosure open={problem !== null}>
      {problem !== null && (
        <p role="alert" className={`mt-3 ${alertClass}`}>
          {problem}
        </p>
      )}
    </Disclosure>
  );
  const importDialog = (
    <ConfirmDialog
      open={pending !== null}
      title={copy.data.importTitle}
      confirmLabel={copy.data.importConfirm}
      cancelLabel={copy.common.keep}
      danger
      onConfirm={() => {
        const next = pending;
        setPending(null);
        if (next !== null) onImport(next);
      }}
      onCancel={() => setPending(null)}
    >
      <p>{copy.data.importText(pending === null ? 0 : Object.keys(pending.family.people).length)}</p>
    </ConfirmDialog>
  );

  if (empty) {
    return (
      <div className="mx-auto mt-4 max-w-4xl text-left">
        <button type="button" className="text-link inline-flex min-h-11 items-center underline underline-offset-2" onClick={() => fileInput.current?.click()}>
          {copy.start.openBackup}
        </button>
        {picker}
        {problemLine}
        {importDialog}
      </div>
    );
  }

  return (
    <section aria-labelledby="data-heading" className="mx-auto mt-8 max-w-4xl rounded-lg border border-rule bg-card p-4 text-left">
      <h2 id="data-heading" className="font-display text-xl">
        {copy.data.heading}
      </h2>
      <p className={`mt-2 inline-block font-semibold ${noticeClass}`}>{copy.privacy}</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <AnswerButton className={secondaryButton} label={copy.data.export} done={copy.data.savedFile} onPress={exportNow} />
        <button type="button" className={secondaryButton} onClick={() => fileInput.current?.click()}>
          {copy.data.import}
        </button>
        {/* B2, H2: what loses everything stands apart, at the far end. */}
        <button type="button" className={`sm:ml-auto ${dangerButton}`} onClick={() => setConfirmDelete(true)}>
          {copy.data.delete}
        </button>
      </div>
      <p className="mt-2 text-sm text-ink-soft">{copy.data.exportNote}</p>
      {picker}
      {problemLine}
      {importDialog}
      <ConfirmDialog
        open={confirmDelete}
        title={copy.data.deleteTitle}
        confirmLabel={copy.data.deleteButton}
        cancelLabel={copy.common.keep}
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
