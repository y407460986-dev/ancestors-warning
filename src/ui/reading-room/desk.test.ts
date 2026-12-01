// Step 13 A and K: the desk's sources and its fallbacks' markup, and the reading room's rules in the sources.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { hauntingCopy } from '../../content/haunting';
import { DESK_LIGHT, DESK_RELIEF } from './desk-shaders';
import { ReadingDesk } from './ReadingDesk';

const HERE = fileURLToPath(new URL('./', import.meta.url));
const SRC = fileURLToPath(new URL('../../', import.meta.url));
const read = (path: string) => readFileSync(path, 'utf8');

describe('the desk (A)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('by day is the plain certificate, with its words, and no candle hint', () => {
    const html = renderToStaticMarkup(createElement(ReadingDesk, { lamp: 'day' }));
    expect(html).toContain('data-mode="plain"');
    expect(html).toContain(`alt="${hauntingCopy.arrival.alt}"`);
    expect(html).toContain('src="/arrival/1912-kane-1600.jpg"');
    expect(html).not.toContain(hauntingCopy.arrival.hint);
    expect(html).toContain('print:hidden');
  });

  it('at night keeps its box but draws nothing before the first contentful paint', () => {
    vi.stubGlobal('performance', { getEntriesByName: () => [], now: () => 0 });
    const html = renderToStaticMarkup(createElement(ReadingDesk, { lamp: 'night' }));
    expect(html).toContain('data-mode="waiting"');
    expect(html).toContain('class="reading-desk-sheet"');
    expect(html).not.toContain('<canvas');
    expect(html).toContain(hauntingCopy.arrival.hint);
  });

  it('bakes the relief once and only lights it each frame', () => {
    expect(DESK_RELIEF).toMatch(/fbm/);
    expect(DESK_LIGHT).not.toMatch(/heightAt|textureLod/);
    const desk = read(join(HERE, 'desk.ts'));
    expect(desk.match(/program\(gl, DESK_RELIEF\)/g)).toHaveLength(1);
    expect(desk).toMatch(/RELIEF_SCALE = 0\.5/);
    expect(desk).toMatch(/KHR_parallel_shader_compile/);
    expect(desk).toMatch(/MAX_PIXELS = 1\.8e6/);
  });

  it('the canvas is an image with words, never a tab stop', () => {
    const component = read(join(HERE, 'ReadingDesk.tsx'));
    expect(component).toMatch(/<canvas ref=\{setTarget\} role="img" aria-label=\{copy\.alt\} \/>/);
    expect(component).not.toMatch(/tabIndex/);
  });
});

describe('the reading room in the sources (K4)', () => {
  const files = readdirSync(HERE).filter((name) => /\.(ts|tsx)$/.test(name) && !/\.test\.ts$/.test(name));

  it('has no randomness anywhere, and no clock in its pure module', () => {
    for (const name of files) expect(read(join(HERE, name)), name).not.toMatch(/Math\.random/);
    expect(read(join(HERE, 'index.ts'))).not.toMatch(/Date\.now|performance\.now|new Date/);
    expect(read(join(HERE, 'candle.ts'))).not.toMatch(/Date\.now|performance\.now|new Date/);
  });

  it('flies words only through src/ui/motion, with the flight token', () => {
    const flight = read(join(SRC, 'ui', 'motion', 'flight.ts'));
    expect(flight).toMatch(/duration: MOTION\.flight/);
    expect(flight).toMatch(/easing: EASE\.inOut/);
    expect(read(join(SRC, 'ui', 'CertificateReader.tsx'))).toMatch(/flyText\(/);
  });

  it('the desk stands on My family only, in place of the tall cloth', () => {
    const app = read(join(SRC, 'App.tsx'));
    expect(app).toMatch(/const desk = view === 'family' && Object\.keys\(family\.people\)\.length === 0/);
    expect(app).toMatch(/\{desk && <ReadingDesk lamp=\{lamp\} \/>\}/);
  });
});
