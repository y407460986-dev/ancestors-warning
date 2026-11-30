import { useState } from 'react';
import { familyRecordCopy as copy } from '../content/family-record';
import { familyTreeCopy as treeCopy } from '../content/family-tree';
import { ConfirmDialog } from './ConfirmDialog';
import { dangerButton } from './ui-classes';

interface FictionalBannerProps {
  /** Step 12 B2: clears the example at once, with Undo (an empty record is saved; nothing else is deleted). */
  onClear: () => void;
  /**
   * Step 12b R5: the names of the people added to the example, read from the latest record when the button is
   * pressed. With anyone there, clearing asks first, because it would remove them too.
   */
  added: () => readonly string[];
}

/**
 * U5: shown on every view while the example family is loaded. Not printed (the record page has its own mark).
 * Step 12 M3: it has its own view-transition name (`.fictional-banner` in src/motion.css), so it stays still while a
 * deeper page slides in or out.
 */
export function FictionalBanner({ onClear, added }: FictionalBannerProps) {
  const [asking, setAsking] = useState<readonly string[] | null>(null);

  function clear() {
    const names = added();
    if (names.length === 0) onClear();
    else setAsking(names);
  }

  return (
    <div className="fictional-banner mx-auto mt-4 max-w-4xl text-left print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 border-dashed border-warning bg-card px-4 py-3">
        <p>
          <span className="mr-2 text-sm font-bold tracking-[0.2em] text-warning">{treeCopy.example.mark}</span>
          {treeCopy.fictionalBanner}
        </p>
        <button type="button" className={dangerButton} onClick={clear}>
          {treeCopy.example.clear}
        </button>
      </div>
      <ConfirmDialog
        open={asking !== null}
        title={treeCopy.example.clearTitle}
        confirmLabel={treeCopy.example.clear}
        cancelLabel={copy.common.keep}
        danger
        onConfirm={() => {
          setAsking(null);
          onClear();
        }}
        onCancel={() => setAsking(null)}
      >
        <p>{treeCopy.example.clearText(asking ?? [])}</p>
      </ConfirmDialog>
    </div>
  );
}
