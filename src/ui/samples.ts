// The "Try a sample certificate" list, read from /samples/samples.json (same origin, public-domain scans).

export interface SampleCertificate {
  id: string;
  file: string;
  title: string;
  sourceUrl: string;
  license: string;
}

function isSample(value: unknown): value is SampleCertificate {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === 'string' &&
    typeof v.file === 'string' &&
    /^[\w.-]+$/.test(v.file) && // a plain file name inside /samples/
    typeof v.title === 'string' &&
    typeof v.sourceUrl === 'string' &&
    /^https:\/\//.test(v.sourceUrl) &&
    typeof v.license === 'string'
  );
}

export async function loadSamples(): Promise<SampleCertificate[]> {
  const response = await fetch('/samples/samples.json', { credentials: 'same-origin' });
  if (!response.ok) throw new Error(`samples.json: HTTP ${response.status}`);
  const data: unknown = await response.json();
  return Array.isArray(data) ? data.filter(isSample) : [];
}

export async function loadSampleImage(sample: SampleCertificate): Promise<Blob> {
  const response = await fetch(`/samples/${sample.file}`, { credentials: 'same-origin' });
  if (!response.ok) throw new Error(`${sample.file}: HTTP ${response.status}`);
  return response.blob();
}

/** Image types the reader accepts (file picker, drag and drop). */
export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export function isAcceptedImage(file: File): boolean {
  if ((ACCEPTED_IMAGE_TYPES as readonly string[]).includes(file.type)) return true;
  // Some systems leave the type empty: fall back to the file name.
  return file.type === '' && /\.(jpe?g|png|webp)$/i.test(file.name);
}
