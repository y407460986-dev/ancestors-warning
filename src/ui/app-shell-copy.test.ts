// The app shell's copy (src/content/app-shell.ts) must never contain a banned phrase (lower-case substring check,
// so "safely" fails too). Every file in src/content/ has a test like this one (Step 09, K4).
import { describe, expect, it } from 'vitest';
import { BANNED_PHRASES } from '../core/rules';
import { appShellCopy } from '../content/app-shell';

/** Every string in the copy, with its path. */
function allStrings(value: unknown, path = 'copy'): Array<[string, string]> {
  if (typeof value === 'string') return [[path, value]];
  if (typeof value === 'object' && value !== null) {
    return Object.entries(value).flatMap(([key, child]) => allStrings(child, `${path}.${key}`));
  }
  throw new Error(`${path} is not a string or object`);
}

describe('appShellCopy', () => {
  const strings = allStrings(appShellCopy);

  it('is a plain object of non-empty strings', () => {
    expect(Object.getPrototypeOf(appShellCopy)).toBe(Object.prototype);
    expect(strings.length).toBeGreaterThan(0);
    for (const [path, text] of strings) expect(text.trim(), path).not.toBe('');
  });

  it('has the title and the tagline', () => {
    expect(appShellCopy.title).toBe("Ancestors' Warning");
    expect(appShellCopy.tagline).toBe('The dead left us warnings. We help families read them.');
  });

  it('contains no banned phrase anywhere', () => {
    const found = strings.flatMap(([path, text]) =>
      BANNED_PHRASES.filter((phrase) => text.toLowerCase().includes(phrase)).map((phrase) => `${path}: ${phrase}`),
    );
    expect(found).toEqual([]);
  });
});
