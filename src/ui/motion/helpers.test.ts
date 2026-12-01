// Unit tests of the R helpers (kickoff/acceptance/10-motion.md), exactly as specified.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Family, Person } from '../../core/graph';
import {
  DISTANCE,
  EASE,
  MOTION,
  SCALE,
  createPrefetcher,
  freshPeople,
  nextPresence,
  numberDirection,
  prefersReducedMotion,
  runViewTransition,
  scrollBehavior,
  transitionName,
} from './index';
import type { ViewTransitionDocument } from './index';

const globals = globalThis as { matchMedia?: unknown };
const originalMatchMedia = globals.matchMedia;
afterEach(() => {
  if (originalMatchMedia === undefined) delete globals.matchMedia;
  else globals.matchMedia = originalMatchMedia;
});

describe('constants', () => {
  it('equal the contract', () => {
    expect(MOTION).toEqual({
      press: 90, quick: 160, base: 240, exit: 160, tab: 160, page: 280, develop: 700, flash: 900, sweep: 1400, flight: 900,
      delay: 200, stagger: 30, staggerMax: 300,
    });
    expect(EASE).toEqual({
      out: 'cubic-bezier(0.22, 1, 0.36, 1)',
      in: 'cubic-bezier(0.55, 0, 1, 0.45)',
      inOut: 'cubic-bezier(0.65, 0, 0.35, 1)',
      linear: 'linear',
    });
    expect(DISTANCE).toEqual({ rise: 8, shift: 16 });
    expect(SCALE).toEqual({ press: 0.97, zoom: 0.96 });
  });

  it('are frozen', () => {
    for (const value of [MOTION, EASE, DISTANCE, SCALE]) expect(Object.isFrozen(value)).toBe(true);
  });
});

describe('prefersReducedMotion and scrollBehavior', () => {
  it('ask matchMedia for the reduced-motion query', () => {
    const matchMedia = vi.fn(() => ({ matches: true }));
    globals.matchMedia = matchMedia;
    expect(prefersReducedMotion()).toBe(true);
    expect(matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
    expect(scrollBehavior()).toBe('auto');
    globals.matchMedia = () => ({ matches: false });
    expect(prefersReducedMotion()).toBe(false);
    expect(scrollBehavior()).toBe('smooth');
  });

  it('are false and smooth when matchMedia is missing or throws', () => {
    delete globals.matchMedia;
    expect(prefersReducedMotion()).toBe(false);
    expect(scrollBehavior()).toBe('smooth');
    globals.matchMedia = () => {
      throw new Error('no media');
    };
    expect(prefersReducedMotion()).toBe(false);
    globals.matchMedia = 'not a function';
    expect(prefersReducedMotion()).toBe(false);
    globals.matchMedia = () => null;
    expect(prefersReducedMotion()).toBe(false);
  });
});

describe('numberDirection', () => {
  it('follows the contract', () => {
    expect(numberDirection(null, 3)).toBe('none');
    expect(numberDirection(3, 3)).toBe('none');
    expect(numberDirection(0, -0)).toBe('none');
    expect(numberDirection(Number.NaN, 3)).toBe('none');
    expect(numberDirection(3, Number.NaN)).toBe('none');
    expect(numberDirection(Number.POSITIVE_INFINITY, 3)).toBe('none');
    expect(numberDirection(3, Number.NEGATIVE_INFINITY)).toBe('none');
    expect(numberDirection(2, 3)).toBe('up');
    expect(numberDirection(3, 2)).toBe('down');
    expect(numberDirection(-1.5, -1.25)).toBe('up');
  });
});

describe('nextPresence', () => {
  it('follows the table', () => {
    expect(nextPresence('open', 'show')).toBe('open');
    expect(nextPresence('closing', 'show')).toBe('open');
    expect(nextPresence('closed', 'show')).toBe('open');
    expect(nextPresence('open', 'hide')).toBe('closing');
    expect(nextPresence('closing', 'hide')).toBe('closing');
    expect(nextPresence('closed', 'hide')).toBe('closed');
    expect(nextPresence('closing', 'exit-done')).toBe('closed');
    expect(nextPresence('open', 'exit-done')).toBe('open');
    expect(nextPresence('closed', 'exit-done')).toBe('closed');
  });
});

/** A fake document whose transition runs the callback when `run()` is called, and settles `finished` on demand. */
function fakeDocument(hidden?: boolean) {
  const calls: Array<() => void> = [];
  const settle: Array<{ resolve: () => void; reject: (e: unknown) => void }> = [];
  const doc: ViewTransitionDocument & { calls: typeof calls; settle: typeof settle } = {
    documentElement: { dataset: {} },
    calls,
    settle,
    startViewTransition(update) {
      calls.push(update);
      const finished = new Promise<unknown>((resolve, reject) => settle.push({ resolve: () => resolve(undefined), reject }));
      return { finished };
    },
  };
  if (hidden !== undefined) doc.hidden = hidden;
  return doc;
}
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('runViewTransition', () => {
  it('calls update once and nothing else without a document, startViewTransition, or when hidden', () => {
    const update = vi.fn();
    const g = globalThis as { document?: unknown };
    const saved = g.document;
    delete g.document;
    try {
      runViewTransition(update, 'tab');
    } finally {
      if (saved !== undefined) g.document = saved;
    }
    expect(update).toHaveBeenCalledTimes(1);

    const plain: ViewTransitionDocument = { documentElement: { dataset: {} } };
    runViewTransition(update, 'push', plain);
    expect(update).toHaveBeenCalledTimes(2);
    expect(plain.documentElement.dataset).toEqual({});

    const notAFunction = { documentElement: { dataset: {} }, startViewTransition: 'yes' } as unknown as ViewTransitionDocument;
    runViewTransition(update, 'push', notAFunction);
    expect(update).toHaveBeenCalledTimes(3);

    const hidden = fakeDocument(true);
    runViewTransition(update, 'change', hidden);
    expect(update).toHaveBeenCalledTimes(4);
    expect(hidden.calls).toEqual([]);
    expect(hidden.documentElement.dataset).toEqual({});
  });

  it('marks the kind, runs update only when the browser calls back, and clears its own mark when finished', async () => {
    const doc = fakeDocument(false);
    const update = vi.fn();
    runViewTransition(update, 'change', doc);
    expect(doc.documentElement.dataset.motion).toBe('change');
    expect(update).not.toHaveBeenCalled();
    expect(doc.calls).toHaveLength(1);
    doc.calls[0]?.();
    expect(update).toHaveBeenCalledTimes(1);
    expect(doc.documentElement.dataset.motion).toBe('change');
    doc.settle[0]?.resolve();
    await tick();
    expect('motion' in doc.documentElement.dataset).toBe(false);
  });

  it('clears the mark when finished rejects, but keeps a newer transition’s mark', async () => {
    const doc = fakeDocument();
    runViewTransition(() => undefined, 'push', doc);
    runViewTransition(() => undefined, 'pop', doc);
    expect(doc.documentElement.dataset.motion).toBe('pop');
    doc.settle[0]?.reject(new Error('skipped'));
    await tick();
    expect(doc.documentElement.dataset.motion).toBe('pop');
    doc.settle[1]?.reject(new Error('skipped'));
    await tick();
    expect(doc.documentElement.dataset.motion).toBeUndefined();
  });

  it('runs update inside flushSync (synchronously, once) when called back', () => {
    const doc = fakeDocument();
    let ran = 0;
    runViewTransition(() => ran++, 'tab', doc);
    doc.calls[0]?.();
    expect(ran).toBe(1);
  });
});

describe('createPrefetcher', () => {
  it('calls each loader at most once while pending or fulfilled', async () => {
    let resolve: () => void = () => undefined;
    const tree = vi.fn(() => new Promise<void>((r) => (resolve = r)));
    const record = vi.fn(() => Promise.resolve('module'));
    const prefetch = createPrefetcher({ tree, record });
    prefetch('tree');
    prefetch('tree');
    expect(tree).toHaveBeenCalledTimes(1);
    resolve();
    await tick();
    prefetch('tree');
    expect(tree).toHaveBeenCalledTimes(1);
    prefetch('record');
    await tick();
    prefetch('record');
    expect(record).toHaveBeenCalledTimes(1);
  });

  it('tries again after a rejection or a throw, never throws, never leaves a rejection unhandled', async () => {
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    try {
      let attempts = 0;
      const flaky = vi.fn(() => (++attempts === 1 ? Promise.reject(new Error('offline')) : Promise.resolve()));
      const thrower = vi.fn(() => {
        throw new Error('sync');
      });
      const prefetch = createPrefetcher({ flaky, thrower });
      expect(() => prefetch('flaky')).not.toThrow();
      await tick();
      prefetch('flaky');
      expect(flaky).toHaveBeenCalledTimes(2);
      expect(() => prefetch('thrower')).not.toThrow();
      expect(() => prefetch('thrower')).not.toThrow();
      expect(thrower).toHaveBeenCalledTimes(2);
      await tick();
      await tick();
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  });

  it('does nothing for an unknown key, including prototype names', () => {
    const tree = vi.fn(() => Promise.resolve());
    const prefetch = createPrefetcher({ tree }) as (key: string) => void;
    for (const key of ['nope', '__proto__', 'toString', 'constructor', 'hasOwnProperty', '']) expect(() => prefetch(key)).not.toThrow();
    expect(tree).not.toHaveBeenCalled();
  });
});

const person = (id: string, extra: Partial<Person> = {}): Person => ({ id, name: id, sex: 'unknown', living: false, conditions: [], sourceIds: [], ...extra }) as Person;
const family = (...people: Person[]): Family => ({ people: Object.fromEntries(people.map((p) => [p.id, p])), links: [], meId: null }) as unknown as Family;

describe('freshPeople', () => {
  it('lists new and changed people in the order of after.people, leaving out unchanged and removed ones', () => {
    const before = family(person('a'), person('b'), person('gone'));
    const after = family(person('new-dead'), person('b', { name: 'B again' }), person('a'), person('new-me', { living: true }), person('unknown', { placeholder: true }));
    expect(freshPeople(before, after)).toEqual([
      { id: 'new-dead', kind: 'new-dead' },
      { id: 'b', kind: 'changed' },
      { id: 'new-me', kind: 'new-living' },
      { id: 'unknown', kind: 'new-living' },
    ]);
  });

  it('treats ids like __proto__ and toString as plain ids', () => {
    const after = { people: JSON.parse('{"__proto__":{"id":"__proto__","name":"P","sex":"unknown","living":false,"conditions":[]},"toString":{"id":"toString","name":"T","sex":"unknown","living":true,"conditions":[]}}'), links: [], meId: null } as unknown as Family;
    expect(freshPeople(family(), after)).toEqual([
      { id: '__proto__', kind: 'new-dead' },
      { id: 'toString', kind: 'new-living' },
    ]);
    expect(freshPeople(after, after)).toEqual([]);
  });

  it('compares the JSON of the person (a change in a condition counts)', () => {
    const before = family(person('a', { conditions: [{ id: 'c', originalText: 'dropsy', certainty: 'possible' }] as Person['conditions'] }));
    const after = family(person('a', { conditions: [{ id: 'c', originalText: 'Dropsy', certainty: 'possible' }] as Person['conditions'] }));
    expect(freshPeople(before, after)).toEqual([{ id: 'a', kind: 'changed' }]);
  });
});

describe('transitionName', () => {
  it('gives valid, distinct idents', () => {
    expect(transitionName('person', 'abc-123')).toBe('person-abc-123');
    expect(transitionName('tree', '1 a_b')).toBe('tree-1_20_a_5f_b');
    expect(transitionName('person', 'a.b')).not.toBe(transitionName('person', 'a_2e_b'));
    expect(transitionName('person', '')).toBe('person-');
  });
});
