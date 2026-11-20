// Downloads model archives from our own origin with progress, and checks each one's size and SHA-256 before use.
// Browser only. A file that does not match the registry is an error, never a silent fallback.
import type { OcrModelFile } from './models';

export type DownloadProblem = 'download-failed' | 'file-check-failed';

export class DownloadError extends Error {
  readonly problem: DownloadProblem;
  constructor(problem: DownloadProblem, message: string) {
    super(message);
    this.name = 'DownloadError';
    this.problem = problem;
  }
}

/** Where the browser loads an archive from: always our own origin. */
export function modelUrl(file: OcrModelFile): string {
  return `/models/${file.file}`;
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function readWithProgress(file: OcrModelFile, onBytes: (count: number) => void): Promise<Uint8Array<ArrayBuffer>> {
  let response: Response;
  try {
    // 'no-cache' revalidates with the server, so a fixed file replaces a bad cached copy.
    response = await fetch(modelUrl(file), { cache: 'no-cache', credentials: 'same-origin' });
  } catch (error) {
    throw new DownloadError('download-failed', `Could not fetch ${modelUrl(file)}: ${String(error)}`);
  }
  if (!response.ok || response.body === null) {
    throw new DownloadError('download-failed', `Could not fetch ${modelUrl(file)}: HTTP ${response.status}`);
  }

  const bytes = new Uint8Array(file.bytes);
  let length = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (length + value.length > file.bytes) {
      await reader.cancel();
      throw new DownloadError('file-check-failed', `${file.file} is larger than the expected ${file.bytes} bytes.`);
    }
    bytes.set(value, length);
    length += value.length;
    onBytes(value.length);
  }
  if (length !== file.bytes) {
    throw new DownloadError('file-check-failed', `${file.file} has ${length} bytes, expected ${file.bytes}.`);
  }
  return bytes;
}

/**
 * Downloads the files one after another, reporting loaded/total bytes, and returns their verified contents.
 * The total comes from the registry, so the progress bar is right even without a Content-Length header.
 */
export async function downloadVerified(
  files: readonly OcrModelFile[],
  onProgress: (loadedBytes: number, totalBytes: number) => void,
): Promise<Uint8Array<ArrayBuffer>[]> {
  const totalBytes = files.reduce((sum, file) => sum + file.bytes, 0);
  let loadedBytes = 0;
  onProgress(0, totalBytes);
  const results: Uint8Array<ArrayBuffer>[] = [];
  for (const file of files) {
    const bytes = await readWithProgress(file, (count) => {
      loadedBytes += count;
      onProgress(loadedBytes, totalBytes);
    });
    const digest = toHex(await crypto.subtle.digest('SHA-256', bytes));
    if (digest !== file.sha256) {
      throw new DownloadError('file-check-failed', `${file.file} has SHA-256 ${digest}, expected ${file.sha256}.`);
    }
    results.push(bytes);
  }
  return results;
}
