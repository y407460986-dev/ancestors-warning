// K3 over the source files: motion comes from src/motion.css and src/ui/motion only.
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('../../', import.meta.url));
const MOTION_DIR = fileURLToPath(new URL('./', import.meta.url));

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.ts$/.test(entry.name) ? [path] : [];
  });
}

const files = sources(SRC).map((path) => ({
  path,
  name: relative(SRC, path).replaceAll('\\', '/'),
  text: readFileSync(path, 'utf8'),
  inMotion: path.startsWith(MOTION_DIR),
}));
const ui = files.filter((f) => f.name.startsWith('ui/') || f.name === 'App.tsx');

/** The contents of every string literal (quotes and template literals), where class names live. */
function strings(text: string): string[] {
  const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
  return [...code.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`/g)].map((m) => m[1] ?? m[2] ?? m[3] ?? '');
}

const TAILWIND_MOTION = /(?<![\w:-])(?:[a-z-]+:)*(transition(?:-[a-z]+)?|duration-[\w[\].-]+|ease-[\w[\].-]+|delay-[\w[\].-]+|animate-[\w[\].-]+)(?![\w-])/;

describe('motion in the sources', () => {
  it('reads the UI sources', () => {
    expect(ui.length).toBeGreaterThan(30);
  });

  it('uses no Tailwind motion utilities in class names', () => {
    for (const file of ui) {
      for (const literal of strings(file.text)) {
        // Class strings are space-separated words; only those are checked.
        for (const word of literal.split(/\s+/)) expect(TAILWIND_MOTION.test(word) ? `${file.name}: ${word}` : '').toBe('');
      }
    }
  });

  it("has no behavior: 'smooth' and no element.animate( outside src/ui/motion/", () => {
    for (const file of files.filter((f) => !f.inMotion)) {
      expect(file.text, file.name).not.toMatch(/behavior\s*:\s*['"]smooth['"]/);
      expect(file.text, file.name).not.toMatch(/\.animate\(/);
    }
  });

  it('has no .fade-in-photo left', () => {
    for (const file of files) expect(file.text, file.name).not.toContain('fade-in-photo');
  });

  it('wires data-fresh on the people list and the tree, and view transitions in App.tsx', () => {
    const byName = (name: string) => files.find((f) => f.name === name)?.text ?? '';
    expect(byName('ui/PersonCard.tsx')).toMatch(/data-fresh=\{fresh\}/);
    expect(byName('ui/TreePersonButton.tsx')).toMatch(/data-fresh=\{fresh\}/);
    const app = byName('App.tsx');
    for (const kind of ['tab', 'push', 'pop', 'change']) expect(app).toContain(`'${kind}'`);
    expect(app).toMatch(/runViewTransition\(/);
    expect(app).toMatch(/freshPeople\(/);
  });

  it('the CheckMark, Disclosure and ChangingText are used by the screens', () => {
    const all = ui.filter((f) => !f.inMotion).map((f) => f.text).join('\n');
    expect(all).toMatch(/<Disclosure\b/);
    expect(all).toMatch(/<ChangingText\b/);
    expect(all).toMatch(/<CheckMark\b/);
  });
});
