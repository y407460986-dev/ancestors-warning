// Step 12 (kickoff/acceptance/12-ease.md; .kiro/specs/ease/): G1 a saved change is based on the latest record,
// G3 the error boundary, and static checks of the sources for G–C, P and M.
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createFamily, addPerson, setMe } from '../core/graph';
import type { Family, Result } from '../core/graph';
import { addRelative, createRecord } from '../core/record';
import type { FamilyRecord } from '../core/record';
import { familyRecordCopy } from '../content/family-record';
import { ViewBoundary, ViewFailed } from './ViewBoundary';
import { createLedger } from './flow';
import { lazyView } from './lazy-view';

const SRC = fileURLToPath(new URL('../', import.meta.url));
const read = (...parts: string[]) => readFileSync(join(SRC, ...parts), 'utf8');

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

function recordWithMe(): FamilyRecord {
  const added = addPerson(createFamily(), 'me', { name: 'Me', sex: 'unknown', living: true });
  if (!added.ok) throw new Error('fixture');
  const family = setMe(added.value, 'me');
  if (!family.ok) throw new Error('fixture');
  return { ...createRecord(), family: family.value };
}

describe('G1: a saved change is always based on the latest record', () => {
  it('keeps both changes of two forms that were opened on the same record', () => {
    const ledger = createLedger(recordWithMe());
    const opened = ledger.current().family; // both forms were opened here
    // Each form hands over an operation, not a record built from `opened`.
    const addSister = (family: Family): Result<Family> =>
      addRelative(family, { anchorId: 'me', relation: 'sibling', id: 'sister', person: { name: 'Sister', sex: 'female', living: true }, placeholderIds: ['p1', 'p2'] });
    const addDaughter = (family: Family): Result<Family> =>
      addRelative(family, { anchorId: 'me', relation: 'child', id: 'daughter', person: { name: 'Daughter', sex: 'female', living: true } });
    const first = ledger.apply(addSister);
    const second = ledger.apply(addDaughter);
    expect(first.ok && second.ok).toBe(true);
    const people = Object.keys(ledger.current().family.people);
    expect(people).toEqual(expect.arrayContaining(['me', 'sister', 'daughter', 'p1', 'p2']));
    // A record built from the stale snapshot would have lost the sister.
    const stale = addDaughter(opened);
    expect(stale.ok && Object.hasOwn(stale.value.people, 'sister')).toBe(false);
    if (second.ok) expect(Object.hasOwn(second.before.family.people, 'sister')).toBe(true);
  });

  it('shows an error to the form that sent the change and changes nothing', () => {
    const ledger = createLedger(recordWithMe());
    const before = ledger.current();
    const result = ledger.apply((family) => addRelative(family, { anchorId: 'nobody', relation: 'child', id: 'x', person: { name: 'X', sex: 'unknown', living: true } }));
    expect(result.ok).toBe(false);
    expect(ledger.current()).toBe(before);
  });

  it('is wired the same way in the sources: forms hand over changes, App runs them on the ledger', () => {
    const app = read('App.tsx');
    expect(app).toMatch(/ledger\.apply\(change\)/);
    expect(app).toMatch(/persist\(after\)/);
    expect(app).toMatch(/show\(ledger\.current\(\)\)/);
    expect(app).toMatch(/const result = change\(before\)/);
    for (const name of ['AddRelativeForm', 'PersonCard', 'StartForm', 'ConnectForm', 'EditPersonForm', 'ConditionForm', 'CertificateReview']) {
      let text = '';
      try {
        text = read('ui', `${name}.tsx`);
      } catch {
        continue;
      }
      expect(text, name).not.toMatch(/\.\.\.record, family/);
      expect(text, name).not.toMatch(/storeRecord|onCommit/);
    }
    expect(read('ui', 'CertificateReview.tsx')).toMatch(/applyCertificate\(latest, plan\)/);
  });
});

describe('G3: no white page', () => {
  it('shows the message and a Reload button, as markup', () => {
    const html = renderToStaticMarkup(createElement(ViewFailed));
    expect(html).toContain(familyRecordCopy.status.viewFailed);
    expect(html).toContain(`>${familyRecordCopy.status.reload}</button>`);
    expect(html).toContain('role="alert"');
  });

  it('renders its children until one throws, and then only the message', () => {
    expect(renderToStaticMarkup(createElement(ViewBoundary, null, createElement('p', null, 'fine')))).toBe('<p>fine</p>');
    const state = ViewBoundary.getDerivedStateFromError();
    expect(state).toEqual({ failed: true });
    const failed = new ViewBoundary({ children: createElement('p', null, 'broken') });
    failed.state = state;
    expect(renderToStaticMarkup(failed.render() as never)).toContain(familyRecordCopy.status.viewFailed);
  });

  it('tries a chunk that failed to load again on the next visit', async () => {
    let attempts = 0;
    const view = lazyView<object>(() => {
      attempts++;
      return attempts === 1 ? Promise.reject(new Error('404')) : Promise.resolve(() => null);
    });
    await expect(view.load()).rejects.toThrow('404');
    await expect(view.load()).resolves.toBeTypeOf('function');
    expect(attempts).toBe(2);
  });

  it('puts a boundary around every view and keeps Your data in its own', () => {
    const app = read('App.tsx');
    expect(app).toContain('<ViewBoundary key="questions">');
    for (const [name, view] of [['tree', 'treeView'], ['elders', 'eldersView'], ['letters', 'lettersView'], ['record', 'recordView']]) {
      expect(app).toContain(`<ViewBoundary key="${name}" onError={${view}.retry}>`);
    }
    expect(app).toMatch(/<ViewBoundary>\s*<DataPanel/);
  });
});

describe('the rest of G–C, P and M, in the sources', () => {
  it('N1, N3: addresses, Back and Forward, unsaved work', () => {
    const app = read('App.tsx');
    expect(app).toMatch(/addEventListener\('popstate'/);
    expect(app).toMatch(/addEventListener\('beforeunload'/);
    expect(app).toMatch(/scrollRestoration = 'manual'/);
    expect(app).toMatch(/<div hidden=\{view !== 'family'\}>/); // My family stays mounted
  });

  it('B1: Undo and Ctrl/⌘+Z', () => {
    const app = read('App.tsx');
    expect(app).toMatch(/afterCommit\(before\)/);
    expect(app).toMatch(/pressUndo\(entry, current\)/);
    expect(app).toMatch(/event\.ctrlKey \|\| event\.metaKey/);
  });

  it('P3: the renderer starts after the first paint and uses parallel compile', () => {
    const renderer = read('ui', 'haunt', 'renderer.ts');
    expect(renderer).toMatch(/KHR_parallel_shader_compile/);
    expect(renderer).toMatch(/COMPLETION_STATUS_KHR/);
    expect(renderer).toMatch(/'pending'/);
  });

  it('P4: the hidden flame stays painted (0.01)', () => {
    expect(read('index.css')).toMatch(/\.haunt-flame \{[^}]*opacity: 0\.01;/);
    expect(read('ui', 'haunt', 'stage.ts')).toMatch(/FLAME_HIDDEN = 0\.01/);
  });

  it('P5: watchersOf skips R0', () => {
    expect(read('ui', 'haunt', 'scene.ts')).toMatch(/finding\.ruleId === 'R0'/);
  });

  it('M5: the large press token is 0.99 with motion and unset under reduced motion', () => {
    const css = read('motion.css');
    expect(css).toMatch(/@media \(prefers-reduced-motion: no-preference\) \{\s*:root \{\s*--motion-press-scale-large: 0\.99;/);
    expect(css).toMatch(/var\(--motion-press-scale-large, 1\)/);
    expect(css).toMatch(/0 0 12px 2px var\(--warning\)/);
    expect(css).toMatch(/\.site-nav \.nav-pill \{\s*view-transition-name: nav-current;/);
  });

  it('K6: only the allowed folders gained files', () => {
    const files = sources(SRC).map((path) => relative(SRC, path).replaceAll('\\', '/'));
    for (const name of files) expect(name, name).toMatch(/^(core|data|demo|ocr|storage|content|ui)\/|^(App|main)\.tsx$/);
  });
});
