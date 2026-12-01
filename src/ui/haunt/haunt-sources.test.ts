// Property 10: the haunted house keeps its promises in the sources (kickoff/acceptance/11-haunting.md, R, C, E, K).
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Person } from '../../core/graph';
import * as haunt from './index';

const SRC = fileURLToPath(new URL('../../', import.meta.url));
const HAUNT = fileURLToPath(new URL('./', import.meta.url));
const read = (path: string) => readFileSync(path, 'utf8');
const withoutComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const PURE = ['heights.ts', 'look.ts', 'bake.ts', 'shade.ts', 'scene.ts', 'lamp.ts', 'shader.ts'];

describe('the pure files (R)', () => {
  it('use no randomness, clock, page, storage or network', () => {
    const forbidden = /Math\.random|\bDate\b|performance\.|setTimeout|setInterval|requestAnimationFrame|\bdocument\b|\bwindow\b|localStorage|sessionStorage|\bfetch\b|XMLHttpRequest|navigator|WebSocket|\bWorker\b|crypto\.|from 'react'/;
    for (const name of PURE) {
      const code = withoutComments(read(join(HAUNT, name)));
      expect(forbidden.exec(code)?.[0] ?? '', name).toBe('');
    }
  });

  it('only look.ts reads a person', () => {
    for (const name of PURE) {
      const code = withoutComments(read(join(HAUNT, name)));
      const readsPerson = /core\/graph|\bPerson\b/.test(code);
      expect(readsPerson, name).toBe(name === 'look.ts');
    }
    const look = withoutComments(read(join(HAUNT, 'look.ts')));
    expect(look).not.toMatch(/\.(name|conditions|birthplace|sourceIds)\b/);
  });

  it('are all exported from index.ts with the React pieces', () => {
    for (const name of [
      'smooth', 'bump', 'hash2', 'noise', 'fbm', 'faceHeight', 'bodyHeight', 'hairHeight', 'clothHeight', 'paperHeight',
      'seedOf', 'portraitKind', 'portraitLook', 'eyesOf', 'EYE_OPENNESS',
      'HEIGHT_SCALE', 'heightAt', 'paleAt', 'bake', 'shade', 'VERTEX', 'FRAGMENT',
      'approach', 'lightIn', 'gazeTo', 'watchersOf', 'faceAmount', 'BLACKOUT', 'blackoutAt', 'needsFrame',
      'LAMP_KEY', 'readLamp', 'writeLamp', 'otherLamp',
      'Portrait', 'CoveredFace', 'PaperFace', 'LampSwitch',
    ]) {
      expect(haunt, name).toHaveProperty(name);
    }
  });
});

describe('one renderer, one worker (C)', () => {
  const all = sources(SRC).map((path) => ({ name: relative(SRC, path).replaceAll('\\', '/'), text: read(path) }));

  it('has one WebGL context for the house, in renderer.ts (and Step 13 A2, the desk, its own in reading-room/desk.ts)', () => {
    const uses = all.flatMap((file) => [...file.text.matchAll(/getContext\(\s*['"](webgl2?|experimental-webgl)['"]/g)].map(() => file.name));
    expect(uses.sort()).toEqual(['ui/haunt/renderer.ts', 'ui/reading-room/desk.ts']);
    expect(read(join(SRC, 'ui', 'reading-room', 'desk.ts'))).toMatch(/preventDefault\(\)[\s\S]*'webglcontextlost'/);
    expect(read(join(HAUNT, 'renderer.ts'))).toMatch(/preserveDrawingBuffer:\s*true/);
    expect(read(join(HAUNT, 'renderer.ts'))).toMatch(/webglcontextlost[\s\S]*preventDefault\(\)/);
  });

  it('bakes in a module worker started the R way', () => {
    expect(read(join(HAUNT, 'bake-client.ts'))).toContain("new Worker(new URL('./bake.worker.ts', import.meta.url), { type: 'module' })");
    // (the OCR has its own worker in src/ocr/; in the house only the bake client starts one)
    const starts = all.filter((file) => file.name.startsWith('ui/') && /new Worker\(/.test(withoutComments(file.text))).map((file) => file.name);
    expect(starts).toEqual(['ui/haunt/bake-client.ts']);
  });

  it('sends nothing over the network from the house', () => {
    for (const file of all.filter((f) => f.name.startsWith('ui/haunt/'))) {
      expect(withoutComments(file.text), file.name).not.toMatch(/\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource/);
    }
  });
});

describe('what must never happen (E) and print', () => {
  it('puts no portrait or scene on the medical pages (E4)', () => {
    for (const name of ['QuestionsPage.tsx', 'FamilyRecordPage.tsx', 'LettersView.tsx', 'GlossaryNotes.tsx', 'DraftNotes.tsx']) {
      const text = read(join(SRC, 'ui', name));
      expect(text, name).not.toMatch(/from '\.\/haunt'|Portrait|CoveredFace|PaperFace/);
    }
    const app = read(join(SRC, 'App.tsx'));
    expect(app).toMatch(/PLAIN_VIEWS[^;]*\['questions', 'record', 'letters'\]/);
    expect(app).toMatch(/haunted && !desk && <CoveredFace/); // Step 13 A1: the desk takes the tall cloth's place
  });

  it('hides every haunt piece in print', () => {
    const css = read(join(SRC, 'index.css'));
    expect(css).toMatch(/@media print\s*\{[\s\S]*\.haunt\s*\{\s*display:\s*none !important;/);
  });

  it('draws the portraits as decoration, at their final size, with the words beside them (E6)', () => {
    const person: Person = { id: 'p', name: 'Fictional Ancestor', sex: 'female', living: false, conditions: [], sourceIds: [] };
    const html = renderToStaticMarkup(createElement(haunt.Portrait, { person, watching: true, size: 'tree' }));
    expect(html).toBe(
      '<span class="haunt haunt-portrait" data-size="tree" data-kind="dead"><canvas aria-hidden="true" class="haunt-canvas" width="150" height="196"></canvas></span>',
    );
    expect(renderToStaticMarkup(createElement(haunt.Portrait, { person: { ...person, placeholder: true }, watching: false, size: 'list' }))).toContain(
      'data-kind="covered"',
    );
    const tree = read(join(SRC, 'ui', 'TreePersonButton.tsx'));
    expect(tree).toMatch(/hauntingCopy\.card\.watching/);
    expect(tree).toMatch(/treeCopy\.tree\.behind/);
    // Step 13 X1: the cards say what the faces say; the tree keeps only the line that the faces are drawings.
    const treeView = read(join(SRC, 'ui', 'FamilyTreeView.tsx'));
    expect(treeView).toMatch(/hauntingCopy\.tree\.drawn/);
    expect(treeView).not.toMatch(/hauntingCopy\.tree\.(watching|covered)/);
  });

  it('wires the places of S', () => {
    const ui = (name: string) => read(join(SRC, 'ui', name));
    expect(ui('PersonCard.tsx')).toMatch(/<Portrait person=\{person\} watching=\{false\} size="list"/);
    expect(ui('ElderQuestionsView.tsx')).toMatch(/<Portrait person=\{card\.person\} watching=\{false\} size="list"/);
    expect(ui('TreePersonButton.tsx')).toMatch(/<Portrait person=\{person\} watching=\{watching\} size="tree" dimmed=\{faded\}/);
    expect(ui('FamilyTreeView.tsx')).toMatch(/watchersOf\(findings, highlight\?\.ids \?\? null\)/);
    expect(ui('FamilyTreeView.tsx')).toMatch(/evaluateRules\(family\)/);
    expect(ui('ProgressPanel.tsx')).toMatch(/<PaperFace amount=\{amount\}/);
    expect(ui('CertificateReader.tsx')).toMatch(/0\.45 \+ 0\.55 \* faceAmount\(FIELD_KEYS\.length, left\.length\)/);
    expect(ui('PersonDetails.tsx')).toMatch(/hauntingCopy\.details\.heading[\s\S]*hauntingCopy\.details\.open/);
    const app = read(join(SRC, 'App.tsx'));
    expect(app).toMatch(/<LampSwitch \/>/);
    expect(app).toMatch(/<HauntLayer \/>/);
    expect(read(join(SRC, 'main.tsx'))).toMatch(/document\.documentElement\.dataset\.lamp = startLamp\(/);
    expect(read(join(SRC, 'main.tsx')).indexOf('dataset.lamp')).toBeLessThan(read(join(SRC, 'main.tsx')).indexOf('createRoot('));
  });

  it('keeps the night dialog backdrop darker', () => {
    const css = read(join(SRC, 'index.css'));
    expect(css).toMatch(/dialog::backdrop\s*\{\s*background-color:\s*rgb\(0 0 0 \/ 0\.78\);/);
  });
});
