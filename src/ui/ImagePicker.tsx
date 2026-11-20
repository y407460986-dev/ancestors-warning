import { useEffect, useId, useRef, useState } from 'react';
import type { DragEvent } from 'react';
import { certificateReaderCopy as copy } from '../content/certificate-reader';
import { ACCEPTED_IMAGE_TYPES, isAcceptedImage, loadSampleImage, loadSamples } from './samples';
import type { SampleCertificate } from './samples';

interface ImagePickerProps {
  disabled: boolean;
  /** An image is already shown: use the shorter "read another" wording. */
  hasImage: boolean;
  onPick: (image: Blob, name: string) => void;
}

const buttonClass =
  'inline-flex min-h-11 items-center justify-center rounded-md border-2 border-ink bg-ink px-4 py-2 font-display ' +
  'text-base text-page hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50';
const secondaryButtonClass =
  'inline-flex min-h-11 items-center rounded-md border border-rule bg-card px-4 py-2 text-left text-ink ' +
  'hover:border-ink disabled:cursor-not-allowed disabled:opacity-50';

export function ImagePicker({ disabled, hasImage, onPick }: ImagePickerProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [samples, setSamples] = useState<SampleCertificate[] | null>(null);
  const [samplesFailed, setSamplesFailed] = useState(false);

  useEffect(() => {
    let active = true;
    loadSamples()
      .then((list) => active && setSamples(list))
      .catch(() => active && setSamplesFailed(true));
    return () => {
      active = false;
    };
  }, []);

  function pickFile(file: File | undefined) {
    if (file === undefined) return;
    if (!isAcceptedImage(file)) {
      setProblem(copy.picker.wrongType);
      return;
    }
    setProblem(null);
    onPick(file, file.name);
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    if (!disabled) pickFile(event.dataTransfer.files[0]);
  }

  async function pickSample(sample: SampleCertificate) {
    setProblem(null);
    try {
      onPick(await loadSampleImage(sample), sample.title);
    } catch {
      setProblem(copy.picker.samplesUnavailable);
    }
  }

  return (
    <div className="space-y-6">
      <div
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={
          'rounded-lg border-2 border-dashed p-5 text-center sm:p-8 ' +
          (dragging ? 'border-ghost bg-ghost-soft' : 'border-rule bg-card')
        }
      >
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={ACCEPTED_IMAGE_TYPES.join(',')}
          className="hidden"
          tabIndex={-1}
          aria-hidden="true"
          disabled={disabled}
          onChange={(event) => {
            pickFile(event.target.files?.[0]);
            event.target.value = ''; // picking the same file again still reads it
          }}
        />
        <button type="button" className={buttonClass} disabled={disabled} onClick={() => inputRef.current?.click()}>
          {hasImage ? copy.picker.chooseAnother : copy.picker.chooseFile}
        </button>
        <p className="mt-3 text-sm text-ink-soft">
          {copy.picker.fileTypes} · {dragging ? copy.picker.dropActive : copy.picker.dropHint}
        </p>
        {problem !== null && (
          <p role="alert" className="mt-3 rounded-md bg-warning-soft px-3 py-2 text-warning">
            {problem}
          </p>
        )}
      </div>

      {!hasImage && (
        <div>
          <h3 className="font-display text-xl">{copy.picker.samplesHeading}</h3>
          <p className="mt-1 text-sm text-ink-soft">{copy.picker.samplesNote}</p>
          {samplesFailed && <p className="mt-2 text-sm text-warning">{copy.picker.samplesUnavailable}</p>}
          {samples !== null && (
            <ul className="mt-3 grid gap-3 sm:grid-cols-3">
              {samples.map((sample) => (
                <li key={sample.id} className="flex flex-col gap-1">
                  <button
                    type="button"
                    className={secondaryButtonClass}
                    disabled={disabled}
                    onClick={() => void pickSample(sample)}
                  >
                    {copy.picker.sampleButton(sample.title)}
                  </button>
                  <span className="text-sm text-ink-soft">
                    <a
                      href={sample.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block min-h-11 py-2 underline underline-offset-2"
                    >
                      {copy.picker.sampleSource}
                    </a>
                    {' · '}
                    {copy.picker.sampleLicence(sample.license)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
