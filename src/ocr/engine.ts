// The OCR engine: the official PaddleOCR.js SDK in a Web Worker, on WebAssembly. Browser only; never imported by Node
// tests. Everything comes from our own origin: model archives from /models/ (checked against src/ocr/models.ts before
// use) and ONNX Runtime Web from /ort/. No CDN, no upload: the image is read inside this browser.
import { PaddleOCR } from '@paddleocr/paddleocr-js';
import type { OcrLine } from '../core/certificate';
import { toOcrLines } from './adapter';
import { DownloadError, downloadVerified } from './download';
import { DEFAULT_OCR_VARIANT, getOcrVariant } from './models';
import type { OcrVariantId } from './models';

export type OcrProgress =
  | { stage: 'download'; loadedBytes: number; totalBytes: number }
  | { stage: 'starting' }
  | { stage: 'reading' }
  | { stage: 'ready' };

export interface OcrReadResult {
  width: number;
  height: number;
  lines: OcrLine[];
}

export interface OcrEngine {
  readonly variantId: OcrVariantId;
  read(image: Blob | ImageBitmap | HTMLCanvasElement | ImageData): Promise<OcrReadResult>;
  dispose(): Promise<void>;
}

export type OcrEngineErrorCode = 'download-failed' | 'file-check-failed' | 'start-failed' | 'read-failed';

/** An engine failure with a code the UI turns into plain words (the message is for the console only). */
export class OcrEngineError extends Error {
  readonly code: OcrEngineErrorCode;
  constructor(code: OcrEngineErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'OcrEngineError';
    this.code = code;
  }
}

/** ONNX Runtime Web files, copied into public/ort/ by scripts/copy-ort-assets.mjs. */
export const ORT_WASM_PATH = '/ort/';

/**
 * The absolute same-origin URL of the runtime files (O9). With the bare path '/ort/', `npm run dev` fails: Vite
 * rewrites the SDK worker's same-origin dynamic import to `/ort/…jsep.mjs?import`, which it refuses for files in
 * public/. An absolute URL is left alone. It is still our own origin, so the CSP does not change.
 */
export function ortWasmPaths(): string {
  return new URL(ORT_WASM_PATH, location.origin).href;
}

/**
 * The SDK always runs on WebAssembly (O1'). WebGPU hung on a common Intel GPU (`DXGI_ERROR_DEVICE_HUNG`) and was
 * slower than WebAssembly on every measured run (25–45 s a page on WebAssembly).
 */
export const ORT_BACKEND = 'wasm' as const;

/**
 * Longest side, in pixels, at which the text detector looks at a page. Certificate scans are often 3000+ px wide. At
 * 1920 px the handwriting is still large enough to detect, a page reads in about half the time, and the recognizer
 * still reads each line from the full-resolution image. (A 2560 px cap and `unclipRatio` 1.2 were measured on the 20
 * test certificates; neither read better.) Smaller images (and re-read boxes) keep the SDK's defaults.
 */
export const DETECTION_MAX_SIDE = 1920;

type ImageInput = Blob | ImageBitmap | HTMLCanvasElement | ImageData;

async function sizeOf(image: ImageInput): Promise<{ width: number; height: number }> {
  if (image instanceof Blob) {
    const bitmap = await createImageBitmap(image);
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return size;
  }
  return { width: image.width, height: image.height };
}

function detectionParams(size: { width: number; height: number }) {
  return Math.max(size.width, size.height) > DETECTION_MAX_SIDE
    ? { textDetLimitType: 'max' as const, textDetLimitSideLen: DETECTION_MAX_SIDE }
    : {};
}

type SdkInstance = Awaited<ReturnType<typeof PaddleOCR.create>>;
type SdkResult = Awaited<ReturnType<SdkInstance['predict']>>[number];

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`No answer after ${ms} ms.`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/**
 * Stops an SDK instance and its worker. `dispose()` first asks the worker to clean up; a worker that does not answer
 * within a few seconds is stopped directly. (`transportClient` is internal to @paddleocr/paddleocr-js 0.4.2, which is
 * pinned exactly; its `dispose()` rejects pending calls and terminates the worker.)
 */
async function stop(instance: SdkInstance): Promise<void> {
  try {
    await withTimeout(instance.dispose(), 3_000);
  } catch {
    (instance as unknown as { transportClient?: { dispose(): void } }).transportClient?.dispose();
  }
}

export async function createOcrEngine(
  options: { variantId?: OcrVariantId; onProgress?: (p: OcrProgress) => void } = {},
): Promise<OcrEngine> {
  const variantId = options.variantId ?? DEFAULT_OCR_VARIANT;
  const variant = getOcrVariant(variantId);
  const report = options.onProgress ?? (() => {});

  let archives: Uint8Array<ArrayBuffer>[];
  try {
    archives = await downloadVerified([variant.det, variant.rec], (loadedBytes, totalBytes) =>
      report({ stage: 'download', loadedBytes, totalBytes }),
    );
  } catch (error) {
    if (error instanceof DownloadError) throw new OcrEngineError(error.problem, error.message, { cause: error });
    throw new OcrEngineError('download-failed', String(error), { cause: error });
  }

  // Start the SDK in its worker on the verified archive bytes (the SDK only accepts a URL: blob: URLs of them).
  report({ stage: 'starting' });
  const [detUrl, recUrl] = archives.map((bytes) =>
    URL.createObjectURL(new Blob([bytes], { type: 'application/x-tar' })),
  ) as [string, string];
  let sdk: SdkInstance;
  try {
    sdk = await PaddleOCR.create({
      worker: true,
      ortOptions: { backend: ORT_BACKEND, wasmPaths: ortWasmPaths() },
      textDetectionModelName: variant.det.modelName,
      textDetectionModelAsset: { url: detUrl },
      textRecognitionModelName: variant.rec.modelName,
      textRecognitionModelAsset: { url: recUrl },
    });
  } catch (error) {
    throw new OcrEngineError('start-failed', String(error), { cause: error });
  } finally {
    URL.revokeObjectURL(detUrl);
    URL.revokeObjectURL(recUrl);
  }
  report({ stage: 'ready' });

  async function predict(image: ImageInput): Promise<SdkResult> {
    const [result] = await sdk.predict(image, detectionParams(await sizeOf(image)));
    if (result === undefined) throw new Error('The OCR returned no result.');
    return result;
  }

  // One read at a time: the SDK worker is not safe to share between overlapping reads.
  let queue: Promise<unknown> = Promise.resolve();

  return {
    variantId,
    read(image) {
      const run = queue.then(async (): Promise<OcrReadResult> => {
        report({ stage: 'reading' });
        try {
          const result = await predict(image);
          return { width: result.image.width, height: result.image.height, lines: toOcrLines(result.items) };
        } catch (error) {
          throw new OcrEngineError('read-failed', String(error), { cause: error });
        } finally {
          report({ stage: 'ready' });
        }
      });
      queue = run.catch(() => {});
      return run;
    },
    async dispose() {
      await queue;
      await stop(sdk);
    },
  };
}
