// The Step 11 and 13 copy (src/content/haunting.ts): exactly the words of T and of Step 13's V, and no banned phrase anywhere (Step 09 K4: every
// file in src/content/ has a test like this one).
import { describe, expect, it } from 'vitest';
import { BANNED_PHRASES } from '../core/rules';
import { hauntingCopy } from '../content/haunting';

function allStrings(value: unknown, path = 'copy'): Array<[string, string]> {
  if (typeof value === 'string') return [[path, value]];
  if (typeof value === 'object' && value !== null) {
    return Object.entries(value).flatMap(([key, child]) => allStrings(child, `${path}.${key}`));
  }
  throw new Error(`${path} is not a string or object`);
}

describe('hauntingCopy', () => {
  it('is exactly the words of T', () => {
    expect(hauntingCopy).toEqual({
      lamp: { toDay: 'Switch to daylight', toNight: 'Switch to candlelight' },
      tree: {
        drawn: 'All faces are drawings. They are not real photos of your family.',
      },
      card: { watching: 'Part of a question for your doctor' },
      details: { heading: 'Part of these questions for your doctor', open: 'Open Questions for your doctor' },
      paper: { check: 'Each detail you check makes the face clearer.' },
      arrival: {
        lede: 'A real death certificate from 1912, filled in by hand. Hold your candle low over it.',
        alt: 'A 1912 death certificate from Pennsylvania, filled in by hand, on a dark desk lit by a candle.',
        hint: 'Move the pointer, or drag a finger, to carry the candle.',
        read: 'Read this certificate',
      },
    });
  });

  it('is a plain object of non-empty strings', () => {
    expect(Object.getPrototypeOf(hauntingCopy)).toBe(Object.prototype);
    const strings = allStrings(hauntingCopy);
    expect(strings).toHaveLength(11);
    for (const [path, text] of strings) expect(text.trim(), path).not.toBe('');
  });

  it('contains no banned phrase anywhere', () => {
    const found = allStrings(hauntingCopy).flatMap(([path, text]) =>
      BANNED_PHRASES.filter((phrase) => text.toLowerCase().includes(phrase)).map((phrase) => `${path}: ${phrase}`),
    );
    expect(found).toEqual([]);
  });
});
