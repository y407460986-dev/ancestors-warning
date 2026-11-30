import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';
import { dangerButton, primaryButton, secondaryButton } from './ui-classes';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  children?: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  /** The confirm action removes something: shown in the warning style. */
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * A modal confirmation on the native <dialog> element: focus moves into it, Esc cancels, the page stays inert.
 * It grows in and fades out (`.motion-dialog` in src/motion.css, class G); busy buttons fade to disabled.
 */
export function ConfirmDialog({ open, title, children, confirmLabel, cancelLabel, danger = false, busy = false, onConfirm, onCancel }: ConfirmDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog === null) return;
    if (open && !dialog.open) {
      dialog.showModal();
      cancelRef.current?.focus(); // for a question that removes something, "cancel" is the careful default
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onCancel();
      }}
      className="motion-dialog m-auto w-[min(34rem,calc(100vw-2rem))] rounded-lg border-2 border-rule bg-card p-5 text-ink shadow-xl"
    >
      <h2 id={titleId} className="font-display text-xl">
        {title}
      </h2>
      <div className="mt-3 space-y-2">{children}</div>
      <div className="mt-5 flex flex-wrap justify-end gap-3">
        <button ref={cancelRef} type="button" className={secondaryButton} disabled={busy} onClick={onCancel}>
          {cancelLabel}
        </button>
        <button type="button" className={danger ? dangerButton : primaryButton} disabled={busy} onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
