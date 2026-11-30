import { certificateReaderCopy as copy } from '../content/certificate-reader';
import type { OcrProgress } from '../ocr/engine';
import { PaperFace, READING_AMOUNT } from './haunt';
import { CrossFade } from './motion';
import { secondaryButton } from './ui-classes';

interface ProgressPanelProps {
  progress: OcrProgress | null;
  /** Reading a box the user drew, rather than the whole page. */
  box: boolean;
  /** Step 12 N2: stops this read and returns to the picker. */
  onCancel?: () => void;
}

/**
 * Step 10, I: the model download moves a bar with `transform: scaleX` between updates; work of unknown length shows a
 * light sweeping across the bar (a still bar under reduced motion). The bar is a `progressbar` with the real values.
 * Step 12 M8: one bar for every stage (the fill and the sweep cross-fade in it), and the stage texts cross-fade in one
 * place. N2: the person is told they can go on, and can cancel.
 */
export function ProgressPanel({ progress, box, onCancel }: ProgressPanelProps) {
  const download = progress?.stage === 'download' ? progress : null;
  const stage = download !== null ? 'download' : progress?.stage === 'starting' ? 'starting' : 'reading';
  const text =
    download !== null
      ? copy.progress.download(download.loadedBytes, download.totalBytes)
      : stage === 'starting'
        ? copy.progress.starting
        : box
          ? copy.progress.rereading
          : copy.progress.reading;
  const fraction =
    download === null || !(download.totalBytes > 0) ? 0 : Math.min(1, Math.max(0, download.loadedBytes / download.totalBytes));
  // Step 11 S: while the whole page is read, a face begins to press through the paper.
  const amount = download !== null ? READING_AMOUNT.download * fraction : stage === 'starting' ? READING_AMOUNT.starting : READING_AMOUNT.reading;
  const progressValues =
    download !== null ? { 'aria-valuemin': 0, 'aria-valuemax': download.totalBytes, 'aria-valuenow': Math.min(download.loadedBytes, download.totalBytes) } : {};

  return (
    <div className="rounded-lg border border-rule bg-card p-4">
      {!box && (
        <div className="mb-3">
          <PaperFace amount={amount} />
        </div>
      )}
      <p role="status" aria-live="polite" className="text-lg tabular-nums">
        <CrossFade swapKey={stage}>{text}</CrossFade>
      </p>
      <div role="progressbar" aria-label={copy.progress.label} {...progressValues} className="motion-bar mt-3" data-stage={download !== null ? 'download' : 'work'}>
        <span aria-hidden="true" className="motion-bar-fill" style={{ transform: `scaleX(${fraction})` }} />
        <span aria-hidden="true" className="motion-bar-sweep" />
      </div>
      {!box && (
        <>
          <p className="mt-2 text-sm text-ink-soft">{copy.progress.slowNote}</p>
          <p className="mt-1 text-sm text-ink-soft">{copy.progress.goOn}</p>
        </>
      )}
      {onCancel !== undefined && (
        <button type="button" className={`mt-3 ${secondaryButton}`} onClick={onCancel}>
          {copy.progress.cancel}
        </button>
      )}
    </div>
  );
}
