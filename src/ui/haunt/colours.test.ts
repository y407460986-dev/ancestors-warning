// Step 11 L: the night and day colours of src/index.css are exactly the contract's and readable in both lamps, also
// under the blackout's veil (E5).
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { contrast, luminance } from './contrast';
import { VEIL_MAX } from './scene';

const SRC = fileURLToPath(new URL('../../', import.meta.url));
const css = readFileSync(join(SRC, 'index.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** The custom properties of the first top-level rule with exactly this selector. */
function tokens(selector: string): Record<string, string> {
  const start = css.search(new RegExp(`(^|\\n)${selector.replace(/[[\]()'.*]/g, '\\$&')}\\s*\\{`));
  expect(start, selector).toBeGreaterThanOrEqual(0);
  const open = css.indexOf('{', start);
  const body = css.slice(open + 1, css.indexOf('}', open));
  return Object.fromEntries([...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1] as string, (m[2] as string).trim()]));
}

const NIGHT: Record<string, string> = {
  '--page': '#0b090a',
  '--card': '#191214',
  '--ink': '#efe4d3',
  '--ink-soft': '#bfb09b',
  '--rule': '#7d6a4f',
  '--warning': '#f0a596',
  '--warning-soft': '#3a1a17',
  '--ghost': '#a5c6d3',
  '--ghost-soft': '#17262c',
  '--focus': '#ffcf87',
  '--group-heart': '#e79bb1',
  '--group-cancer': '#c3a8eb',
  '--group-diabetes': '#e3bd5f',
  '--group-not-inherited': '#9fcf9f',
  '--group-other': '#c9bfb2',
  '--brass': '#a9803f',
  '--wood': '#2a1d12',
};

const DAY: Record<string, string> = {
  '--page': '#dcd8d1',
  '--card': '#ebe8e2',
  '--ink': '#211912',
  '--ink-soft': '#4f4338',
  '--rule': '#7c6c57',
  '--warning': '#8a2a24',
  '--warning-soft': '#efdcd5',
  '--ghost': '#2c5263',
  '--ghost-soft': '#d0dde2',
  '--focus': '#1f4f63',
  '--group-heart': '#8a2846',
  '--group-cancer': '#5b3f86',
  '--group-diabetes': '#7a560c',
  '--group-not-inherited': '#35603f',
  '--group-other': '#5f564d',
  '--brass': '#7d5c17',
  '--wood': '#4a3524',
};

const TEXT = ['ink', 'ink-soft', 'warning', 'ghost'];
const GROUPS = ['group-heart', 'group-cancer', 'group-diabetes', 'group-not-inherited', 'group-other'];

/** The contract's pairs: [foreground, background, minimum]. */
const PAIRS: Array<[string, string, number]> = [
  ...TEXT.flatMap((fg): Array<[string, string, number]> => [
    [fg, 'page', 4.5],
    [fg, 'card', 4.5],
  ]),
  ['ink', 'ghost-soft', 4.5],
  ['ink-soft', 'ghost-soft', 4.5],
  ['warning', 'warning-soft', 4.5],
  ['page', 'ink', 4.5],
  ...GROUPS.map((g): [string, string, number] => [g, 'card', 4.5]),
  ['rule', 'page', 3],
  ['rule', 'card', 3],
  ['focus', 'page', 3],
  ['focus', 'card', 3],
];

describe('the colours of L', () => {
  it('are exactly the night tokens in :root and the day tokens in :root[data-lamp=day]', () => {
    const night = tokens(':root');
    const day = tokens(":root[data-lamp='day']");
    for (const [name, value] of Object.entries(NIGHT)) expect(night[name], name).toBe(value);
    for (const [name, value] of Object.entries(DAY)) expect(day[name], name).toBe(value);
  });

  it('set color-scheme dark at night and light by day', () => {
    const block = (selector: string) => {
      const start = css.indexOf(`${selector} {`);
      return css.slice(start, css.indexOf('}', start));
    };
    expect(block('\n:root')).toMatch(/color-scheme:\s*dark;/);
    expect(block(":root[data-lamp='day']")).toMatch(/color-scheme:\s*light;/);
  });

  it('have no colour-scheme media query left in any CSS file', () => {
    const files = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith('.css') ? [join(dir, e.name)] : [],
      );
    for (const file of files(SRC)) expect(readFileSync(file, 'utf8'), file).not.toMatch(/prefers-color-scheme/);
  });

  for (const [lamp, theme] of [
    ['night', NIGHT],
    ['day', DAY],
  ] as const) {
    it(`meet the contrast rules in the ${lamp}`, () => {
      for (const [fg, bg, min] of PAIRS) {
        const ratio = contrast(luminance(theme[`--${fg}`] as string), luminance(theme[`--${bg}`] as string));
        expect(ratio, `${lamp}: ${fg} on ${bg} = ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(min);
      }
    });
  }

  it('keep every text pair at 4.5:1 under the blackout veil, which dims by at most 45 % (E5)', () => {
    expect(VEIL_MAX).toBeLessThanOrEqual(0.45);
    // the light that is left of the brightest colour (white) under the veil
    expect(luminance('#ffffff', VEIL_MAX)).toBeGreaterThanOrEqual(0.55);
    for (const [fg, bg, min] of PAIRS) {
      if (min < 4.5) continue;
      const ratio = contrast(luminance(NIGHT[`--${fg}`] as string, VEIL_MAX), luminance(NIGHT[`--${bg}`] as string, VEIL_MAX));
      expect(ratio, `veiled: ${fg} on ${bg} = ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('define the frame colours as Tailwind colours too', () => {
    expect(css).toMatch(/--color-brass:\s*var\(--brass\)/);
    expect(css).toMatch(/--color-wood:\s*var\(--wood\)/);
  });
});

describe('the heading font (F)', () => {
  it('is declared twice from this site, preloaded, and leads the display stack', () => {
    const faces = [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map((m) => m[1] as string);
    expect(faces).toHaveLength(2);
    for (const face of faces) {
      expect(face).toMatch(/font-family:\s*'IM Fell English'/);
      expect(face).toMatch(/font-weight:\s*400/);
      expect(face).toMatch(/font-display:\s*swap/);
      expect(face).toMatch(/src:\s*url\('\/fonts\/im-fell-english\/IMFeEN(rm|it)28P\.ttf'\)\s*format\('truetype'\)/);
    }
    expect(faces.map((f) => /font-style:\s*(\w+)/.exec(f)?.[1]).sort()).toEqual(['italic', 'normal']);
    expect(css).toMatch(/--font-display:\s*'IM Fell English',\s*'Iowan Old Style'/);
    expect(css).toMatch(/html\s*\{[^}]*font-variant-numeric:\s*lining-nums/);
    const html = readFileSync(join(SRC, '..', 'index.html'), 'utf8');
    expect(html).toMatch(/<link rel="preload" href="\/fonts\/im-fell-english\/IMFeENrm28P\.ttf" as="font" type="font\/ttf" crossorigin \/>/);
  });

  it('is used only by headings and names, never by buttons or labels', () => {
    const classes = readFileSync(join(SRC, 'ui', 'ui-classes.ts'), 'utf8');
    expect(classes).not.toMatch(/font-display/);
    const app = readFileSync(join(SRC, 'App.tsx'), 'utf8');
    const nav = /const navButton =[\s\S]*?;/.exec(app)?.[0] ?? '';
    expect(nav).not.toBe('');
    expect(nav).not.toMatch(/font-display/);
  });
});
