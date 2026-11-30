import { useEffect, useId, useImperativeHandle, useRef, useState } from 'react';
import type { DragEvent, Ref } from 'react';
import { certificateReaderCopy as copy } from '../content/certificate-reader';
import { Chevron, Disclosure } from './motion';
import { ACCEPTED_IMAGE_TYPES, isAcceptedImage, loadSampleImage, loadSamples } from './samples';
import type { SampleCertificate } from './samples';

/** Opens the system's file chooser (for "Read another certificate" further down the page). */
export interface ImagePickerHandle {
  choose: () => void;
}

interface ImagePickerProps {
  disabled: boolean;
  /** A read is shown: the picker is one button, with the samples behind "Try a sample" (H4). */
  hasImage: boolean;
  onPick: (image: Blob, name: string) => void;
  handle?: Ref<ImagePickerHandle>;
}

const buttonClass =
  'inline-flex min-h-11 items-center justify-center rounded-md border-2 border-ink bg-ink px-4 py-2 ' +
  'text-base text-page hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50';
const secondaryButtonClass =
  'inline-flex min-h-11 items-center gap-2 rounded-md border border-rule bg-card px-4 py-2 text-left text-ink ' +
  'hover:border-ink disabled:cursor-not-allowed disabled:opacity-50';

export function ImagePicker({ disabled, hasImage, onPick, handle }: ImagePickerProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [samples, setSamples] = useState<SampleCertificate[] | null>(null);
  const [samplesFailed, setSamplesFailed] = useState(false);
  const [samplesOpen, setSamplesOpen] = useState(false);

  useImperativeHandle(handle, () => ({ choose: () => inputRef.current?.click() }), []);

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
    setSamplesOpen(false);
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
      const image = await loadSampleImage(sample);
      setSamplesOpen(false);
      onPick(image, sample.title);
    } catch {
      setProblem(copy.picker.samplesUnavailable);
    }
  }

  const fileInput = (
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
  );
  const problemLine = (
    <Disclosure open={problem !== null}>
      {problem !== null && (
        <p role="alert" className="mt-3 rounded-md bg-warning-soft px-3 py-2 text-warning">
          {problem}
        </p>
      )}
    </Disclosure>
  );
  const sampleList = (
    <div>
      {samplesFailed && <p className="motion-appear mt-2 text-sm text-warning">{copy.picker.samplesUnavailable}</p>}
      {samples !== null && (
        <ul className="motion-fade mt-3 grid gap-3 sm:grid-cols-3">
          {samples.map((sample) => (
            <li key={sample.id} className="flex flex-col gap-1">
              {/* S7: the title only; the long text stays the accessible name. */}
              <button
                type="button"
                className={secondaryButtonClass}
                disabled={disabled}
                aria-label={copy.picker.sampleButton(sample.title)}
                onClick={() => void pickSample(sample)}
              >
                {sample.title}
              </button>
              <span className="text-sm text-ink-soft">
                <a href={sample.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-link inline-block min-h-11 py-2 underline underline-offset-2">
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
  );

  // H4: after a read, one button, with the samples behind "Try a sample".
  if (hasImage) {
    return (
      <div>
        <div className="flex flex-wrap gap-3">
          <button type="button" className={buttonClass} disabled={disabled} onClick={() => inputRef.current?.click()}>
            {copy.picker.chooseAnother}
          </button>
          <button
            type="button"
            className={secondaryButtonClass}
            disabled={disabled}
            aria-expanded={samplesOpen}
            aria-controls={`${inputId}-samples`}
            onClick={() => setSamplesOpen((open) => !open)}
          >
            {copy.picker.trySample}
            <Chevron />
          </button>
        </div>
        {fileInput}
        {problemLine}
        {/* M7: the samples fade as they go. */}
        <Disclosure open={samplesOpen && !disabled} id={`${inputId}-samples`} onEscape={() => setSamplesOpen(false)}>
          {sampleList}
        </Disclosure>
      </div>
    );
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
          'motion-colors rounded-lg border-2 border-dashed p-5 text-center sm:p-8 ' +
          (dragging ? 'border-ghost bg-ghost-soft' : 'border-rule bg-card')
        }
      >
        {fileInput}
        <button type="button" className={buttonClass} disabled={disabled} onClick={() => inputRef.current?.click()}>
          {copy.picker.chooseFile}
        </button>
        <p className="mt-3 text-sm text-ink-soft">
          {copy.picker.fileTypes} · {dragging ? copy.picker.dropActive : copy.picker.dropHint}
        </p>
        {problemLine}
      </div>

      {/* M7: the samples fade as they go, when a read starts. */}
      <Disclosure open={!disabled}>
        <div>
          <h3 className="font-display text-xl">{copy.picker.samplesHeading}</h3>
          <p className="mt-1 text-sm text-ink-soft">{copy.picker.samplesNote}</p>
          {sampleList}
        </div>
      </Disclosure>
    </div>
  );
}
