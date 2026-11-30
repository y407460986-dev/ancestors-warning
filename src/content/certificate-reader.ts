// All user-facing text of the certificate reader (Step 05), in one place so it can be reviewed against
// .kiro/steering/medical-safety.md. Plain words; no diagnosis, no risk talk, nothing that sounds like a promise.
// src/ui/copy.test.ts checks that no string here (including function results) contains a banned phrase.
import type { FieldKey } from '../core/certificate';

function megabytes(bytes: number): string {
  return Number.isFinite(bytes) && bytes > 0 ? (bytes / 1_000_000).toFixed(1) : '0.0';
}

function percent(loaded: number, total: number): number {
  if (!Number.isFinite(loaded) || !Number.isFinite(total) || total <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((loaded / total) * 100)));
}

export const certificateReaderCopy = {
  heading: 'Read an old death certificate',
  intro:
    'Choose a photo or scan of a death certificate. This page reads it on your device, and you check every detail ' +
    'before anything is kept.',
  privacy: 'Your certificate is read on this device. It is never uploaded.',

  picker: {
    chooseFile: 'Choose a photo or scan',
    fileTypes: 'Phone photos or scans (JPEG, PNG, WebP)',
    dropHint: 'or drop one here',
    dropActive: 'Drop the image to read it',
    chooseAnother: 'Read another certificate',
    wrongType: 'This page can read JPEG, PNG or WebP images. Please choose another file.',
    samplesHeading: 'No certificate at hand? Try a sample',
    samplesNote: 'Real certificates from more than a century ago, now in the public domain.',
    sampleButton: (title: string = ''): string => `Try a sample certificate: ${title}`,
    sampleSource: 'Where it comes from',
    sampleLicence: (licence: string = ''): string => `Licence: ${licence}`,
    samplesUnavailable: 'The sample certificates could not be loaded. You can still choose your own image.',
    trySample: 'Try a sample',
    backToLast: 'Back to the last certificate',
  },

  progress: {
    label: 'Progress',
    download: (loadedBytes: number = 0, totalBytes: number = 0): string =>
      `Downloading the reading tools (first time only): ${percent(loadedBytes, totalBytes)}% · ` +
      `${megabytes(loadedBytes)} of ${megabytes(totalBytes)} MB`,
    starting: 'Starting the reader…',
    reading: 'Reading the certificate… This takes about half a minute.',
    rereading: 'Reading your box…',
    slowNote: 'A large scan can take a minute. Everything happens on this device.',
    goOn: 'You can use the other pages while this finishes.',
    cancel: 'Cancel',
    ready: 'The certificate is ready to check.',
  },

  errors: {
    'download-failed': 'The reading tools could not be downloaded. Check your internet connection and try again.',
    // W asks for "did not arrive safely"; the banned-phrase rule forbids "safe" (design.md, contract issue 1).
    'file-check-failed': 'A reading tool did not arrive intact, so it was not used. Please try again.',
    'start-failed':
      'The reader could not start in this browser. Please try again, or use an up-to-date version of Chrome, Edge, ' +
      'Firefox or Safari.',
    'read-failed': 'Something went wrong while reading. Please try again.',
    'image-failed': 'This image could not be opened. Please choose another file.',
    tryAgain: 'Try again',
  },

  image: {
    heading: 'The certificate',
    alt: (name: string = ''): string =>
      name === ''
        ? 'The death certificate you chose, with a box around each detail that was found'
        : `The death certificate you chose (${name}), with a box around each detail that was found`,
    legend: 'Solid boxes: read clearly. Dashed boxes: please check.',
    drawing: (title: string = ''): string => `Drag across the image around “${title}”.`,
  },

  fields: {
    heading: 'What the certificate says',
    intro:
      'Check each detail against the image. To fix one, type it, or draw a box around it on the image to read ' +
      'that part again.',
    needsCheckCount: (count: number = 0): string =>
      count === 0
        ? 'Every detail was read clearly. Please still compare them with the image.'
        : count === 1
          ? '1 detail needs checking.'
          : `${count} details need checking.`,
    looksRight: 'Looks right',
    looksRightLabel: (title: string = ''): string => `Looks right: ${title}`,
    titles: {
      fullName: 'Full name',
      sex: 'Sex',
      dateOfBirth: 'Date of birth',
      age: 'Age at death',
      birthplace: 'Place of birth',
      fatherName: "Father's name",
      fatherBirthplace: "Father's place of birth",
      motherMaidenName: "Mother's maiden name",
      motherBirthplace: "Mother's place of birth",
      dateOfDeath: 'Date of death',
      causeOfDeath: 'Cause of death',
      contributoryCause: 'Other causes (contributory)',
    } satisfies Record<FieldKey, string>,
    hints: {
      motherMaidenName: 'Her surname before she married.',
      causeOfDeath: 'The main illness or event, in the words of the time.',
      contributoryCause: 'Other illnesses the doctor thought played a part.',
    } satisfies Partial<Record<FieldKey, string>>,
    pleaseCheck: 'Please check',
    source: {
      auto: 'Read automatically',
      'user-box': 'Re-read from your box',
      typed: 'Typed by you',
    },
    notFound: 'Nothing was found here. Type it, or draw a box around it on the image.',
    drawBox: 'Draw a box to re-read',
    cancelDrawing: 'Cancel drawing',
    /** Accessible names of the draw button: the visible text plus the field it belongs to (U11). */
    drawBoxLabel: (title: string = ''): string => `Draw a box to re-read: ${title}`,
    cancelDrawingLabel: (title: string = ''): string => `Cancel drawing: ${title}`,
    // Step 12b Q4: details, never answers (C).
    rereadFailed: 'That box could not be read. Try a slightly bigger box, or type what it says.',
  },

  glossary: {
    heading: 'Old words explained',
    oldTerm: 'Old term',
    meaning: 'Today we would say',
    source: (title: string = '', year: number | string = ''): string => `Source: ${title} (${year})`,
    unknown: "We don't know this term. We never guess — check it with a doctor or a genealogy guide.",
    notAdvice: 'This is not medical advice.',
  },
} as const;

export type CertificateReaderCopy = typeof certificateReaderCopy;
