// The M rules of kickoff/acceptance/10-motion.md over every CSS file in src/, so the motion language cannot drift.
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { EASE, MOTION } from './tokens';

const SRC = fileURLToPath(new URL('../../', import.meta.url));

function cssFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return cssFiles(path);
    return entry.name.endsWith('.css') ? [path] : [];
  });
}

interface Declaration {
  file: string;
  property: string;
  value: string;
  important: boolean;
  /** The enclosing selectors and at-rules, outermost first (e.g. ['@media print', '*, *::before']). */
  context: string[];
}

/** A small CSS reader: comments removed, blocks nested, declarations with their context. Enough for our own CSS. */
export function readDeclarations(css: string, file = 'inline.css'): Declaration[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const out: Declaration[] = [];
  const stack: string[] = [];
  let buffer = '';
  let quote: string | null = null;
  let depth = 0; // parentheses
  const flushDeclaration = () => {
    const chunk = buffer.trim();
    buffer = '';
    if (chunk === '' || chunk.startsWith('@')) return;
    const colon = chunk.indexOf(':');
    if (colon < 0) return;
    const property = chunk.slice(0, colon).trim().toLowerCase();
    let value = chunk.slice(colon + 1).trim();
    const important = /!important\s*$/i.test(value);
    if (important) value = value.replace(/!important\s*$/i, '').trim();
    out.push({ file, property, value, important, context: [...stack] });
  };
  for (const char of text) {
    if (quote !== null) {
      buffer += char;
      if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      buffer += char;
      continue;
    }
    if (char === '(') depth++;
    if (char === ')') depth--;
    if (depth > 0) {
      buffer += char;
      continue;
    }
    if (char === '{') {
      stack.push(buffer.trim().replace(/\s+/g, ' '));
      buffer = '';
    } else if (char === '}') {
      flushDeclaration();
      stack.pop();
    } else if (char === ';') {
      flushDeclaration();
    } else {
      buffer += char;
    }
  }
  return out;
}

/** Splits at top-level commas. */
function splitList(value: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of value) {
    if (char === '(') depth++;
    if (char === ')') depth--;
    if (char === ',' && depth === 0) {
      parts.push(current.trim());
      current = '';
    } else current += char;
  }
  if (current.trim() !== '') parts.push(current.trim());
  return parts;
}

const ALLOWED = new Set([
  'opacity', 'transform', 'translate', 'scale', 'rotate', 'filter',
  'color', 'background-color', 'border-color', 'outline-color', 'text-decoration-color', 'box-shadow',
  'fill', 'fill-opacity', 'stroke', 'stroke-opacity', 'stroke-width', 'stroke-dashoffset',
  'display', 'overlay', 'visibility',
]);
const FORBIDDEN = new Set(['all', 'height', 'width', 'top', 'left', 'margin']);
const TRANSITION_KEYWORDS = new Set(['allow-discrete', 'normal', 'none']);

const files = cssFiles(SRC).map((path) => ({ path, name: relative(SRC, path).replaceAll('\\', '/'), css: readFileSync(path, 'utf8') }));
const all = files.flatMap(({ name, css }) => readDeclarations(css, name));
const isMotion = (d: Declaration) => /^(transition|animation)(-|$)/.test(d.property);
const inKeyframes = (d: Declaration) => d.context.some((c) => c.startsWith('@keyframes'));
const noPreference = (d: Declaration) => d.context.some((c) => /^@media[^{]*prefers-reduced-motion:\s*no-preference/.test(c));
const where = (d: Declaration) => `${d.file} ${d.context.join(' › ')} { ${d.property}: ${d.value} }`;

/** The value with the token references taken out, so only what else is written there is checked. */
const withoutTokens = (value: string) => value.replace(/var\(\s*--motion-[a-z-]+\s*\)/g, 'TOKEN');

/** The properties a transition shorthand or transition-property names. */
function transitionedProperties(d: Declaration): string[] {
  if (d.property === 'transition-property') return splitList(d.value).map((p) => p.trim().toLowerCase());
  if (d.property !== 'transition') return [];
  return splitList(d.value).map((part) => {
    const words = withoutTokens(part).split(/\s+/).filter((w) => w !== '' && w !== 'TOKEN' && !TRANSITION_KEYWORDS.has(w));
    if (part.trim() === 'none') return 'none';
    return words[0]?.toLowerCase() ?? 'all'; // a shorthand without a property means `all`
  });
}

describe('motion tokens (M)', () => {
  const motionCss = readFileSync(join(SRC, 'motion.css'), 'utf8');
  const decls = readDeclarations(motionCss, 'motion.css');
  const rootTokens = new Map(decls.filter((d) => d.context.length === 1 && d.context[0] === ':root' && d.property.startsWith('--motion-')).map((d) => [d.property, d.value]));

  it('src/index.css imports src/motion.css', () => {
    expect(readFileSync(join(SRC, 'index.css'), 'utf8')).toMatch(/@import\s+['"]\.\/motion\.css['"]/);
  });

  it('defines exactly the twenty-one tokens in a top-level :root rule, with the contract values (Step 13: flight)', () => {
    expect(Object.fromEntries(rootTokens)).toEqual({
      '--motion-press': '90ms',
      '--motion-quick': '160ms',
      '--motion-base': '240ms',
      '--motion-exit': '160ms',
      '--motion-tab': '160ms',
      '--motion-page': '280ms',
      '--motion-develop': '700ms',
      '--motion-flash': '900ms',
      '--motion-sweep': '1400ms',
      '--motion-flight': '900ms',
      '--motion-delay': '200ms',
      '--motion-stagger': '30ms',
      '--motion-stagger-max': '300ms',
      '--motion-ease-out': 'cubic-bezier(0.22, 1, 0.36, 1)',
      '--motion-ease-in': 'cubic-bezier(0.55, 0, 1, 0.45)',
      '--motion-ease-in-out': 'cubic-bezier(0.65, 0, 0.35, 1)',
      '--motion-linear': 'linear',
      '--motion-rise': '8px',
      '--motion-shift': '16px',
      '--motion-press-scale': '0.97',
      '--motion-zoom': '0.96',
    });
  });

  it('matches MOTION and EASE', () => {
    const ms = (name: string) => Number.parseFloat(rootTokens.get(name) ?? 'NaN');
    expect(ms('--motion-press')).toBe(MOTION.press);
    expect(ms('--motion-quick')).toBe(MOTION.quick);
    expect(ms('--motion-base')).toBe(MOTION.base);
    expect(ms('--motion-exit')).toBe(MOTION.exit);
    expect(ms('--motion-tab')).toBe(MOTION.tab);
    expect(ms('--motion-page')).toBe(MOTION.page);
    expect(ms('--motion-develop')).toBe(MOTION.develop);
    expect(ms('--motion-flash')).toBe(MOTION.flash);
    expect(ms('--motion-sweep')).toBe(MOTION.sweep);
    expect(ms('--motion-flight')).toBe(MOTION.flight);
    expect(ms('--motion-delay')).toBe(MOTION.delay);
    expect(ms('--motion-stagger')).toBe(MOTION.stagger);
    expect(ms('--motion-stagger-max')).toBe(MOTION.staggerMax);
    expect(rootTokens.get('--motion-ease-out')).toBe(EASE.out);
    expect(rootTokens.get('--motion-ease-in')).toBe(EASE.in);
    expect(rootTokens.get('--motion-ease-in-out')).toBe(EASE.inOut);
    expect(rootTokens.get('--motion-linear')).toBe(EASE.linear);
  });

  it('zeroes movement, zoom and staggering under reduced motion', () => {
    const reduced = decls.filter((d) => d.context.length === 2 && /prefers-reduced-motion:\s*reduce/.test(d.context[0] ?? '') && d.context[1] === ':root');
    expect(Object.fromEntries(reduced.map((d) => [d.property, d.value]))).toEqual({
      '--motion-rise': '0px',
      '--motion-shift': '0px',
      '--motion-press-scale': '1',
      '--motion-zoom': '1',
      '--motion-stagger': '0ms',
      '--motion-stagger-max': '0ms',
    });
  });

  it('defines --motion-* custom properties only in those two :root rules', () => {
    for (const d of all.filter((x) => x.property.startsWith('--motion-'))) {
      expect(d.file, where(d)).toBe('motion.css');
      expect(d.context.at(-1), where(d)).toBe(':root');
    }
  });
});

describe('motion declarations in every CSS file under src/ (M rules 1–5)', () => {
  const motion = all.filter(isMotion);

  it('finds the motion declarations to check', () => {
    expect(files.map((f) => f.name).sort()).toEqual(expect.arrayContaining(['index.css', 'motion.css']));
    expect(motion.length).toBeGreaterThan(40);
  });

  it('rule 1: times and curves come from the tokens only', () => {
    for (const d of motion) {
      const value = withoutTokens(d.value);
      const times = value.match(/(?<![\w-])\d*\.?\d+m?s(?![\w-])/g) ?? [];
      expect(times.filter((t) => t !== '0s' && t !== '0ms'), where(d)).toEqual([]);
      expect(value, where(d)).not.toMatch(/cubic-bezier\(|linear\(|steps\(/);
      expect(value, where(d)).not.toMatch(/(?<![\w-])(ease|ease-in|ease-out|ease-in-out|linear)(?![\w-])/);
    }
  });

  it('rule 2: only the allowed properties are transitioned, never all/height/width/top/left/margin', () => {
    for (const d of motion) {
      for (const property of transitionedProperties(d)) {
        if (property === 'none') continue;
        expect(FORBIDDEN.has(property), where(d)).toBe(false);
        if (property === 'grid-template-rows') {
          expect(d.context.some((c) => c.includes('.disclosure')), where(d)).toBe(true);
          continue;
        }
        expect(ALLOWED.has(property), `${where(d)}: ${property}`).toBe(true);
      }
    }
  });

  it('rule 2: @keyframes use only the allowed properties', () => {
    const frames = all.filter(inKeyframes);
    expect(frames.length).toBeGreaterThan(10);
    for (const d of frames) expect(ALLOWED.has(d.property), where(d)).toBe(true);
  });

  it('rule 2: grid-template-rows appears only in rules for .disclosure', () => {
    for (const d of all.filter((x) => x.property === 'grid-template-rows')) {
      expect(d.context.some((c) => c.includes('.disclosure')), where(d)).toBe(true);
    }
  });

  it('rule 3: a looping animation appears only under prefers-reduced-motion: no-preference', () => {
    const loops = motion.filter((d) => /(?<![\w-])infinite(?![\w-])/.test(d.value));
    expect(loops.length).toBeGreaterThan(0);
    for (const d of loops) expect(noPreference(d), where(d)).toBe(true);
  });

  it('rule 4: scroll-behavior: smooth appears only under no-preference', () => {
    for (const d of all.filter((x) => x.property === 'scroll-behavior' && x.value.includes('smooth'))) {
      expect(noPreference(d), where(d)).toBe(true);
    }
  });

  it('rule 5: print turns off every animation and transition on *, *::before, *::after', () => {
    const print = all.filter((d) => d.context[0] === '@media print' && d.context[1]?.replace(/\s+/g, '') === '*,*::before,*::after');
    expect(print).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ property: 'animation', value: 'none', important: true }),
        expect.objectContaining({ property: 'transition', value: 'none', important: true }),
      ]),
    );
  });

  it('has no .fade-in-photo, no old-photo keyframes and no 0.01ms reduced-motion rule', () => {
    for (const { name, css } of files) {
      expect(css, name).not.toContain('fade-in-photo');
      expect(css, name).not.toContain('old-photo');
      expect(css, name).not.toContain('0.01ms');
    }
  });
});

describe('readDeclarations', () => {
  it('keeps the context of nested at-rules', () => {
    const decls = readDeclarations('@media (x) { @starting-style { .a { opacity: 0; } } } .b{transition:opacity var(--motion-base) !important}');
    expect(decls).toEqual([
      { file: 'inline.css', property: 'opacity', value: '0', important: false, context: ['@media (x)', '@starting-style', '.a'] },
      { file: 'inline.css', property: 'transition', value: 'opacity var(--motion-base)', important: true, context: ['.b'] },
    ]);
  });
});
