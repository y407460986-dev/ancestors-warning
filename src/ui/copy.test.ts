// The reader's copy must never contain a banned phrase (lower-case substring check, so "safely" fails too).
import { describe, expect, it } from 'vitest';
import { BANNED_PHRASES } from '../core/rules';
import { FIELD_KEYS } from '../core/certificate';
import { certificateReaderCopy } from '../content/certificate-reader';

/** Every string in the copy, calling each function with a few typical and odd arguments. */
function allStrings(value: unknown, path = 'copy'): Array<[string, string]> {
  if (typeof value === 'string') return [[path, value]];
  if (typeof value === 'function') {
    const argumentSets: unknown[][] = [[], ['Margaret W. Kane, 1912', 1903], [0, 0], [5_000_000, 12_718_080], [1], [2]];
    return argumentSets.flatMap((args, i) => {
      const result: unknown = (value as (...a: unknown[]) => unknown)(...args);
      expect(typeof result).toBe('string');
      return allStrings(result, `${path}(#${i})`);
    });
  }
  if (typeof value === 'object' && value !== null) {
    return Object.entries(value).flatMap(([key, child]) => allStrings(child, `${path}.${key}`));
  }
  throw new Error(`${path} is not a string, function or object`);
}

describe('certificateReaderCopy', () => {
  const strings = allStrings(certificateReaderCopy);

  it('contains no banned phrase anywhere', () => {
    const found = strings.flatMap(([path, text]) =>
      BANNED_PHRASES.filter((phrase) => text.toLowerCase().includes(phrase)).map((phrase) => `${path}: ${phrase}`),
    );
    expect(found).toEqual([]);
  });

  it('has the sentences the contract requires', () => {
    expect(certificateReaderCopy.privacy).toBe('Your certificate is read on this device. It is never uploaded.');
    // U12: the reading message says how long a page takes.
    expect(certificateReaderCopy.progress.reading).toBe('Reading the certificate… This takes about half a minute.');
    expect(certificateReaderCopy.glossary.unknown).toBe(
      "We don't know this term. We never guess — check it with a doctor or a genealogy guide.",
    );
    expect(certificateReaderCopy.fields.drawBox).toBe('Draw a box to re-read');
    expect(certificateReaderCopy.fields.pleaseCheck).toBe('Please check');
    expect(certificateReaderCopy.errors.tryAgain).toBe('Try again');
    expect(certificateReaderCopy.fields.source).toEqual({
      auto: 'Read automatically',
      'user-box': 'Re-read from your box',
      typed: 'Typed by you',
    });
  });

  it('has the Step 12 W words', () => {
    const c = certificateReaderCopy;
    expect(c.intro).toBe(
      'Choose a photo or scan of a death certificate. This page reads it on your device, and you check every detail before anything is kept.',
    );
    expect([c.picker.fileTypes, c.picker.dropHint, c.picker.trySample, c.picker.backToLast]).toEqual([
      'Phone photos or scans (JPEG, PNG, WebP)',
      'or drop one here',
      'Try a sample',
      'Back to the last certificate',
    ]);
    expect([c.progress.goOn, c.progress.cancel, c.progress.ready]).toEqual([
      'You can use the other pages while this finishes.',
      'Cancel',
      'The certificate is ready to check.',
    ]);
    // W's "safely" breaks the banned-phrase rule (design.md, contract issue 1).
    expect(c.errors['file-check-failed']).toBe('A reading tool did not arrive intact, so it was not used. Please try again.');
    expect(c.image.legend).toBe('Solid boxes: read clearly. Dashed boxes: please check.');
    expect(c.image.drawing('Full name')).toBe('Drag across the image around “Full name”.');
    expect(c.image.alt()).toBe('The death certificate you chose, with a box around each detail that was found');
    expect(c.fields.intro).toBe(
      'Check each detail against the image. To fix one, type it, or draw a box around it on the image to read that part again.',
    );
    expect([0, 1, 3].map((n) => c.fields.needsCheckCount(n))).toEqual([
      'Every detail was read clearly. Please still compare them with the image.',
      '1 detail needs checking.',
      '3 details need checking.',
    ]);
    expect(c.fields.looksRight).toBe('Looks right');
    expect(c.fields.looksRightLabel('Cause of death')).toBe('Looks right: Cause of death');
    expect(c.fields.notFound).toBe('Nothing was found here. Type it, or draw a box around it on the image.');
  });

  it('has the Step 12b Q4 words: details, never answers', () => {
    expect(certificateReaderCopy.fields.rereadFailed).toBe('That box could not be read. Try a slightly bigger box, or type what it says.');
    const strings = allStrings(certificateReaderCopy);
    expect(strings.filter(([, text]) => /\banswers?\b/i.test(text)).map(([path]) => path)).toEqual([]);
  });

  it('gives each draw button an accessible name with its field, starting with the visible text (U11)', () => {
    const { fields } = certificateReaderCopy;
    expect(fields.drawBoxLabel(fields.titles.fullName)).toBe('Draw a box to re-read: Full name');
    expect(fields.cancelDrawingLabel(fields.titles.fullName)).toBe('Cancel drawing: Full name');
    const names = FIELD_KEYS.map((key) => fields.drawBoxLabel(fields.titles[key]));
    expect(new Set(names).size).toBe(FIELD_KEYS.length);
    for (const name of names) expect(name.startsWith(fields.drawBox)).toBe(true);
  });

  it('has a plain-English title for each of the 12 fields', () => {
    expect(Object.keys(certificateReaderCopy.fields.titles)).toEqual([...FIELD_KEYS]);
  });

  it('shows download progress in percent and MB, and never more than 100%', () => {
    expect(certificateReaderCopy.progress.download(6_359_040, 12_718_080)).toContain('50%');
    expect(certificateReaderCopy.progress.download(6_359_040, 12_718_080)).toContain('6.4 of 12.7 MB');
    expect(certificateReaderCopy.progress.download(20, 10)).toContain('100%');
    expect(certificateReaderCopy.progress.download(0, 0)).toContain('0%');
  });
});
