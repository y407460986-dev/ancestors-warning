// Step 12b Q2: every history entry the app writes goes through one function that also records the entry as shown,
// so Back after saving a certificate shows the tree's entry as the tree, and the scroll handler can never write a
// state whose view differs from the entry's address.
import fc from 'fast-check';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createAddressBook, readAddress } from './address';
import type { AddressState, HistoryLike } from './address';
import { hashOfView, viewOfHash } from './flow';
import type { View } from './flow';

/** A browser history in memory: entries with a state and an address, and Back / Forward. */
class FakeHistory implements HistoryLike {
  entries: Array<{ state: unknown; hash: string }> = [{ state: null, hash: '' }];
  index = 0;
  scroll = 0;
  get state(): unknown {
    return this.entries[this.index]?.state ?? null;
  }
  get hash(): string {
    return this.entries[this.index]?.hash ?? '';
  }
  pushState(state: unknown, _unused: string, url?: string | null): void {
    this.entries = [...this.entries.slice(0, this.index + 1), { state: structuredClone(state), hash: url ?? this.hash }];
    this.index++;
  }
  replaceState(state: unknown, _unused: string, url?: string | null): void {
    this.entries[this.index] = { state: structuredClone(state), hash: url ?? this.hash };
  }
  /** Back or Forward: the browser moves, then the app hears `popstate` with the entry's state. */
  go(delta: number): AddressState | null {
    this.index = Math.max(0, Math.min(this.entries.length - 1, this.index + delta));
    return readAddress(this.state);
  }
}

function setup() {
  const history = new FakeHistory();
  const book = createAddressBook({ history: () => history, hash: () => history.hash, scrollY: () => history.scroll });
  return { history, book };
}

/** Every entry the app wrote names the view of its own address. */
function everyEntryFits(history: FakeHistory): void {
  for (const entry of history.entries) {
    const state = readAddress(entry.state);
    if (state !== null) expect(viewOfHash(entry.hash), JSON.stringify(entry)).toBe(state.view);
  }
}

describe('Q2: one function writes every history entry', () => {
  it('after a certificate is saved, Back shows the reader and Forward the tree, each under its own address', () => {
    const { history, book } = setup();
    book.write('replace', { view: 'reader' }); // the reader is open
    history.scroll = 640;
    book.write('push', { view: 'tree' }); // saveCertificate
    expect(book.here()).toEqual({ view: 'tree' });
    // The tree is scrolled to the new person and the scroll rests: it goes into the tree's entry.
    history.scroll = 120;
    book.rememberScroll();
    expect(history.entries).toEqual([
      { state: { view: 'reader', scrollY: 640 }, hash: '#read-a-certificate' },
      { state: { view: 'tree', scrollY: 120 }, hash: '#family-tree' },
    ]);
    const back = history.go(-1);
    expect(back).toEqual({ view: 'reader', scrollY: 640 });
    if (back !== null) book.arrived(back);
    history.scroll = 0;
    book.rememberScroll();
    const forward = history.go(1);
    expect(forward?.view).toBe('tree');
    everyEntryFits(history);
  });

  it('never writes the scroll into an entry whose address shows another view', () => {
    const { history, book } = setup();
    book.write('replace', { view: 'tree' });
    history.pushState({ view: 'tree' }, '', '#family-tree'); // an entry written behind the book's back (the old fault)
    book.arrived({ view: 'reader' }); // the book believes the reader is shown
    const before = structuredClone(history.entries);
    history.scroll = 900;
    book.rememberScroll();
    expect(history.entries).toEqual(before);
  });

  it('keeps the address of a finding when it remembers the scroll', () => {
    const { history, book } = setup();
    book.write('push', { view: 'questions' }, '#finding-R1');
    history.scroll = 300;
    book.rememberScroll();
    expect(history.entries.at(-1)).toEqual({ state: { view: 'questions', scrollY: 300 }, hash: '#finding-R1' });
  });

  it('Property 17: over any writes, scrolls, Back and Forward, every entry shows the view of its address', () => {
    const views: View[] = ['family', 'tree', 'reader', 'questions', 'elders', 'record', 'letters'];
    const step = fc.oneof(
      fc.record({ kind: fc.constant('push' as const), view: fc.constantFrom(...views) }),
      fc.record({ kind: fc.constant('replace' as const), view: fc.constantFrom(...views) }),
      fc.record({ kind: fc.constant('scroll' as const), y: fc.nat({ max: 5000 }) }),
      fc.record({ kind: fc.constant('go' as const), delta: fc.constantFrom(-1, 1) }),
    );
    fc.assert(
      fc.property(fc.array(step, { maxLength: 30 }), (steps) => {
        const { history, book } = setup();
        book.write('replace', { view: 'family' });
        for (const s of steps) {
          if (s.kind === 'push' || s.kind === 'replace') book.write(s.kind, { view: s.view });
          else if (s.kind === 'scroll') {
            history.scroll = s.y;
            book.rememberScroll();
          } else {
            const arrived = history.go(s.delta);
            if (arrived !== null) book.arrived(arrived);
          }
          everyEntryFits(history);
          const shown = book.here();
          if (shown !== null) expect(shown.view).toBe(viewOfHash(history.hash));
        }
      }),
      { numRuns: 200 },
    );
  });

  it('works without a history (a sandboxed page): the view still changes', () => {
    const book = createAddressBook({
      history: () => {
        throw new Error('no history');
      },
      hash: () => hashOfView('family'),
      scrollY: () => 0,
    });
    book.write('push', { view: 'tree' });
    expect(book.here()).toEqual({ view: 'tree' });
  });
});

describe('Q2: the mistake is hard to repeat', () => {
  const SRC = fileURLToPath(new URL('../', import.meta.url));
  function sources(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return sources(path);
      return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
    });
  }

  it('calls pushState and replaceState only inside the address book\'s write', () => {
    for (const path of sources(SRC)) {
      const name = relative(SRC, path).replaceAll('\\', '/');
      const text = readFileSync(path, 'utf8');
      if (name === 'ui/address.ts') continue;
      expect(text, name).not.toMatch(/\b(pushState|replaceState)\(/);
      expect(text, name).not.toMatch(/\bwriteAddress\(/);
    }
    const book = readFileSync(join(SRC, 'ui', 'address.ts'), 'utf8');
    const start = book.indexOf('function write(');
    const end = book.indexOf('\n  }\n', start);
    expect(start).toBeGreaterThan(0);
    const inside = book.slice(start, end);
    const all = [...book.matchAll(/\.(pushState|replaceState)\(/g)].length;
    const within = [...inside.matchAll(/\.(pushState|replaceState)\(/g)].length;
    expect(all).toBe(4);
    expect(within).toBe(all);
  });

  it('is used by App for every entry, including the saved certificate and the scroll', () => {
    const app = readFileSync(join(SRC, 'App.tsx'), 'utf8');
    expect(app).toMatch(/createAddressBook\(/);
    expect(app).toMatch(/function address\([^)]*\) \{\s*book\.write\(how, state, hash\);\s*\}/);
    expect(app).toMatch(/book\.rememberScroll\(\)/);
    expect(app).toMatch(/book\.arrived\(arriving\)/);
    expect(app).not.toMatch(/history\.(pushState|replaceState)/);
    expect(app).not.toMatch(/here\.current/);
  });
});
