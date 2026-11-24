// Property-based tests for R2 (design.md, Correctness Properties G1–G5).
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { isProtectedPath, targetPaths } from './guard-paths.mjs';

const ROOT = 'D:\\kiroween';
const PATH_KEYS = ['path', 'filePath', 'file_path', 'targetPath', 'target_path', 'targetFile', 'target_file', 'filename', 'file', 'dir', 'directory', 'sourcePath', 'destinationPath'];
const LIST_KEYS = ['paths', 'files', 'filePaths', 'file_paths'];
const OTHER_KEYS = ['text', 'content', 'oldStr', 'newStr', 'command', 'cwd', 'description', 'tool_input', 'edits', 'x'];

/** Segments that are never protected on their own. */
const plainSegment = fc.constantFrom('src', 'content', 'kickoff', 'acceptance-notes', '.claude-notes', 'vercel', '.vercelignore', 'kiroween-private.md', 'notes.md', 'a', 'Docs');
const anySegment = fc.oneof(plainSegment, fc.constantFrom('.', '..', '.claude', 'kiroween-private', '.vercel', 'acceptance'));
const separator = fc.constantFrom('/', '\\');

/** Joins segments with random separators. */
function joined(segments: fc.Arbitrary<string[]>) {
  return segments.chain((parts) =>
    fc.array(separator, { minLength: Math.max(parts.length - 1, 0), maxLength: Math.max(parts.length - 1, 0) }).map((seps) =>
      parts.reduce((path, part, i) => (i === 0 ? part : path + seps[i - 1] + part), ''),
    ),
  );
}
/** Random letter case. */
function recase(path: string, flips: boolean[]) {
  return [...path].map((ch, i) => (flips[i % flips.length] ? ch.toUpperCase() : ch.toLowerCase())).join('');
}
const flipsArb = fc.array(fc.boolean(), { minLength: 1, maxLength: 16 });

describe('isProtectedPath properties', () => {
  it('G1: separators and letter case do not matter', () => {
    fc.assert(
      fc.property(joined(fc.array(anySegment, { minLength: 1, maxLength: 6 })), flipsArb, (path, flips) => {
        const canonical = path.replaceAll('\\', '/').toLowerCase();
        expect(isProtectedPath(recase(path, flips), ROOT)).toBe(isProtectedPath(canonical, ROOT));
        expect(isProtectedPath(path.replaceAll('/', '\\'), ROOT)).toBe(isProtectedPath(canonical, ROOT));
      }),
    );
  });

  it('G2: a path under the root is judged like the same path relative to the root', () => {
    fc.assert(
      fc.property(joined(fc.array(anySegment, { minLength: 1, maxLength: 6 })), separator, flipsArb, (relative, sep, flips) => {
        const absolute = recase(ROOT, flips) + sep + relative;
        expect(isProtectedPath(absolute, ROOT)).toBe(isProtectedPath(relative, ROOT));
        expect(isProtectedPath(absolute, ROOT + sep)).toBe(isProtectedPath(relative, ROOT));
      }),
    );
  });

  it('G3: a .claude or kiroween-private segment anywhere (not undone by ..) protects the path', () => {
    fc.assert(
      fc.property(
        fc.array(plainSegment, { maxLength: 4 }),
        fc.constantFrom('.claude', 'kiroween-private', '.CLAUDE', 'Kiroween-Private'),
        fc.array(plainSegment, { maxLength: 4 }),
        fc.boolean(),
        (before, name, after, absolute) => {
          const path = [...before, name, ...after].join('/');
          expect(isProtectedPath(absolute ? `C:/elsewhere/${path}` : path, ROOT)).toBe(true);
        },
      ),
    );
  });

  it('G4: .vercel and kickoff/acceptance protect exactly what is at or under them, relative to the root', () => {
    fc.assert(
      fc.property(fc.constantFrom(['.vercel'], ['kickoff', 'acceptance']), fc.array(plainSegment, { maxLength: 4 }), fc.boolean(), (prefix, rest, underRoot) => {
        const relative = [...prefix, ...rest].join('/');
        expect(isProtectedPath(underRoot ? `${ROOT}\\${relative}` : relative, ROOT)).toBe(true);
        expect(isProtectedPath(['docs', ...prefix, ...rest].join('/'), ROOT)).toBe(false);
      }),
    );
  });

  it('G4: paths made only of look-alike segments are never protected', () => {
    fc.assert(
      fc.property(joined(fc.array(plainSegment, { minLength: 1, maxLength: 6 })), (path) => {
        expect(isProtectedPath(path, ROOT)).toBe(false);
      }),
    );
  });
});

/** A random tool input: nested objects and arrays with path keys (any case), list keys and other keys. */
const keyArb = fc.oneof(
  fc.constantFrom(...PATH_KEYS),
  fc.constantFrom(...PATH_KEYS).map((key) => key.toUpperCase()),
  fc.constantFrom(...LIST_KEYS),
  fc.constantFrom(...OTHER_KEYS),
);
const valueArb = fc.letrec<{ value: unknown }>((tie) => ({
  value: fc.oneof(
    { depthSize: 'small' },
    fc.string({ maxLength: 8 }),
    fc.integer(),
    fc.constant(null),
    fc.array(tie('value'), { maxLength: 4 }),
    fc.dictionary(keyArb, tie('value'), { maxKeys: 4 }),
  ),
})).value;

/** The R2 rule written out directly: strings under path keys, and strings in (nested) arrays under list keys. */
function expectedTargets(input: unknown): string[] {
  const out: string[] = [];
  const pathKeys = new Set(PATH_KEYS.map((key) => key.toLowerCase()));
  const listKeys = new Set(LIST_KEYS.map((key) => key.toLowerCase()));
  const strings = (value: unknown[]): void => {
    for (const item of value) {
      if (typeof item === 'string') out.push(item);
      else if (Array.isArray(item)) strings(item);
    }
  };
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) {
      value.forEach(visit);
    } else if (typeof value === 'object' && value !== null) {
      for (const [key, child] of Object.entries(value)) {
        if (typeof child === 'string' && pathKeys.has(key.toLowerCase())) out.push(child);
        if (Array.isArray(child) && listKeys.has(key.toLowerCase())) strings(child);
        visit(child);
      }
    }
  };
  visit(input);
  return out;
}

describe('targetPaths properties', () => {
  it('G5: returns exactly the strings under path keys and in arrays under list keys, in document order', () => {
    fc.assert(
      fc.property(valueArb, (input) => {
        expect(targetPaths(input)).toEqual(expectedTargets(input));
      }),
      { numRuns: 300 },
    );
  });

  it('G5: never returns a string that only appears under other keys', () => {
    fc.assert(
      fc.property(fc.dictionary(fc.constantFrom(...OTHER_KEYS), fc.string({ maxLength: 12 }), { maxKeys: 6 }), valueArb, (others, rest) => {
        const marker = 'kickoff/acceptance/marker-only-in-content.md';
        const input = { ...others, text: marker, content: marker, nested: { command: marker, rest } };
        expect(targetPaths(input)).not.toContain(marker);
      }),
    );
  });
});
