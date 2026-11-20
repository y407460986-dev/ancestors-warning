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
