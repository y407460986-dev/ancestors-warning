// Property tests of the R helpers.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Family, Person } from '../../core/graph';
import { createPrefetcher, freshPeople, nextPresence, numberDirection, runViewTransition, transitionName } from './index';
import type { PresenceEvent, PresenceState, ViewTransitionDocument, ViewTransitionKind } from './index';

const states: PresenceState[] = ['open', 'closing', 'closed'];
const events: PresenceEvent[] = ['show', 'hide', 'exit-done'];

describe('numberDirection properties', () => {
  it('is antisymmetric for finite, different values and none otherwise', () => {
    fc.assert(
      fc.property(fc.double(), fc.double(), (a, b) => {
        const forward = numberDirection(a, b);
        if (!Number.isFinite(a) || !Number.isFinite(b) || a === b) {
          expect(forward).toBe('none');
          expect(numberDirection(b, a)).toBe('none');
        } else {
          expect(forward).toBe(b > a ? 'up' : 'down');
          expect(numberDirection(b, a)).toBe(forward === 'up' ? 'down' : 'up');
        }
        expect(numberDirection(null, b)).toBe('none');
      }),
    );
  });
});

describe('nextPresence properties', () => {
  it('show always opens; closed is only reached through closing; a hidden element never reopens by itself', () => {
    fc.assert(
      fc.property(fc.constantFrom(...states), fc.array(fc.constantFrom(...events), { maxLength: 20 }), (start, sequence) => {
        let state = start;
        for (const event of sequence) {
          const next = nextPresence(state, event);
          if (event === 'show') expect(next).toBe('open');
          if (next === 'closed' && state !== 'closed') expect(state).toBe('closing');
          if (event !== 'show' && state !== 'open') expect(next).not.toBe('open');
          if (event === 'exit-done' && state !== 'closing') expect(next).toBe(state);
          state = next;
        }
      }),
    );
  });
});

describe('runViewTransition properties', () => {
  it('runs every update exactly once and leaves no mark after all transitions finished', async () => {
    const kinds: ViewTransitionKind[] = ['tab', 'push', 'pop', 'change'];
    await fc.assert(
      fc.asyncProperty(fc.array(fc.constantFrom(...kinds), { minLength: 1, maxLength: 6 }), fc.array(fc.boolean(), { maxLength: 6 }), async (sequence, rejects) => {
        const callbacks: Array<() => void> = [];
        const settles: Array<(ok: boolean) => void> = [];
        const doc: ViewTransitionDocument = {
          documentElement: { dataset: {} },
          startViewTransition(update) {
            callbacks.push(update);
            return { finished: new Promise((resolve, reject) => settles.push((ok) => (ok ? resolve(undefined) : reject(new Error('x'))))) };
          },
        };
        let runs = 0;
        for (const kind of sequence) {
          runViewTransition(() => runs++, kind, doc);
          expect(doc.documentElement.dataset.motion).toBe(kind);
        }
        expect(runs).toBe(0);
        callbacks.forEach((callback) => callback());
        expect(runs).toBe(sequence.length);
        settles.forEach((settle, i) => settle(rejects[i] !== true));
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(doc.documentElement.dataset.motion).toBeUndefined();
      }),
      { numRuns: 60 },
    );
  });
});

describe('createPrefetcher properties', () => {
  it('starts a loader once per pending-or-fulfilled period, whatever the calls', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.constantFrom('a', 'b', 'zzz'), { maxLength: 12 }), async (keys) => {
        const counts = { a: 0, b: 0 };
        const prefetch = createPrefetcher({ a: () => (counts.a++, Promise.resolve()), b: () => (counts.b++, Promise.reject(new Error('x'))) }) as (key: string) => void;
        for (const key of keys) {
          prefetch(key);
          await new Promise((resolve) => setTimeout(resolve, 0));
        }
        expect(counts.a).toBe(keys.includes('a') ? 1 : 0);
        expect(counts.b).toBe(keys.filter((k) => k === 'b').length);
      }),
      { numRuns: 40 },
    );
  });
});

const ID = fc.constantFrom('a', 'b', 'c', 'd', '__proto__', 'toString', 'x y');
const PERSON = fc.record({ name: fc.constantFrom('Ann', 'Bo'), living: fc.boolean(), placeholder: fc.option(fc.boolean(), { nil: undefined }) });

function toFamily(entries: Array<[string, { name: string; living: boolean; placeholder: boolean | undefined }]>): Family {
  const people: Record<string, Person> = {};
  for (const [id, p] of entries) {
    const value = { id, name: p.name, sex: 'unknown', living: p.living, conditions: [], sourceIds: [], ...(p.placeholder === undefined ? {} : { placeholder: p.placeholder }) } as Person;
    Object.defineProperty(people, id, { value, enumerable: true, configurable: true, writable: true });
  }
  return { people, links: [], meId: null } as unknown as Family;
}

describe('freshPeople properties', () => {
  it('is exactly the new and changed ids of after, in order, with the right kinds', () => {
    fc.assert(
      fc.property(fc.array(fc.tuple(ID, PERSON)), fc.array(fc.tuple(ID, PERSON)), (b, a) => {
        const before = toFamily(b);
        const after = toFamily(a);
        const result = freshPeople(before, after);
        const keys = Object.keys(after.people);
        expect(result.map((r) => r.id)).toEqual(keys.filter((id) => result.some((r) => r.id === id)));
        for (const id of keys) {
          const entry = result.find((r) => r.id === id);
          const p = after.people[id] as Person;
          if (!Object.hasOwn(before.people, id)) expect(entry?.kind).toBe(p.living || p.placeholder === true ? 'new-living' : 'new-dead');
          else if (JSON.stringify(before.people[id]) === JSON.stringify(p)) expect(entry).toBeUndefined();
          else expect(entry?.kind).toBe('changed');
        }
        expect(freshPeople(after, after)).toEqual([]);
      }),
    );
  });
});

describe('transitionName properties', () => {
  it('is a valid ident and different ids give different names', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'binary' }), fc.string({ unit: 'binary' }), (x, y) => {
        const name = transitionName('person', x);
        expect(name).toMatch(/^person-[A-Za-z0-9_-]*$/);
        if (x !== y) expect(name).not.toBe(transitionName('person', y));
      }),
    );
  });
});
