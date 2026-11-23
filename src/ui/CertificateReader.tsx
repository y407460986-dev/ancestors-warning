import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { FIELD_KEYS, applyBoxReading, applyTypedText, cropRect, locateFields } from '../core/certificate';
import type { Box, CertificateFields, FieldKey, OcrLine } from '../core/certificate';
import { certificateReaderCopy as copy } from '../content/certificate-reader';
import type { OcrEngine, OcrEngineErrorCode, OcrProgress } from '../ocr/engine';
import { CertificateImage } from './CertificateImage';
import { FieldCard } from './FieldCard';
import { ImagePicker } from './ImagePicker';
import { ProgressPanel } from './ProgressPanel';

type ErrorCode = OcrEngineErrorCode | 'image-failed';

interface LoadedImage {
  url: string;
  bitmap: ImageBitmap;
  width: number;
  height: number;
  name: string;
}

type Status =
  | { kind: 'idle' }
  | { kind: 'busy'; task: 'page' | 'box'; fieldKey?: FieldKey; progress: OcrProgress | null }
  | { kind: 'error'; code: ErrorCode; retry: () => void };

function errorCode(error: unknown): ErrorCode {
  if (typeof error === 'object' && error !== null && (error as { name?: unknown }).name === 'OcrEngineError') {
    return (error as { code: OcrEngineErrorCode }).code;
  }
  return 'read-failed';
}

/** Draws the chosen part of the original image onto a canvas, for re-reading a box. */
function cropToCanvas(bitmap: ImageBitmap, rect: Box): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = rect.w;
  canvas.height = rect.h;
  const context = canvas.getContext('2d');
  if (context === null) throw new Error('No 2D canvas available.');
  context.drawImage(bitmap, rect.x, rect.y, rect.w, rect.h, 0, 0, rect.w, rect.h);
  return canvas;
}

/** A finished read, as the user has confirmed it so far: the 12 field texts and the image's name. */
export interface CertificateReaderRead {
  fields: Record<FieldKey, string>;
  fileName: string;
}

interface CertificateReaderProps {
  /** Shown under the answers once a read has finished (Step 06: "Add to my family"). Reset for each new read. */
  renderActions?: (read: CertificateReaderRead) => ReactNode;
}

function fieldTexts(fields: CertificateFields): Record<FieldKey, string> {
  return Object.fromEntries(FIELD_KEYS.map((key) => [key, fields[key].text])) as Record<FieldKey, string>;
}

/** The main screen: pick a certificate, read it on this device, check and fix each answer. */
export function CertificateReader({ renderActions }: CertificateReaderProps = {}) {
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [image, setImage] = useState<LoadedImage | null>(null);
  const [lines, setLines] = useState<OcrLine[]>([]);
  const [fields, setFields] = useState<CertificateFields | null>(null);
  const [readCount, setReadCount] = useState(0);
  const [selected, setSelected] = useState<FieldKey | null>(null);
  const [drawingKey, setDrawingKey] = useState<FieldKey | null>(null);
  const [rereadFailedKey, setRereadFailedKey] = useState<FieldKey | null>(null);

  const engineRef = useRef<Promise<OcrEngine> | null>(null);
  const runRef = useRef(0);
  const imageRef = useRef<LoadedImage | null>(null);

  const setProgress = useCallback((progress: OcrProgress) => {
    setStatus((current) => (current.kind === 'busy' ? { ...current, progress } : current));
  }, []);

  // One engine for the whole visit, loaded only when it is first needed (the OCR code is a separate chunk).
  const getEngine = useCallback((): Promise<OcrEngine> => {
    if (engineRef.current === null) {
      const created = import('../ocr/engine').then((module) => module.createOcrEngine({ onProgress: setProgress }));
      engineRef.current = created;
      created.catch(() => {
        if (engineRef.current === created) engineRef.current = null; // "Try again" starts from scratch
      });
    }
    return engineRef.current;
  }, [setProgress]);

  useEffect(
    () => () => {
      void engineRef.current?.then((engine) => engine.dispose()).catch(() => {});
      const current = imageRef.current;
      if (current !== null) {
        URL.revokeObjectURL(current.url);
        current.bitmap.close();
      }
    },
    [],
  );

  const readPage = useCallback(
    async (blob: Blob, name: string): Promise<void> => {
      const run = ++runRef.current;
      setDrawingKey(null);
      setRereadFailedKey(null);
      setStatus({ kind: 'busy', task: 'page', progress: null });

      let bitmap: ImageBitmap;
      try {
        bitmap = await createImageBitmap(blob);
      } catch {
        setStatus({ kind: 'error', code: 'image-failed', retry: () => setStatus({ kind: 'idle' }) });
        return;
      }
      const loaded: LoadedImage = { url: URL.createObjectURL(blob), bitmap, width: bitmap.width, height: bitmap.height, name };
      const previous = imageRef.current;
      if (previous !== null) {
        URL.revokeObjectURL(previous.url);
        previous.bitmap.close();
      }
      imageRef.current = loaded;
      setImage(loaded);
      setFields(null);
      setLines([]);
      setSelected(null);

      try {
        const engine = await getEngine();
        const result = await engine.read(bitmap);
        if (run !== runRef.current) return;
        setLines(result.lines);
        setFields(locateFields(result.lines));
        setReadCount((count) => count + 1);
        setStatus({ kind: 'idle' });
      } catch (error) {
        if (run !== runRef.current) return;
        console.error('Reading the certificate failed:', error);
        setStatus({ kind: 'error', code: errorCode(error), retry: () => void readPage(blob, name) });
      }
    },
    [getEngine],
  );

  const rereadBox = useCallback(
    async (key: FieldKey, box: Box): Promise<void> => {
      const current = imageRef.current;
      if (current === null) return;
      const rect = cropRect(box, current);
      if (rect === null) return;
      const run = runRef.current;
      setRereadFailedKey(null);
      setStatus({ kind: 'busy', task: 'box', fieldKey: key, progress: null });
      try {
        const engine = await getEngine();
        const result = await engine.read(cropToCanvas(current.bitmap, rect));
        if (run !== runRef.current) return;
        setFields((existing) =>
          existing === null ? existing : { ...existing, [key]: applyBoxReading(existing[key], result.lines, box) },
        );
        if (!result.lines.some((line) => line.text.trim() !== '')) setRereadFailedKey(key);
        setStatus({ kind: 'idle' });
      } catch (error) {
        if (run !== runRef.current) return;
        console.error('Re-reading the box failed:', error);
        setStatus({ kind: 'error', code: errorCode(error), retry: () => void rereadBox(key, box) });
      }
    },
    [getEngine],
  );

  const onType = useCallback((key: FieldKey, text: string) => {
    setFields((existing) => (existing === null ? existing : { ...existing, [key]: applyTypedText(existing[key], text) }));
  }, []);

  const onToggleDraw = useCallback((key: FieldKey) => {
    setSelected(key);
    setRereadFailedKey(null);
    setDrawingKey((current) => (current === key ? null : key));
  }, []);

  const onBoxDrawn = useCallback(
    (box: Box) => {
      const key = drawingKey;
      setDrawingKey(null);
      if (key !== null) void rereadBox(key, box);
    },
    [drawingKey, rereadBox],
  );

  const onCancelDrawing = useCallback(() => setDrawingKey(null), []);

  const busy = status.kind === 'busy';
  const needsCheck = fields === null ? 0 : FIELD_KEYS.filter((key) => fields[key].needsReview).length;

  return (
    <section aria-labelledby="reader-heading" className="mx-auto mt-10 max-w-6xl text-left">
      <h2 id="reader-heading" className="font-display text-2xl sm:text-3xl">
        {copy.heading}
      </h2>
      <p className="mt-2 max-w-3xl text-ink-soft">{copy.intro}</p>
      <p className="mt-3 inline-block rounded-md border border-ghost bg-ghost-soft px-3 py-2 font-semibold">
        {copy.privacy}
      </p>

      <div className="mt-6">
        <ImagePicker disabled={busy} hasImage={image !== null} onPick={(blob, name) => void readPage(blob, name)} />
      </div>

      {status.kind === 'busy' && status.task === 'page' && (
        <div className="mt-6">
          <ProgressPanel progress={status.progress} box={false} />
        </div>
      )}
      {status.kind === 'error' && (
        <div role="alert" className="mt-6 rounded-lg border border-warning bg-warning-soft p-4 text-warning">
          <p>{copy.errors[status.code]}</p>
          <button
            type="button"
            className="mt-3 inline-flex min-h-11 items-center rounded-md border-2 border-warning bg-card px-4 py-2 font-display text-warning"
            onClick={status.retry}
          >
            {copy.errors.tryAgain}
          </button>
        </div>
      )}

      {image !== null && (
        <div className="mt-8 grid gap-6 md:grid-cols-2 md:items-start">
          <div className="md:sticky md:top-4">
            <CertificateImage
              url={image.url}
              width={image.width}
              height={image.height}
              name={image.name}
              fields={fields}
              lines={lines}
              selected={selected}
              drawingKey={drawingKey}
              onSelect={setSelected}
              onBoxDrawn={onBoxDrawn}
              onCancelDrawing={onCancelDrawing}
            />
          </div>
          {fields !== null && (
            <div>
              <h3 className="font-display text-xl">{copy.fields.heading}</h3>
              <p className="mt-1 text-ink-soft">{copy.fields.intro}</p>
              <p className={'mt-2 font-semibold ' + (needsCheck > 0 ? 'text-warning' : '')}>
                {copy.fields.needsCheckCount(needsCheck)}
              </p>
              <ul className="mt-4 space-y-4">
                {FIELD_KEYS.map((key) => (
                  <FieldCard
                    key={`${readCount}-${key}`}
                    field={fields[key]}
                    selected={selected === key}
                    drawing={drawingKey === key}
                    busy={status.kind === 'busy' && status.task === 'box' && status.fieldKey === key}
                    disabled={busy}
                    rereadFailed={rereadFailedKey === key}
                    onSelect={setSelected}
                    onType={onType}
                    onToggleDraw={onToggleDraw}
                  />
                ))}
              </ul>
              {renderActions !== undefined && (
                <div key={readCount} className="mt-6">
                  {renderActions({ fields: fieldTexts(fields), fileName: image.name })}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
