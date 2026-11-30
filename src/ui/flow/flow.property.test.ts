// Properties 1–8 of .kiro/specs/ease/design.md, over random fictional families built with the core functions.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { parentsOf, updatePerson } from '../../core/graph';
import type { Family, PersonId, Sex } from '../../core/graph';
import { addRelative } from '../../core/record';
import {
  RELATION_WORDS,
  afterCommit,
  connectPerson,
  createLedger,
  defaultRelation,
  hashOfView,
  lifeFromYears,
  navViews,
  nextToCheck,
  pressUndo,
  reachable,
  relationChoices,
  relationOf,
  stillToCheck,
  viewOfHash,
  wordsForSex,
} from './index';
import type { RelationWord, View } from './index';
import { meOnly, recordOf } from './test-families';

const word = fc.constantFrom<RelationWord>(...RELATION_WORDS);
const sex = fc.constantFrom<Sex>('female', 'male', 'unknown');
const step = fc.record({ anchor: fc.nat(), word, birth: fc.option(fc.integer({ min: 1800, max: 2020 }), { nil: undefined }), ill: fc.boolean() });

/** A family grown from "me" by random relatives; steps that cannot be saved are skipped. */
function grow(steps: ReadonlyArray<{ anchor: number; word: RelationWord; birth: number | undefined; ill: boolean }>): Family {
  let family = meOnly();
  steps.forEach((s, i) => {
    const ids = Object.keys(family.people);
    const anchorId = ids[s.anchor % ids.length] as PersonId;
    const { relation, sex: wordSex } = relationOf(s.word);
    const person = { name: `Fictional ${i}`, sex: wordSex, living: false, ...(s.birth === undefined ? {} : { birthYear: s.birth }) };
    const added = addRelative(family, { anchorId, relation, id: `p${i}`, person, placeholderIds: [`p${i}-a`, `p${i}-b`] });
    if (!added.ok) return;
    family = added.value;
    if (s.ill) {
      const ill = updatePerson(family, `p${i}`, { conditions: [{ id: `c${i}`, originalText: 'dropsy', certainty: 'possible' }], sourceIds: [] });
      if (ill.ok) family = ill.value;
    }
  });
  return family;
}

const families = fc.array(step, { maxLength: 10 }).map(grow);

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

describe('flow properties', () => {
  it('Property 1: everything offered can be saved, and nothing that cannot be saved is offered', () => {
    fc.assert(
      fc.property(families, (family) => {
        for (const anchorId of Object.keys(family.people)) {
          const choices = relationChoices(family, anchorId);
          for (const w of RELATION_WORDS) {
            const { relation, sex: s } = relationOf(w);
            const saved = addRelative(family, {
              anchorId,
              relation,
              id: 'new-person',
              person: { name: 'New', sex: s, living: true },
              placeholderIds: ['new-a', 'new-b'],
            });
            expect(choices.includes(w), `${anchorId} ${w}`).toBe(saved.ok);
          }
          const preferred = defaultRelation(family, anchorId);
          expect(choices.includes(preferred) || preferred === 'sister').toBe(true);
        }
      }),
      { numRuns: 150 },
    );
  });

  it('Property 2: words follow the sex', () => {
    fc.assert(
      fc.property(fc.subarray([...RELATION_WORDS]), sex, (words, s) => {
        const kept = wordsForSex(words, s);
        expect(kept).toEqual(words.filter((w) => kept.includes(w)));
        if (s === 'unknown') expect(kept).toEqual(words);
        else for (const w of kept) expect(relationOf(w).sex).toBe(s);
      }),
    );
  });

  it('Property 3: connecting keeps the person and never touches the input', () => {
    fc.assert(
      fc.property(families, fc.nat(), fc.nat(), word, (family, i, j, w) => {
        const ids = Object.keys(family.people);
        const personId = ids[i % ids.length] as PersonId;
        const anchorId = ids[j % ids.length] as PersonId;
        const frozen = deepFreeze(structuredClone(family));
        const result = connectPerson(frozen, personId, anchorId, w, ['twin-x', 'twin-a', 'twin-b']);
        expect(frozen).toEqual(family);
        if (!result.ok) return;
        const before = family.people[personId];
        const after = result.value.people[personId];
        expect(after).toBeDefined();
        expect(Object.hasOwn(result.value.people, 'twin-x')).toBe(false);
        if (before === undefined || after === undefined) return;
        for (const key of ['name', 'living', 'birthYear', 'deathYear', 'birthplace', 'placeholder'] as const) {
          expect(after[key], key).toEqual(before[key]);
        }
        // Step 12b R3 (Property 14): an unknown sex takes the word's; a known one is kept.
        expect(after.sex).toBe(before.sex === 'unknown' ? relationOf(w).sex : before.sex);
        for (const condition of before.conditions) expect(after.conditions.map((c) => c.id)).toContain(condition.id);
        for (const source of before.sourceIds) expect(after.sourceIds).toContain(source);
        const { relation } = relationOf(w);
        if (relation === 'parent') expect(parentsOf(result.value, anchorId)).toContain(personId);
        if (relation === 'child') expect(parentsOf(result.value, personId)).toContain(anchorId);
        if (relation === 'sibling') {
          expect(new Set(parentsOf(result.value, personId))).toEqual(new Set(parentsOf(result.value, anchorId)));
          expect(parentsOf(result.value, anchorId)).toHaveLength(2);
        }
      }),
      { numRuns: 200 },
    );
  });

  it('Property 4: living or died is decided only from clear years', () => {
    const year = fc.integer({ min: 0, max: 9999 }).map(String);
    fc.assert(
      fc.property(year, fc.string({ maxLength: 4 }), fc.integer({ min: 1900, max: 2200 }), (death, junk, now) => {
        expect(lifeFromYears(junk, ` ${death} `, now)).toBe('died');
        expect(lifeFromYears(String(now - 111), '', now)).toBe(now - 111 >= 0 ? 'died' : null);
        expect(lifeFromYears(String(now - 110), '', now)).toBeNull();
        if (!/^\s*\d{1,4}\s*$/.test(junk)) expect(lifeFromYears('', junk, now)).toBeNull();
      }),
    );
  });

  it('Property 5: undo then redo comes back', () => {
    fc.assert(
      fc.property(families, families, (fa, fb) => {
        const a = recordOf(fa);
        const b = recordOf(fb);
        const undo = pressUndo(afterCommit(a), b);
        expect(undo.commit).toBe(a);
        expect(undo.next).toEqual({ record: b, kind: 'redo' });
        const redo = pressUndo(undo.next, undo.commit);
        expect(redo.commit).toBe(b);
        expect(redo.next).toEqual({ record: a, kind: 'undo' });
      }),
      { numRuns: 30 },
    );
  });

  it('Property 6: addresses round-trip and only reachable views open', () => {
    const views: View[] = ['family', 'tree', 'reader', 'questions', 'elders', 'record', 'letters'];
    for (const v of views) {
      expect(viewOfHash(hashOfView(v))).toBe(v);
      expect(reachable(v, true)).toBe(v);
      expect(reachable(v, false)).toBe(v === 'family' || v === 'reader' ? v : 'family');
    }
    for (const has of [true, false]) for (const v of navViews(has)) expect(reachable(v, has)).toBe(v);
    fc.assert(
      fc.property(fc.string(), (hash) => {
        expect([null, ...views]).toContain(viewOfHash(hash));
      }),
    );
  });

  it('Property 7: what is still to check, and what comes next', () => {
    const keys = ['a', 'b', 'c', 'd', 'e', 'f'] as const;
    const subset = fc.subarray([...keys]);
    fc.assert(
      fc.property(subset, subset, fc.option(fc.constantFrom(...keys), { nil: null }), (review, confirmed, current) => {
        const left = stillToCheck(keys, new Set(review), new Set(confirmed));
        expect(left).toEqual(keys.filter((k) => review.includes(k) && !confirmed.includes(k)));
        const next = nextToCheck(keys, left, current);
        if (left.length === 0) {
          expect(next).toBeNull();
          return;
        }
        expect(left).toContain(next);
        const start = current === null ? -1 : keys.indexOf(current);
        const order = keys.map((_, n) => keys[(start + 1 + n) % keys.length] as (typeof keys)[number]);
        expect(next).toBe(order.find((k) => left.includes(k)));
      }),
    );
  });

  it('Property 8: a saved change is always based on the latest record', () => {
    // Each change adds one relative to the family it is given (or fails); the ledger must give it the latest one.
    const change = fc.record({ anchor: fc.nat(), word, fail: fc.boolean() });
    fc.assert(
      fc.property(fc.array(change, { maxLength: 12 }), (changes) => {
        const start = recordOf(meOnly());
        const ledger = createLedger(start);
        let expected = start.family;
        changes.forEach((c, i) => {
          const run = (family: Family) => {
            if (c.fail) return { ok: false as const, error: { code: 'invalid-schema' as const, message: 'no' } };
            const ids = Object.keys(family.people);
            const anchorId = ids[c.anchor % ids.length] as PersonId;
            const { relation, sex: s } = relationOf(c.word);
            return addRelative(family, { anchorId, relation, id: `n${i}`, person: { name: `N${i}`, sex: s, living: true }, placeholderIds: [`n${i}-a`, `n${i}-b`] });
          };
          const wanted = run(expected);
          const before = ledger.current();
          const result = ledger.apply(run);
          expect(result.ok).toBe(wanted.ok);
          if (result.ok && wanted.ok) {
            expected = wanted.value;
            expect(result.before).toBe(before);
            expect(result.after).toBe(ledger.current());
            expect(result.after.sources).toBe(start.sources);
          } else {
            expect(ledger.current()).toBe(before);
          }
          expect(ledger.current().family).toEqual(expected);
        });
      }),
      { numRuns: 100 },
    );
  });
});
