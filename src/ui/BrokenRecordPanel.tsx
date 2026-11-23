import { useState } from 'react';
import { familyRecordCopy as copy } from '../content/family-record';
import { ConfirmDialog } from './ConfirmDialog';
import { downloadText, localDateStamp } from './download';
import { alertClass, dangerButton, secondaryButton } from './ui-classes';

interface BrokenRecordPanelProps {
  json: string;
  onStartOver: () => void;
}

/** U9: the stored record failed importRecord. Nothing is deleted unless the user chooses "Start over". */
export function BrokenRecordPanel({ json, onStartOver }: BrokenRecordPanelProps) {
  const [confirming, setConfirming] = useState(false);
  return (
    <section aria-labelledby="broken-heading" className={`mx-auto mt-8 max-w-3xl text-left ${alertClass}`}>
      <h2 id="broken-heading" className="font-display text-2xl">
        {copy.broken.heading}
      </h2>
      <p className="mt-2 text-ink">{copy.broken.text}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          className={secondaryButton}
          onClick={() => downloadText(`damaged-${copy.data.fileName(localDateStamp())}`, json)}
        >
          {copy.broken.download}
        </button>
        <button type="button" className={dangerButton} onClick={() => setConfirming(true)}>
          {copy.broken.startOver}
        </button>
      </div>
      <ConfirmDialog
        open={confirming}
        title={copy.broken.startOverTitle}
        confirmLabel={copy.broken.startOverConfirm}
        cancelLabel={copy.common.cancel}
        danger
        onConfirm={() => {
          setConfirming(false);
          onStartOver();
        }}
        onCancel={() => setConfirming(false)}
      >
        <p>{copy.broken.startOverText}</p>
      </ConfirmDialog>
    </section>
  );
}
