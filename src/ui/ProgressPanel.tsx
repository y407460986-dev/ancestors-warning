import { certificateReaderCopy as copy } from '../content/certificate-reader';
import type { OcrProgress } from '../ocr/engine';

interface ProgressPanelProps {
  progress: OcrProgress | null;
  /** Reading a box the user drew, rather than the whole page. */
  box: boolean;
}

export function ProgressPanel({ progress, box }: ProgressPanelProps) {
  const download = progress?.stage === 'download' ? progress : null;
  const text =
    download !== null
      ? copy.progress.download(download.loadedBytes, download.totalBytes)
      : progress?.stage === 'starting'
        ? copy.progress.starting
        : box
          ? copy.progress.rereading
          : copy.progress.reading;

  return (
    <div role="status" aria-live="polite" className="rounded-lg border border-rule bg-card p-4">
      <p className="font-display text-lg">{text}</p>
      {download !== null ? (
        <progress
          className="mt-3 h-3 w-full accent-ghost"
          aria-label={copy.progress.label}
          max={download.totalBytes}
          value={download.loadedBytes}
        />
      ) : (
        <progress className="mt-3 h-3 w-full accent-ghost" aria-label={copy.progress.label} />
      )}
      {!box && <p className="mt-2 text-sm text-ink-soft">{copy.progress.slowNote}</p>}
    </div>
  );
}
