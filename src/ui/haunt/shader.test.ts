// R shader.ts and Property 7: the WebGL program only lights baked bytes.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { FRAGMENT, VERTEX } from './shader';

/** The program without its comments. */
const code = FRAGMENT.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

describe('the WebGL program', () => {
  it('has exactly one loop, of at most 8 steps', () => {
    const loops = [...code.matchAll(/\bfor\s*\(([^)]*)\)/g)];
    expect(loops).toHaveLength(1);
    const header = loops[0]?.[1] ?? '';
    const start = Number(/int\s+\w+\s*=\s*(\d+)/.exec(header)?.[1]);
    const bound = /<\s*=\s*(\d+)/.exec(header) ? Number(/<\s*=\s*(\d+)/.exec(header)?.[1]) : Number(/<\s*(\d+)/.exec(header)?.[1]) - 1;
    expect(bound - start + 1).toBeLessThanOrEqual(8);
    expect(bound - start + 1).toBe(6);
    expect(code).not.toMatch(/\bwhile\b/);
  });

  it('uses no pow and no noise function, and has one sampler line', () => {
    expect(code).not.toMatch(/\bpow\s*\(/);
    expect(code).not.toMatch(/noise|fbm|hash/i);
    expect(code.split('\n').filter((line) => /uniform\s+sampler2D/.test(line))).toHaveLength(1);
    expect(code).toMatch(/uniform sampler2D uFrom, uTo;/);
  });

  it('declares every uniform the renderer sets', () => {
    for (const name of ['uMix', 'uAspect', 'uScale', 'uCenter', 'uLight', 'uLit', 'uAmbient', 'uOpen', 'uGaze', 'uTone', 'uDay', 'uOval', 'uRim', 'uGrain', 'uCeiling']) {
      expect(code, name).toMatch(new RegExp(`uniform\\s+\\w+\\s+${name};`));
    }
    const renderer = readFileSync(fileURLToPath(new URL('./renderer.ts', import.meta.url)), 'utf8');
    for (const used of renderer.matchAll(/'(u[A-Z]\w*)'/g)) expect(code, used[1]).toContain(used[1] as string);
  });

  it('lights like shade.ts: fall-off, 6-step shadow, light from below, the dark behind, the tones', () => {
    expect(code).toContain('1.0 / (1.0 + 0.34 * d * d)');
    expect(code).toContain('0.075 * float(k)');
    expect(code).toContain('vec3(0.0, -0.9216, 0.3871)');
    expect(code).toContain('(0.1 + 0.9 * s) * fall * 1.75');
    expect(code).toContain('uLit * fall * p * 1.1 + uDay * 0.34');
    expect(code).toContain('1.0 - exp(-1.55 * lum)');
    // Step 13 F1: the old plate, as shade.ts's plateTone, and the tarnish ring of a silver picture (at most +0.12).
    expect(code).toContain('k = 0.07 + 0.86 * mix(k, sqrt(max(k, 0.0)), 0.5);');
    expect(code).toContain('c += tarnish * ring * 0.14;');
    expect(code).toContain('vec3(0.83, 0.92, 0.94)');
    expect(code).toContain('vec3(1.0, 0.84, 0.62)');
    expect(code).toContain('vec3(1.0, 0.83, 0.58), 1.15 * lum');
    expect(code).toContain('(h0 - 0.25) * 0.34');
    expect(code).toContain('uGaze * vec2(0.052, 0.03)');
  });

  it('has a vertex shader with one attribute for the full-picture quad', () => {
    expect(VERTEX).toMatch(/attribute vec2 aPosition;/);
    expect(VERTEX).toMatch(/varying vec2 vUv;/);
    expect(FRAGMENT).toMatch(/varying vec2 vUv;/);
  });
});
