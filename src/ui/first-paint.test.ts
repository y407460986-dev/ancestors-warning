// Step 12b Q3: the header's scene canvas joins after the first contentful paint; the header waits unseen only when the
// header hint says people may be recorded; the hint is one yes/no. Measured in a real browser (design.md,
// Verification); here the pieces that can be checked without one.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HEADER_HINT_KEY, readHeaderHint, writeHeaderHint } from './header-hint';
import type { HintStorage } from './header-hint';
import { CoveredFace } from './haunt/CoveredFace';
import { afterFirstContentfulPaint } from './haunt/first-paint';

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');

function memory(): HintStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

describe('Q3: the header hint is one yes/no', () => {
  it('says yes only after people were shown, and nothing else is kept', () => {
    const storage = memory();
    expect(readHeaderHint(() => storage)).toBe(false);
    writeHeaderHint(() => storage, true);
    expect([...storage.data]).toEqual([[HEADER_HINT_KEY, '1']]);
    expect(readHeaderHint(() => storage)).toBe(true);
    writeHeaderHint(() => storage, false);
    expect(storage.data.size).toBe(0);
    expect(readHeaderHint(() => storage)).toBe(false);
  });

  it('is "no" when the storage cannot be used, and never throws', () => {
    const broken = () => {
      throw new Error('blocked');
    };
    expect(readHeaderHint(broken)).toBe(false);
    expect(() => writeHeaderHint(broken, true)).not.toThrow();
    const odd = memory();
    odd.data.set(HEADER_HINT_KEY, 'yes');
    expect(readHeaderHint(() => odd)).toBe(false);
  });
});

describe('Q3: afterFirstContentfulPaint', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('runs at once when the paint has happened, or when there is no way to know', () => {
    const then = vi.fn();
    vi.stubGlobal('performance', { getEntriesByName: () => [{ name: 'first-contentful-paint' }] });
    afterFirstContentfulPaint(then);
    expect(then).toHaveBeenCalledTimes(1);
    vi.stubGlobal('PerformanceObserver', undefined);
    afterFirstContentfulPaint(then);
    expect(then).toHaveBeenCalledTimes(2);
  });

  it('waits for the paint entry, once, and can be cancelled', () => {
    let report = null as ((list: { getEntries: () => Array<{ name: string }> }) => void) | null;
    class FakeObserver {
      constructor(callback: typeof report) {
        report = callback;
      }
      observe() {}
      disconnect() {}
    }
    vi.useFakeTimers();
    vi.stubGlobal('performance', { getEntriesByName: () => [] });
    vi.stubGlobal('PerformanceObserver', FakeObserver);
    const then = vi.fn();
    afterFirstContentfulPaint(then);
    report?.({ getEntries: () => [{ name: 'first-paint' }] });
    expect(then).not.toHaveBeenCalled();
    report?.({ getEntries: () => [{ name: 'first-contentful-paint' }] });
    report?.({ getEntries: () => [{ name: 'first-contentful-paint' }] });
    vi.advanceTimersByTime(5000);
    expect(then).toHaveBeenCalledTimes(1);

    const cancelled = vi.fn();
    const cancel = afterFirstContentfulPaint(cancelled);
    cancel();
    report?.({ getEntries: () => [{ name: 'first-contentful-paint' }] });
    vi.advanceTimersByTime(5000);
    expect(cancelled).not.toHaveBeenCalled();
  });

  it('gives up waiting after 3 s (a page opened in a background tab)', () => {
    class SilentObserver {
      observe() {}
      disconnect() {}
    }
    vi.useFakeTimers();
    vi.stubGlobal('performance', { getEntriesByName: () => [] });
    vi.stubGlobal('PerformanceObserver', SilentObserver);
    const then = vi.fn();
    afterFirstContentfulPaint(then);
    vi.advanceTimersByTime(2999);
    expect(then).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(then).toHaveBeenCalledTimes(1);
  });
});

describe('Q3: in the sources', () => {
  it('the scene keeps its box from the first frame, and its canvas joins after the first contentful paint', () => {
    vi.stubGlobal('performance', { getEntriesByName: () => [] });
    try {
      const html = renderToStaticMarkup(createElement(CoveredFace, { tall: true }));
      expect(html).toBe('<div class="haunt haunt-scene" data-tall="" aria-hidden="true"><div class="haunt-scene-fade"></div></div>');
    } finally {
      vi.unstubAllGlobals();
    }
    expect(read('./haunt/CoveredFace.tsx')).toMatch(/\{painted && <canvas ref=\{canvas\}/);
  });

  it('the header waits unseen only while the record loads and the hint says people may be recorded', () => {
    const app = read('../App.tsx');
    expect(app).toMatch(/const \[mayHavePeople\] = useState\(\(\) => readHeaderHint\(browserHintStorage\)\)/);
    expect(app).toMatch(/const headerWaits = store\.load === 'loading' && mayHavePeople;/);
    expect(app).toMatch(/data-loading=\{headerWaits \? '' : undefined\}/);
    // The hint is written from the record shown, once it has loaded, and is never read again.
    expect(app).toMatch(/if \(ready\) writeHeaderHint\(browserHintStorage, hasPeople\)/);
    expect(app.match(/readHeaderHint\(/g)).toHaveLength(1);
    // The example banner restored on arrival has no entrance (no layout shift on a returning visit).
    expect(app).toMatch(/<Disclosure open=\{fictional\} appear=\{false\}>/);
  });

  it('the scrollbar keeps its room on screen, and views load where they will stand', () => {
    expect(read('../index.css')).toMatch(/@media screen \{[^@]*html \{\s*scrollbar-gutter: stable;/);
    const app = read('../App.tsx');
    expect(app).toMatch(/\$\{reader \? 'mt-10' : 'mt-8'\}/);
  });

  it('the hint holds no names and no counts', () => {
    const hint = read('./header-hint.ts');
    expect(hint).toMatch(/setItem\(HEADER_HINT_KEY, '1'\)/);
    expect(hint.match(/\.setItem\(/g)).toHaveLength(1);
  });
});
