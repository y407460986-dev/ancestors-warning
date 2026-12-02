// Step 13 review fixes.
// 1. W: a read that has finished rising drops its animations, so they do not run again when the reader comes back into
//    view (a hidden view restarts its CSS animations: the boxes and the cause's modern words would be hidden again for
//    seconds). The cause's notes keep the same wrapper with or without the pen, so putting the pen away does not open
//    them again. A waiting input shows its text to someone typing in it.
// 2. A6: the desk's "Read this certificate" never pushes out a read that is not saved.
// 4. A: the desk is built once its canvas is mounted (day, then night); a lost context falls back at once; draws only
//    in view; a build that stops halfway deletes what it made and lets the picture go.
// 3. T: threads only from illnesses that may come down a family (`sendsThread`, in reading-room.test.ts); my ring only
//    when a thread reaches me; the threads stay mounted while the cards are measured again (no replay, T2).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { FieldSuggestion } from '../../core/certificate/types';
import { FieldCard } from '../FieldCard';

const field = {
  key: 'causeOfDeath',
  text: 'Phthisis',
  score: 0.9,
  lineIndexes: [0],
  needsReview: false,
  source: 'ocr',
} as unknown as FieldSuggestion;

function card(penAt: number | null): string {
  const none = () => undefined;
  return renderToStaticMarkup(
    createElement(FieldCard, {
      field,
      index: 0,
      selected: false,
      drawing: false,
      busy: false,
      disabled: false,
      rereadFailed: false,
      toCheck: false,
      penAt,
      onSelect: none,
      onType: none,
      onToggleDraw: none,
      onLooksRight: none,
    }),
  );
}

describe('a settled rise (W)', () => {
  it('the pen is only a class and a delay on the same wrapper', () => {
    const writing = card(1200);
    const done = card(null);
    expect(writing).toContain('class="pen-write"');
    expect(writing).toContain('--pen-at:1200ms');
    expect(done).not.toContain('pen-write');
    const bare = (html: string) => html.replace(/ class="pen-write"/, '').replace(/ style="--pen-at:\d+ms"/, '');
    expect(bare(writing)).toBe(done);
  });

  it('the reader drops the rise from the image and the cards once it has settled', () => {
    const code = readFileSync(fileURLToPath(new URL('../CertificateReader.tsx', import.meta.url)), 'utf8');
    expect(code).toMatch(/settled: true/);
    expect(code).toMatch(/rise=\{rise !== null && !rise\.settled \? rise : null\}/);
    expect(code).toMatch(/penAt=\{rise !== null && !rise\.settled &&/);
  });

  it('a waiting input shows its text as soon as someone is typing in it', () => {
    const css = readFileSync(fileURLToPath(new URL('../../index.css', import.meta.url)), 'utf8');
    const rules = [...css.matchAll(/([^{}]*word-awaiting[^{}]*)\{([^}]*)\}/g)].map(([, selector, body]) => [selector.trim(), body]);
    expect(rules.length).toBeGreaterThan(0);
    for (const [selector, body] of rules) {
      if (/transparent/.test(body ?? '')) expect(selector).toMatch(/:not\(:focus\)/);
    }
  });

  it('print shows every value and no word in flight', () => {
    const css = readFileSync(fileURLToPath(new URL('../../index.css', import.meta.url)), 'utf8');
    expect(css).toMatch(/@media screen \{\s*\.word-awaiting:not\(:focus\) \{\s*color: transparent;\s*\}\s*\}/);
    expect(css.match(/word-awaiting/g)).toHaveLength(1);
    expect(css).toMatch(/@media print \{\s*\.flight-layer \{\s*display: none;\s*\}\s*\}/);
  });

  it('a detail that cannot be followed shows its text once the certificate is in view, not when the scan reaches it', () => {
    const reader = readFileSync(fileURLToPath(new URL('../CertificateReader.tsx', import.meta.url)), 'utf8');
    const arrive = reader.slice(reader.indexOf('const arrive = () => {'), reader.indexOf('// W1: the certificate comes into view first'));
    expect(arrive).toMatch(/for \(const key of current\.awaiting\) if \(flightOf\(key\) === null\) show\(key\);/);
    // A detail already shown never flies over its own text.
    expect(reader).toMatch(/const launch = \(key: FieldKey\) => \{\s*if \(!waiting\.has\(key\)\) return;/);
  });

  it('scrolls to the certificate once the progress panel above it has closed, and times the rise from its arrival', () => {
    const reader = readFileSync(fileURLToPath(new URL('../CertificateReader.tsx', import.meta.url)), 'utf8');
    const css = readFileSync(fileURLToPath(new URL('../../motion.css', import.meta.url)), 'utf8');
    expect(reader).toMatch(/const SCROLL_AFTER = MOTION\.exit;/);
    // The panel is a Disclosure, which closes in --motion-exit.
    expect(reader).toMatch(/<Disclosure open=\{busyPage\}>/);
    // Review fix (round 2): the rise starts when the scroll has ended, not at a fixed time a busy page overran.
    expect(reader).toMatch(/window\.addEventListener\('scrollend', arrive\);\s*figure\.scrollIntoView\(\{ block: 'start', behavior: scrollBehavior\(\) \}\);/);
    // Nothing to scroll is decided before scrolling, not by watching the scroll (a smooth scroll starts late on a busy
    // page: a check two frames later started the rise before it).
    expect(reader).toMatch(/if \(Math\.abs\(target - window\.scrollY\) < 2\) return arrive\(\);/);
    expect(reader).not.toMatch(/window\.scrollY === before/);
    expect(reader).toMatch(/\}, SCROLL_AFTER\),\s*\);\s*timers\.push\(window\.setTimeout\(arrive, ARRIVE_BY\)\);/);
    const arrive = reader.slice(reader.indexOf('const arrive = () => {'), reader.indexOf('// W1: the certificate comes into view first'));
    expect(arrive).toMatch(/timers\.push\(window\.setTimeout\(\(\) => launch\(key\), current\.at\[key\] \?\? 0\)\)/);
    // Its CSS waits too: paused until the certificate has arrived.
    expect(reader).toMatch(/data-rise=\{rise !== null && !rise\.settled && !rise\.arrived \? 'waiting' : undefined\}/);
    for (const part of ['.rise-scan', '.cert-field-box.rise-box', '.rise-glow', '.pen-write::after']) expect(css).toContain(`[data-rise='waiting'] ${part}`);
    expect(css).toMatch(/\[data-rise='waiting'\] \.pen-write::after \{\s*animation-play-state: paused;/);
    // No scroll is scheduled from the read itself any more.
    const readPage = reader.slice(reader.indexOf('const readPage = useCallback('), reader.indexOf('const landed = useCallback('));
    expect(readPage).not.toMatch(/scrollIntoView/);
  });

  it('nothing flies over another view or under reduced motion: the rise stops, shows every detail and is settled', () => {
    const reader = readFileSync(fileURLToPath(new URL('../CertificateReader.tsx', import.meta.url)), 'utf8');
    const app = readFileSync(fileURLToPath(new URL('../../App.tsx', import.meta.url)), 'utf8');
    expect(reader).toMatch(/if \(current === null \|\| current\.awaiting\.size === 0 \|\| !shown\) return;/);
    expect(reader).toMatch(/\}, \[riseKey, shown\]\);/);
    expect(reader).toMatch(/const halt = \(\) => \{[\s\S]{0,500}awaiting: new Set\(\), settled: true/);
    expect(reader).toMatch(/if \(reduce\?\.matches === true\) halt\(\);/);
    expect(app).toMatch(/shown=\{view === 'reader'\}/);
  });

  it('a sample that fails to load does not touch a read started meanwhile, and Try again loads it again', () => {
    const reader = readFileSync(fileURLToPath(new URL('../CertificateReader.tsx', import.meta.url)), 'utf8');
    expect(reader).toMatch(/\.catch\(\(\) => \{[\s\S]{0,200}if \(run !== runRef\.current\) return;[\s\S]{0,200}retry: \(\) => \{\s*setStatus\(\{ kind: 'idle' \}\);\s*attempt\(\);/);
  });
});

describe("the desk's certificate and unsaved work (A6)", () => {
  const reader = readFileSync(fileURLToPath(new URL('../CertificateReader.tsx', import.meta.url)), 'utf8');
  const app = readFileSync(fileURLToPath(new URL('../../App.tsx', import.meta.url)), 'utf8');

  it('the reader reads the sample only when nothing unsaved is there, before and after loading it', () => {
    const effect = reader.slice(reader.indexOf('const sampleRead'), reader.indexOf('/** N2: stops this read'));
    expect(effect).toMatch(/if \(!free\(\)\) return;\s*const run = runRef\.current;\s*loadSamples\(\)/);
    expect(effect).toMatch(/if \(run !== runRef\.current \|\| !free\(\)\) return;\s*await readPage\(/);
    // "Unsaved" is the same thing the page warns about before closing.
    expect(reader).toMatch(/const unsaved = busyPage \|\| finished \|\| \(hasPrevious && previousRef\.current\?\.added === false\);\s*useUnsaved\(unsaved\);/);
  });

  it('the desk shows its button only while the reader holds nothing unsaved (not the nav dot: it clears on a visit)', () => {
    expect(app).toMatch(/\{!readerUnsaved && \(\s*<button[^>]*onClick=\{readDeskCertificate\}/);
    expect(app).toMatch(/onUnsaved=\{setReaderUnsaved\}/);
    expect(reader).toMatch(/useEffect\(\(\) => \{\s*unsavedReport\.current\?\.\(unsaved\);\s*\}, \[unsaved\]\);/);
    // A reader that goes away (erase everything starts a new one) holds nothing.
    expect(reader).toMatch(/useEffect\(\(\) => \(\) => unsavedReport\.current\?\.\(false\), \[\]\);/);
  });
});

describe('the threads in the tree (T2, T5)', () => {
  const tree = readFileSync(fileURLToPath(new URL('../FamilyTreeView.tsx', import.meta.url)), 'utf8');

  it('chooses relatives with sendsThread, not with the groups of the chips', () => {
    expect(tree).toMatch(/treeIds\.filter\(\(id\) => sendsThread\(personOf\(id\), threadGroup\)\)/);
  });

  it('lights my ring from the routes that reach me', () => {
    expect(tree).toMatch(/data-threads=\{routes\.length > 0 \? threadKey : undefined\}/);
    expect(tree).toMatch(/<TreeThreads key=\{threadKey\} geometry=\{geometry\} routes=\{routes\}/);
  });

  it('keeps the threads mounted while the cards are measured again', () => {
    expect(tree).not.toMatch(/cardHeight !== null && <TreeThreads/);
  });
});

describe('the desk (A3, A4)', () => {
  const component = readFileSync(fileURLToPath(new URL('./ReadingDesk.tsx', import.meta.url)), 'utf8');
  const desk = readFileSync(fileURLToPath(new URL('./desk.ts', import.meta.url)), 'utf8');

  it('is built once its canvas is mounted, so switching day to night lights it', () => {
    expect(component).toMatch(/const \[target, setTarget\] = useState<HTMLCanvasElement \| null>\(null\);/);
    expect(component).toMatch(/if \(!painted \|\| target === null\) return;/);
    expect(component).toMatch(/\}, \[painted, lamp, target\]\);/);
    expect(component).not.toMatch(/canvas\.current/);
  });

  it('falls back as soon as the context is lost', () => {
    expect(component).toMatch(/const onLost = \(\) => fail\(\);/);
    expect(component).toMatch(/target\.addEventListener\("webglcontextlost", onLost\)/);
    expect(component).toMatch(/target\.removeEventListener\("webglcontextlost", onLost\)/);
  });

  it('draws for a resize only in view, and again when it comes back into view with reduced motion', () => {
    expect(component).toMatch(/if \(!running && visible && !document\.hidden\) draw\(/);
    expect(component).toMatch(/else if \(reduce\.matches\) draw\(performance\.now\(\)\);/);
  });

  it('a build that stops deletes what it made and lets the picture go, without losing a shared context', () => {
    expect(desk).toMatch(/\} catch \(error\) \{\s*canvas\.removeEventListener\('webglcontextlost', onLost\);\s*for \(const undo of made\) undo\(\);\s*throw error;\s*\} finally \{\s*picture\.close\(\);/);
    for (const name of ['bake', 'light', 'quad', 'vao', 'colour', 'relief']) expect(desk, name).toMatch(new RegExp(`made\\.push\\([^;]*\\b${name}\\b`));
    expect(desk).not.toMatch(/loseContext/);
    // Without WebGL 2 the picture is let go too.
    expect(desk).toMatch(/if \(gl === null\) \{\s*picture\.close\(\);\s*throw new Error\('no webgl2'\);/);
    expect(component).toMatch(/if \(cancelled\) \{\s*bitmap\.close\(\);/);
  });
});
