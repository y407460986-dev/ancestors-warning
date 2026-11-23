import { useState } from 'react';
import { familyRecordCopy as copy } from '../content/family-record';
import { familyTreeCopy as treeCopy } from '../content/family-tree';
import { ConfirmDialog } from './ConfirmDialog';
import { alertClass, dangerButton } from './ui-classes';

interface FictionalBannerProps {
  /** Deletes the whole record, exactly like "Delete everything". Rejects when the browser could not delete it. */
  onClear: () => Promise<void>;
}

/** U5: shown on every view while the example family is loaded. Not printed (the record page has its own mark). */
export function FictionalBanner({ onClear }: FictionalBannerProps) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function clearNow() {
    setBusy(true);
    try {
      await onClear();
      setConfirm(false);
      setProblem(null);
    } catch (error) {
      console.error('Clearing the example family failed:', error);
      setConfirm(false);
      setProblem(copy.data.deleteFailed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto mt-4 max-w-4xl text-left print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 border-dashed border-warning bg-card px-4 py-3">
        <p>
          <span className="mr-2 font-display text-sm font-bold tracking-[0.2em] text-warning">{treeCopy.example.mark}</span>
          {treeCopy.fictionalBanner}
        </p>
        <button type="button" className={dangerButton} onClick={() => setConfirm(true)}>
          {treeCopy.example.clear}
        </button>
      </div>
      {problem !== null && (
        <p role="alert" className={`mt-2 ${alertClass}`}>
          {problem}
        </p>
      )}
      <ConfirmDialog
        open={confirm}
        title={copy.data.deleteTitle}
        confirmLabel={copy.data.deleteButton}
        cancelLabel={copy.common.cancel}
        danger
        busy={busy}
        onConfirm={() => void clearNow()}
        onCancel={() => setConfirm(false)}
      >
        <p>{copy.deleteConfirm}</p>
      </ConfirmDialog>
    </div>
  );
}
