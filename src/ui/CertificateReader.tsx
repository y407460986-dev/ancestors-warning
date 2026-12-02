import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { FIELD_KEYS, applyBoxReading, applyTypedText, cropRect, locateFields } from '../core/certificate';
import type { Box, CertificateFields, FieldKey, OcrLine } from '../core/certificate';
import { certificateReaderCopy as copy } from '../content/certificate-reader';
import { familyRecordCopy as familyCopy } from '../content/family-record';
import type { OcrEngine, OcrEngineErrorCode, OcrProgress } from '../ocr/engine';
import { CertificateImage } from './CertificateImage';
import { FieldCard } from './FieldCard';
import { nextToCheck, stillToCheck } from './flow';
import { ImagePicker } from './ImagePicker';
import type { ImagePickerHandle } from './ImagePicker';
import { hauntingCopy } from '../content/haunting';
import { PaperFace, faceAmount } from './haunt';
import { ChangingText, CheckMark, Disclosure, MOTION, flyText, scrollBehavior } from './motion';
import { liftOrder } from './reading-room';
import { ProgressPanel } from './ProgressPanel';
import { loadSampleImage, loadSamples } from './samples';
import { bringBack, isTheLast, leaveBehind, makeRoom } from './reader-slots';
import type { SlotRules } from './reader-slots';
import { secondaryButton } from './ui-classes';
import { useUnsaved } from './unsaved';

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
  | { kind: 'busy'; task: 'page' | 'box'; fieldKey?: FieldKey; box?: Box; progress: OcrProgress | null }
  | { kind: 'error'; code: ErrorCode; retry: () => void };

/** What the nav shows about the reader (N2): a read is going on, or one finished while another view was open. */
export type ReaderActivity = 'idle' | 'reading' | 'ready';

/** A finished read kept behind "Back to the last certificate" (N4). */
interface Snapshot {
  image: LoadedImage | null;
  lines: OcrLine[];
  fields: CertificateFields | null;
  confirmed: ReadonlySet<FieldKey>;
  added: boolean;
}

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

const released = new WeakSet<LoadedImage>();

/** Releases an image once (its object URL and bitmap); a second call does nothing. */
function release(image: LoadedImage | null): void {
  if (image === null || released.has(image)) return;
  released.add(image);
  URL.revokeObjectURL(image.url);
  image.bitmap.close();
}

/** Step 12b R7: how the reader keeps its last finished read (src/ui/reader-slots.ts). */
const SLOTS: SlotRules<Snapshot, LoadedImage> = {
  finished: (read) => read.image !== null && read.fields !== null,
  imageOf: (read) => read.image,
  letGo: (read) => release(read.image),
};

/** A finished read, as the user has confirmed it so far: the 12 field texts and the image's name. */
export interface CertificateReaderRead {
  fields: Record<FieldKey, string>;
  fileName: string;
}

/** What the review under the details needs from the reader (N4, G2). */
export interface ReadFlow {
  /** The review is open: the details above are folded into one line. */
  reviewing: boolean;
  setReviewing: (open: boolean) => void;
  /** This read was added to the family: it cannot be added again. */
  added: boolean;
  markAdded: () => void;
  /** Opens the file chooser for the next certificate. */
  readAnother: () => void;
}

interface CertificateReaderProps {
  /** Step 13 A6: a sample to read as soon as it is asked for (a new `n` for each request). */
  sample?: { id: string; n: number } | null;
  /** Shown under the details once a read has finished (Step 06: "Add to my family"). Reset for each new read. */
  renderActions?: (read: CertificateReaderRead, flow: ReadFlow) => ReactNode;
  /** N2: what the nav shows about this reader. */
  onActivity?: (activity: ReaderActivity) => void;
  /** Step 13 review fix: whether this reader holds work that is not saved (the desk's button waits for none). */
  onUnsaved?: (unsaved: boolean) => void;
  /** Step 13 review fix: the reader is the view on screen (N2 keeps it, hidden, while another view is open). */
  shown?: boolean;
}

function fieldTexts(fields: CertificateFields): Record<FieldKey, string> {
  return Object.fromEntries(FIELD_KEYS.map((key) => [key, fields[key].text])) as Record<FieldKey, string>;
}

/** N2: the reading tools start loading when the reader opens, unless the connection asks to save data. */
function savesData(): boolean {
  return (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true;
}

const textButton = 'inline-flex min-h-11 items-center underline underline-offset-2';

/** Step 13 W: one new read rising off the paper. */
interface Rise {
  run: number;
  /** When each detail leaves the paper, in ms from the start of the scan (`liftOrder`). */
  at: Partial<Record<FieldKey, number>>;
  /** The scan's top and bottom, as fractions of the image's height. */
  from: number;
  to: number;
  /** The details whose words are still on their way (their text waits). */
  awaiting: ReadonlySet<FieldKey>;
  /** Milliseconds from the certificate arriving in view to the start of the scan. */
  lead: number;
  /**
   * The certificate is in view (the scroll to it has ended): the rise's CSS runs from here (until then it is paused,
   * `data-rise="waiting"`), and so do the flights.
   */
  arrived: boolean;
  /**
   * Everything has landed and been written in. The rise's animations are then dropped, so they do not run again
   * when the reader comes back into view (a hidden view restarts its CSS animations).
   */
  settled: boolean;
}

/**
 * W1: the certificate is scrolled into view before anything rises. The scroll waits for the progress panel above it
 * to close (`--motion-exit`, the Disclosure's close), so the place it scrolls to does not move under it. Everything
 * of the rise is timed from the moment the certificate has arrived (the scroll has ended), a beat later; not from a
 * fixed time, which a busy page overran (review: the scroll came after the details were judged out of view).
 */
const SCROLL_AFTER = MOTION.exit;
const RISE_LEAD = MOTION.quick;
/** If no scroll end is seen (nothing to scroll, or an old browser), the certificate counts as arrived by then. */
const ARRIVE_BY = SCROLL_AFTER + 1200;

const CAUSES: ReadonlySet<FieldKey> = new Set<FieldKey>(['causeOfDeath', 'contributoryCause']);
/** W4: at most this many words fly. */
const MAX_FLIGHTS = 12;

/** The rise of a new read, or null under reduced motion or when no detail has a box (W1, W6). */
function riseFor(fields: CertificateFields, image: { width: number; height: number }, run: number): Rise | null {
  if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  const boxes: Partial<Record<FieldKey, Box>> = {};
  for (const key of FIELD_KEYS) {
    const field = fields[key];
    if (field.box !== undefined && field.text.trim() !== '') boxes[key] = field.box;
  }
  const order = liftOrder(boxes, MOTION.sweep).slice(0, MAX_FLIGHTS);
  if (order.length === 0 || image.height <= 0) return null;
  const chosen = order.map(({ key }) => boxes[key] as Box);
  const from = Math.min(...chosen.map((b) => b.y)) / image.height;
  const to = Math.max(...chosen.map((b) => b.y + b.h)) / image.height;
  return {
    run,
    at: Object.fromEntries(order.map(({ key, at }) => [key, at + RISE_LEAD])),
    from,
    to,
    awaiting: new Set(order.map(({ key }) => key)),
    lead: RISE_LEAD,
    arrived: false,
    settled: false,
  };
}

/** The main screen: pick a certificate, read it on this device, check and fix each detail. */
export function CertificateReader({ sample = null, renderActions, onActivity, onUnsaved, shown = true }: CertificateReaderProps = {}) {
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [image, setImage] = useState<LoadedImage | null>(null);
  const [lines, setLines] = useState<OcrLine[]>([]);
  const [fields, setFields] = useState<CertificateFields | null>(null);
  const [readCount, setReadCount] = useState(0);
  const [selected, setSelected] = useState<FieldKey | null>(null);
  const [drawingKey, setDrawingKey] = useState<FieldKey | null>(null);
  const [rereadFailedKey, setRereadFailedKey] = useState<FieldKey | null>(null);
  const [confirmed, setConfirmed] = useState<ReadonlySet<FieldKey>>(() => new Set());
  const [reviewing, setReviewing] = useState(false);
  const [added, setAdded] = useState(false);
  const [hasPrevious, setHasPrevious] = useState(false);

  const engineRef = useRef<Promise<OcrEngine> | null>(null);
  const runRef = useRef(0);
  const imageRef = useRef<LoadedImage | null>(null);
  const previousRef = useRef<Snapshot | null>(null);
  const snapshotRef = useRef<Snapshot>({ image: null, lines: [], fields: null, confirmed: new Set(), added: false });
  const fieldCards = useRef(new Map<FieldKey, HTMLLIElement>());
  // Step 13 W: a new read rising off the paper. Kept (settled) until the next read, so the boxes never come in twice.
  const [rise, setRise] = useState<Rise | null>(null);
  const riseRun = useRef(0);
  const figureRef = useRef<HTMLDivElement>(null);
  const picker = useRef<ImagePickerHandle>(null);
  const activityRef = useRef(onActivity);
  activityRef.current = onActivity;
  snapshotRef.current = { image, lines, fields, confirmed, added };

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

  // N2: the reading tools start loading when the reader opens, unless the connection asks to save data.
  useEffect(() => {
    if (!savesData()) getEngine().catch(() => {});
  }, [getEngine]);

  useEffect(
    () => () => {
      const engine = engineRef.current;
      engineRef.current = null;
      void engine?.then((ready) => ready.dispose()).catch(() => {});
      release(imageRef.current);
      release(previousRef.current?.image ?? null);
    },
    [],
  );

  const busyPage = status.kind === 'busy' && status.task === 'page';
  const left = useMemo(
    () => (fields === null ? [] : stillToCheck(FIELD_KEYS, (key) => fields[key].needsReview, confirmed)),
    [fields, confirmed],
  );

  // N2: the nav hears when a read goes on and when it is done. N3: a read that was not added is unsaved work.
  const finished = fields !== null && !added && !busyPage;
  useEffect(() => {
    activityRef.current?.(busyPage ? 'reading' : finished ? 'ready' : 'idle');
  }, [busyPage, finished]);
  // GPT review round 2: a corrected read kept behind "Back to the last certificate" and not added is unsaved work too.
  const unsaved = busyPage || finished || (hasPrevious && previousRef.current?.added === false);
  useUnsaved(unsaved);
  const unsavedRef = useRef(unsaved);
  unsavedRef.current = unsaved;
  const unsavedReport = useRef(onUnsaved);
  unsavedReport.current = onUnsaved;
  useEffect(() => {
    unsavedReport.current?.(unsaved);
  }, [unsaved]);
  useEffect(() => () => unsavedReport.current?.(false), []);

  /** Puts a finished read back (Back to the last certificate, or Cancel with a read behind). */
  const restore = useCallback((snapshot: Snapshot) => {
    setRise(null);
    imageRef.current = snapshot.image;
    setImage(snapshot.image);
    setLines(snapshot.lines);
    setFields(snapshot.fields);
    setConfirmed(snapshot.confirmed);
    setAdded(snapshot.added);
    setSelected(null);
    setReviewing(false);
    setReadCount((count) => count + 1);
  }, []);

  const readPage = useCallback(
    async (blob: Blob, name: string): Promise<void> => {
      const run = ++runRef.current;
      setDrawingKey(null);
      setRereadFailedKey(null);
      setStatus({ kind: 'busy', task: 'page', progress: null });
      // N4, Step 12b R7: the last finished read moves behind "Back to the last certificate" before the new image is
      // prepared, so Cancel at any moment brings it back with its corrections. It stays on screen until then.
      const last = makeRoom(snapshotRef.current, previousRef.current, SLOTS);
      previousRef.current = last;
      setHasPrevious(last !== null);

      let bitmap: ImageBitmap;
      try {
        bitmap = await createImageBitmap(blob);
      } catch {
        if (run !== runRef.current) return;
        // The read on screen is still the live one: it is not offered again behind the button.
        if (isTheLast(snapshotRef.current, previousRef.current, SLOTS)) {
          previousRef.current = null;
          setHasPrevious(false);
        }
        setStatus({ kind: 'error', code: 'image-failed', retry: () => setStatus({ kind: 'idle' }) });
        return;
      }
      if (run !== runRef.current) {
        bitmap.close();
        return;
      }
      const loaded: LoadedImage = { url: URL.createObjectURL(blob), bitmap, width: bitmap.width, height: bitmap.height, name };
      // The read on screen goes, unless it is the one kept behind the button.
      leaveBehind(snapshotRef.current, previousRef.current, SLOTS);
      imageRef.current = loaded;
      setImage(loaded);
      setRise(null);
      setFields(null);
      setLines([]);
      setSelected(null);
      setConfirmed(new Set());
      setReviewing(false);
      setAdded(false);

      try {
        const engine = await getEngine();
        if (run !== runRef.current) return;
        const result = await engine.read(bitmap);
        if (run !== runRef.current) return;
        setLines(result.lines);
        const located = locateFields(result.lines);
        setFields(located);
        // W: the rise (its scroll and flights follow in the effect below).
        setRise(riseFor(located, loaded, ++riseRun.current));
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

  // Step 13 W3: when the scan reaches a detail, its words fly from the box to its place; a detail whose box or place
  // is not at least half in view simply shows (J). Timers and flights stop with the read.
  const landed = useCallback((key: FieldKey) => {
    setRise((current) =>
      current === null || !current.awaiting.has(key) ? current : { ...current, awaiting: new Set([...current.awaiting].filter((k) => k !== key)) },
    );
  }, []);

  /** Where one detail's word would fly, or null when it cannot be followed by the eye (W4). */
  const flightOf = useCallback((key: FieldKey) => {
    const picture = imageRef.current;
    const field = snapshotRef.current.fields?.[key];
    const img = figureRef.current?.querySelector('img');
    const target = fieldCards.current.get(key)?.querySelector<HTMLElement>('input, textarea');
    if (picture === null || field === undefined || field.box === undefined || img == null || target == null) return null;
    const ir = img.getBoundingClientRect();
    const tr = target.getBoundingClientRect();
    // The reader is hidden (another view is open, N2): nothing to follow; the text simply shows.
    if (ir.width === 0 || ir.height === 0 || tr.width === 0 || tr.height === 0) return null;
    const sx = ir.width / picture.width;
    const sy = ir.height / picture.height;
    const box = { left: ir.left + field.box.x * sx, top: ir.top + field.box.y * sy, height: field.box.h * sy };
    const halfInView = (top: number, height: number) => Math.min(top + height, window.innerHeight) - Math.max(top, 0) >= height / 2;
    if (!halfInView(box.top, box.height) || !halfInView(tr.top, tr.height)) return null;
    const style = getComputedStyle(target);
    const size = Number.parseFloat(style.fontSize) || 16;
    const fromSize = Math.min(40, Math.max(11, box.height * 0.6));
    const inset = Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.borderLeftWidth);
    const lineHeight = Number.parseFloat(style.lineHeight) || size * 1.5;
    const toTop =
      target.tagName === 'TEXTAREA'
        ? tr.top + Number.parseFloat(style.paddingTop) + Number.parseFloat(style.borderTopWidth) + (lineHeight - size * 1.2) / 2
        : tr.top + (tr.height - size * 1.2) / 2;
    return {
      text: field.text,
      font: style.fontFamily,
      from: { left: box.left + window.scrollX + 2, top: box.top + window.scrollY + Math.max(0, (box.height - fromSize * 1.2) / 2), fontSize: fromSize },
      to: { left: tr.left + window.scrollX + inset, top: toTop + window.scrollY, fontSize: size },
    };
  }, []);

  /** One detail's flight, or null when it cannot be followed by the eye (W4). */
  const launchWord = useCallback(
    (key: FieldKey, layer: HTMLElement): (() => void) | null => {
      const flight = flightOf(key);
      return flight === null ? null : flyText(layer, flight.text, flight.font, flight.from, flight.to, () => landed(key));
    },
    [flightOf, landed],
  );

  const riseKey = rise?.run ?? 0;
  useEffect(() => {
    const current = rise;
    // Review fix: a read that finished while the reader was hidden rises when it is shown (its CSS starts then, too).
    if (current === null || current.awaiting.size === 0 || !shown) return;
    const layer = document.createElement('div');
    layer.className = 'flight-layer';
    layer.setAttribute('aria-hidden', 'true');
    document.body.appendChild(layer);
    const timers: number[] = [];
    const frames: number[] = [];
    const stops: Array<() => void> = [];
    const waiting = new Set(current.awaiting);
    const show = (key: FieldKey) => {
      waiting.delete(key);
      landed(key);
    };
    const launch = (key: FieldKey) => {
      if (!waiting.has(key)) return;
      waiting.delete(key);
      const stop = launchWord(key, layer);
      if (stop === null) landed(key);
      else stops.push(stop);
    };
    // The certificate is in view: the rise starts. A detail that cannot be followed shows its text at once (review
    // fix); the others leave the paper as the scan reaches them, and are checked again as they leave (launchWord).
    let arrived = false;
    const arrive = () => {
      if (arrived) return;
      arrived = true;
      window.removeEventListener('scrollend', arrive);
      setRise((now) => (now === null || now.run !== current.run || now.arrived ? now : { ...now, arrived: true }));
      for (const key of current.awaiting) if (flightOf(key) === null) show(key);
      for (const key of current.awaiting) timers.push(window.setTimeout(() => launch(key), current.at[key] ?? 0));
      // Whatever happens to a flight, every detail's text shows once all of them should have landed.
      const last = Math.max(0, ...[...current.awaiting].map((key) => current.at[key] ?? 0));
      timers.push(
        window.setTimeout(() => {
          setRise((now) => (now === null || now.run !== current.run || now.settled ? now : { ...now, awaiting: new Set(), settled: true }));
        }, last + MOTION.flight + MOTION.develop),
      );
    };
    // W1: the certificate comes into view first, once the progress panel above it has closed (review: scrolling while
    // it closed shifted the layout by up to 0.12), in a frame of its own.
    timers.push(
      window.setTimeout(() => {
        frames.push(
          requestAnimationFrame(() => {
            const figure = figureRef.current;
            if (figure === null) return arrive();
            // Where the scroll would end (the page may end first). Already there: no scroll, so no scroll end to wait for.
            const end = document.documentElement.scrollHeight - window.innerHeight;
            const target = Math.min(Math.max(0, window.scrollY + figure.getBoundingClientRect().top), Math.max(0, end));
            if (Math.abs(target - window.scrollY) < 2) return arrive();
            window.addEventListener('scrollend', arrive);
            figure.scrollIntoView({ block: 'start', behavior: scrollBehavior() });
          }),
        );
      }, SCROLL_AFTER),
    );
    timers.push(window.setTimeout(arrive, ARRIVE_BY));
    // A read that stops rising (a new read, Back to the last certificate, review fix: the reader hidden, reduced motion
    // turned on) never leaves a detail hidden, and nothing of it moves on: it is settled.
    const halt = () => {
      arrived = true;
      window.removeEventListener('scrollend', arrive);
      for (const timer of timers) window.clearTimeout(timer);
      for (const frame of frames) cancelAnimationFrame(frame);
      for (const stop of stops) stop();
      layer.remove();
      setRise((now) => (now === null || now.run !== current.run || now.settled ? now : { ...now, awaiting: new Set(), settled: true }));
    };
    const reduce = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
    const onReduce = () => {
      if (reduce?.matches === true) halt();
    };
    reduce?.addEventListener('change', onReduce);
    return () => {
      reduce?.removeEventListener('change', onReduce);
      halt();
    };
    // One set of flights per read: the effect follows the read (riseKey) and whether it is shown, not each landing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [riseKey, shown]);

  // Step 13 A6: "Read this certificate" on the desk: the same sample, read at once, as the sample button does.
  const sampleRead = useRef<number | null>(null);
  useEffect(() => {
    if (sample === null || sampleRead.current === sample.n) return;
    sampleRead.current = sample.n;
    // Review fix: never over work that is not saved (a read going on, a read not added, a corrected read kept behind
    // "Back to the last certificate"). The person sees their own read; the sample stays one click away in the picker.
    // The same once the sample has loaded: a read the person started meanwhile wins.
    const free = () => !unsavedRef.current;
    const id = sample.id;
    const attempt = () => {
      if (!free()) return;
      const run = runRef.current;
      loadSamples()
        .then(async (list) => {
          const found = list.find((entry) => entry.id === id);
          if (found === undefined) return;
          const blob = await loadSampleImage(found);
          if (run !== runRef.current || !free()) return;
          await readPage(blob, found.title);
        })
        .catch(() => {
          // Review fix: a read started meanwhile keeps its own status (readPage reports its own errors). Try again
          // loads the sample again.
          if (run !== runRef.current) return;
          setStatus({
            kind: 'error',
            code: 'image-failed',
            retry: () => {
              setStatus({ kind: 'idle' });
              attempt();
            },
          });
        });
    };
    attempt();
  }, [sample, readPage]);

  /** N2: stops this read and returns to the picker (or to the read that was behind it). */
  const cancelRead = useCallback(() => {
    runRef.current++;
    void engineRef.current?.then((engine) => engine.cancel()).catch(() => {});
    setStatus({ kind: 'idle' });
    setDrawingKey(null);
    // R7: the read on screen goes (unless it is the last read itself); the last read comes back.
    const previous = bringBack(snapshotRef.current, previousRef.current, SLOTS);
    if (previous !== null) {
      previousRef.current = null;
      setHasPrevious(false);
      restore(previous);
      return;
    }
    imageRef.current = null;
    setImage(null);
    setFields(null);
    setLines([]);
    setSelected(null);
    setConfirmed(new Set());
  }, [restore]);

  const backToLast = useCallback(() => {
    if (previousRef.current === null) return;
    runRef.current++;
    const previous = bringBack(snapshotRef.current, previousRef.current, SLOTS);
    if (previous === null) return;
    previousRef.current = null;
    setHasPrevious(false);
    setStatus({ kind: 'idle' });
    restore(previous);
  }, [restore]);

  const rereadBox = useCallback(
    async (key: FieldKey, box: Box): Promise<void> => {
      const current = imageRef.current;
      if (current === null) return;
      const rect = cropRect(box, current);
      if (rect === null) return;
      const run = runRef.current;
      setRereadFailedKey(null);
      setStatus({ kind: 'busy', task: 'box', fieldKey: key, box, progress: null });
      try {
        const engine = await getEngine();
        const result = await engine.read(cropToCanvas(current.bitmap, rect));
        if (run !== runRef.current) return;
        setFields((existing) =>
          existing === null ? existing : { ...existing, [key]: applyBoxReading(existing[key], result.lines, box) },
        );
        // A box that was read again must be checked again.
        setConfirmed((now) => (now.has(key) ? new Set([...now].filter((k) => k !== key)) : now));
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
    setConfirmed((now) => (now.has(key) ? new Set([...now].filter((k) => k !== key)) : now));
  }, []);

  const showCard = useCallback((key: FieldKey) => {
    setSelected(key);
    fieldCards.current.get(key)?.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() });
  }, []);

  // B5: confirms the detail as it is (the stored field does not change) and moves on to the next one to check.
  const onLooksRight = useCallback(
    (key: FieldKey) => {
      const nowLeft = left.filter((k) => k !== key);
      setConfirmed((now) => new Set([...now, key]));
      const next = nextToCheck(FIELD_KEYS, nowLeft, key);
      if (next !== null) showCard(next);
    },
    [left, showCard],
  );

  const jumpToNext = useCallback(() => {
    const next = nextToCheck(FIELD_KEYS, left, selected);
    if (next !== null) showCard(next);
  }, [left, selected, showCard]);

  const onToggleDraw = useCallback((key: FieldKey) => {
    setSelected(key);
    setRereadFailedKey(null);
    setDrawingKey((current) => {
      // N6: starting to draw brings the image into view (on a phone it sits above the details).
      if (current !== key) figureRef.current?.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() });
      return current === key ? null : key;
    });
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

  // M: a click on a field's box on the image shows its card; focus stays put, so no phone keyboard pops up.
  const onSelectOnImage = useCallback((key: FieldKey) => showCard(key), [showCard]);

  const flow: ReadFlow = {
    reviewing,
    setReviewing,
    added,
    markAdded: () => {
      setAdded(true);
      setReviewing(false);
      // GPT review round 2: saved while a new image is prepared, this read is already kept behind "Back to the last
      // certificate"; it comes back as saved, so it can never be saved twice.
      const kept = previousRef.current;
      if (kept !== null && kept.image !== null && kept.image === imageRef.current) previousRef.current = { ...kept, added: true };
    },
    readAnother: () => picker.current?.choose(),
  };

  const busy = status.kind === 'busy';
  const countText = copy.fields.needsCheckCount(left.length);

  return (
    <section
      aria-labelledby="reader-heading"
      className="mx-auto mt-10 max-w-6xl text-left"
      data-rise={rise !== null && !rise.settled && !rise.arrived ? 'waiting' : undefined}
    >
      <h2 id="reader-heading" className="font-display text-2xl sm:text-3xl">
        {copy.heading}
      </h2>
      <p className="mt-2 max-w-3xl text-ink-soft">{copy.intro}</p>
      <p className="mt-3 inline-block rounded-md border border-ghost bg-ghost-soft px-3 py-2 font-semibold">
        {copy.privacy}
      </p>

      <div className="mt-6">
        <ImagePicker disabled={busy} hasImage={image !== null} handle={picker} onPick={(blob, name) => void readPage(blob, name)} />
        {/* N4: the read before this one is kept until it is let go. */}
        <Disclosure open={hasPrevious && !busy}>
          <button type="button" className={`mt-3 ${secondaryButton}`} onClick={backToLast}>
            {copy.picker.backToLast}
          </button>
        </Disclosure>
      </div>

      <Disclosure open={busyPage}>
        {busyPage && (
          <div className="mt-6">
            <ProgressPanel progress={status.progress} box={false} onCancel={cancelRead} />
          </div>
        )}
      </Disclosure>
      <Disclosure open={status.kind === 'error'}>
        {status.kind === 'error' && (
          <div role="alert" className="mt-6 rounded-lg border border-warning bg-warning-soft p-4 text-warning">
            <p>{copy.errors[status.code]}</p>
            <button
              type="button"
              className="mt-3 inline-flex min-h-11 items-center rounded-md border-2 border-warning bg-card px-4 py-2 text-warning"
              onClick={status.retry}
            >
              {copy.errors.tryAgain}
            </button>
          </div>
        )}
      </Disclosure>

      {image !== null && (
        <div className="motion-appear mt-8 grid gap-6 md:grid-cols-2 md:items-start">
          <div ref={figureRef} className="scroll-mt-4 md:sticky md:top-4">
            <CertificateImage
              url={image.url}
              width={image.width}
              height={image.height}
              name={image.name}
              fields={fields}
              lines={lines}
              selected={selected}
              drawingKey={drawingKey}
              rereadBox={status.kind === 'busy' && status.task === 'box' ? (status.box ?? null) : null}
              rise={rise !== null && !rise.settled ? rise : null}
              onSelect={onSelectOnImage}
              onBoxDrawn={onBoxDrawn}
              onCancelDrawing={onCancelDrawing}
            />
          </div>
          {fields !== null && (
            <div>
              {/* N4: while the review is open the details fold into one line, so it can never save older details. */}
              <Disclosure open={reviewing}>
                <div className="rounded-lg border border-rule bg-card p-3">
                  <p className="font-display text-xl">{copy.fields.heading}</p>
                  <p className="mt-1 font-semibold">{countText}</p>
                  <button type="button" className={`mt-1 ${textButton}`} onClick={() => setReviewing(false)}>
                    {familyCopy.review.backToAnswers}
                  </button>
                </div>
              </Disclosure>
              <Disclosure open={!reviewing}>
                <div>
                  <h3 className="font-display text-xl">{copy.fields.heading}</h3>
                  <p className="mt-1 text-ink-soft">{copy.fields.intro}</p>
                  {/* B5, M7: the count jumps to the next detail to check; at 0 it turns calm with a tick. */}
                  <p className={'motion-colors mt-2 font-semibold ' + (left.length > 0 ? 'text-warning' : 'text-ink')}>
                    {left.length > 0 ? (
                      <button type="button" className={textButton} onClick={jumpToNext}>
                        <ChangingText text={countText} value={left.length} />
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1.5">
                        <CheckMark />
                        <ChangingText text={countText} value={left.length} />
                      </span>
                    )}
                  </p>
                  {/* Step 11 S: the face behind the certificate comes through as details are checked (P6). */}
                  <div className="mt-4">
                    <PaperFace amount={0.45 + 0.55 * faceAmount(FIELD_KEYS.length, left.length)} />
                    <p className="mt-2 text-sm text-ink-soft">{hauntingCopy.paper.check}</p>
                  </div>
                  <ul className="mt-4 space-y-4">
                    {FIELD_KEYS.map((key, index) => (
                      <FieldCard
                        key={`${readCount}-${key}`}
                        index={index}
                        cardRef={(element) => {
                          if (element === null) fieldCards.current.delete(key);
                          else fieldCards.current.set(key, element);
                        }}
                        field={fields[key]}
                        selected={selected === key}
                        drawing={drawingKey === key}
                        busy={status.kind === 'busy' && status.task === 'box' && status.fieldKey === key}
                        disabled={busy}
                        rereadFailed={rereadFailedKey === key}
                        toCheck={left.includes(key)}
                        awaiting={rise?.awaiting.has(key) ?? false}
                        penAt={rise !== null && !rise.settled && rise.at[key] !== undefined && CAUSES.has(key) ? (rise.at[key] as number) + MOTION.flight : null}
                        onSelect={setSelected}
                        onType={onType}
                        onToggleDraw={onToggleDraw}
                        onLooksRight={onLooksRight}
                      />
                    ))}
                  </ul>
                </div>
              </Disclosure>
              {renderActions !== undefined && (
                <div key={readCount} className="motion-stagger mt-6" style={{ '--motion-i': FIELD_KEYS.length } as CSSProperties}>
                  {renderActions({ fields: fieldTexts(fields), fileName: image.name }, flow)}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
