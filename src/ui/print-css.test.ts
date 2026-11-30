// Step 12 P2 (Property 10): nothing hidden in print shows in print. Tailwind's `print:hidden` sits in a cascade layer,
// so an unlayered rule in src/index.css or src/motion.css that sets `display` on a class of the same element beats
// it. Every such rule must be inside `@media screen`, or the class must be hidden again in `@media print`.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('../', import.meta.url));

function tsxFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return tsxFiles(path);
    return entry.name.endsWith('.tsx') ? [path] : [];
  });
}

/** Class names that share a string literal with `print:hidden` in the markup. */
export function printHiddenClasses(sources: readonly string[]): Set<string> {
  const found = new Set<string>();
  for (const source of sources) {
    for (const literal of source.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`/g)) {
      const text = literal[1] ?? literal[2] ?? literal[3] ?? '';
      const words = text.split(/\s+/);
      if (!words.includes('print:hidden')) continue;
      for (const word of words) if (/^[a-z][\w-]*$/i.test(word) && !word.includes(':')) found.add(word);
    }
  }
  return found;
}

interface CssRule {
  selector: string;
  context: string[];
  display: boolean;
  hides: boolean;
}

/** A small reader: every rule with the at-rules around it, and whether it sets `display` / sets `display: none`. */
export function readRules(css: string): CssRule[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules: CssRule[] = [];
  const stack: Array<{ head: string; body: string; children: boolean }> = [];
  let head = '';
  for (const char of text) {
    if (char === '{') {
      const top = stack.at(-1);
      if (top !== undefined) top.children = true;
      stack.push({ head: head.trim().replace(/\s+/g, ' '), body: '', children: false });
      head = '';
    } else if (char === '}') {
      const done = stack.pop();
      if (done !== undefined && !done.children && !done.head.startsWith('@')) {
        const display = /(^|;)\s*display\s*:/.test(done.body);
        const hides = /(^|;)\s*display\s*:\s*none/.test(done.body);
        rules.push({ selector: done.head, context: stack.map((entry) => entry.head), display, hides });
      }
      head = '';
    } else if (stack.length > 0) {
      const top = stack[stack.length - 1] as { body: string };
      top.body += char;
    } else {
      head += char;
    }
  }
  return rules;
}

const classesOf = (selector: string) => [...selector.matchAll(/\.([\w-]+)/g)].map((m) => m[1] as string);

describe('print: nothing hidden in print shows in print (P2)', () => {
  const markup = tsxFiles(SRC).map((path) => readFileSync(path, 'utf8'));
  const hidden = printHiddenClasses(markup);
  const rules = ['index.css', 'motion.css'].flatMap((name) => readRules(readFileSync(join(SRC, name), 'utf8')));

  it('finds the classes of elements that carry print:hidden (the header among them)', () => {
    expect(hidden.has('site-header')).toBe(true);
  });

  it('sets display on such a class only inside @media screen, or hides it again in @media print', () => {
    const offenders: string[] = [];
    for (const rule of rules) {
      if (!rule.display) continue;
      const touched = classesOf(rule.selector).filter((name) => hidden.has(name));
      if (touched.length === 0) continue;
      if (rule.context.some((c) => /^@media\s+screen\b/.test(c))) continue;
      for (const name of touched) {
        const hiddenAgain = rules.some(
          (other) => other.hides && other.context.some((c) => /^@media\s+print\b/.test(c)) && classesOf(other.selector).includes(name),
        );
        if (!hiddenAgain) offenders.push(`${rule.selector} (${name})`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('catches the Step 11 mistake', () => {
    const bad = readRules('.site-header { display: flow-root; }');
    expect(bad[0]).toMatchObject({ selector: '.site-header', display: true, context: [] });
    const ok = readRules('@media screen { .site-header { display: flow-root; } }');
    expect(ok[0]?.context).toEqual(['@media screen']);
    const again = readRules('.a { display: grid } @media print { .a { display: none } }');
    expect(again[1]).toMatchObject({ hides: true });
  });
});
