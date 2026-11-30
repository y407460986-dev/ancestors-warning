// R look.ts and Property 4: a face comes only from the id, sex, living, placeholder and the years, never from an
// illness, a name or a place.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Condition, Person } from '../../core/graph';
import { EYE_OPENNESS, eyesOf, portraitKind, portraitLook, seedOf } from './look';
import type { PortraitKind } from './look';

/** Plain FNV-1a over the UTF-16 code units, as the contract says. */
function fnv(id: string): number {
  let h = 2166136261;
  for (const unit of Array.from({ length: id.length }, (_, i) => id.charCodeAt(i))) {
    h = (h ^ unit) >>> 0;
    h = Number((BigInt(h) * 16777619n) % 4294967296n);
  }
  return h / 4294967296;
}

const person = (patch: Partial<Person> = {}): Person => ({
  id: 'p-1',
  name: 'Josiah Ashdown',
  sex: 'male',
  living: false,
  conditions: [],
  sourceIds: [],
  ...patch,
});

describe('seedOf', () => {
  it('is 32-bit FNV-1a divided by 2^32', () => {
    expect(seedOf('')).toBe(0x811c9dc5 / 2 ** 32);
    expect(seedOf('a')).toBe(0xe40c292c / 2 ** 32); // the published FNV-1a test vector for "a"
    expect(seedOf('foobar')).toBe(0xbf9cf968 / 2 ** 32);
    for (const id of ['fictional-josiah', 'fictional-alex', 'ü-ß-漢字', '😀', '__proto__']) expect(seedOf(id)).toBe(fnv(id));
  });

  it('is a number in [0, 1), the same every time', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'binary' }), (id) => {
        const s = seedOf(id);
        expect(s).toBeGreaterThanOrEqual(0);
        expect(s).toBeLessThan(1);
        expect(seedOf(id)).toBe(s);
        expect(s).toBe(fnv(id));
      }),
    );
  });
});

describe('portraitKind and portraitLook', () => {
  it('covers a placeholder whatever living says', () => {
    expect(portraitKind(person({ placeholder: true, living: false }))).toBe('covered');
    expect(portraitKind(person({ placeholder: true, living: true }))).toBe('covered');
    expect(portraitKind(person({ living: true }))).toBe('living');
    expect(portraitKind(person({ living: false }))).toBe('dead');
    expect(portraitKind(person({ living: false, placeholder: false }))).toBe('dead');
  });

  it('chooses a woman for sex female, or sex unknown with seed < 0.5', () => {
    expect(portraitLook(person({ sex: 'female' })).woman).toBe(true);
    expect(portraitLook(person({ sex: 'male' })).woman).toBe(false);
    const ids = Array.from({ length: 200 }, (_, i) => `unknown-${i}`);
    for (const id of ids) expect(portraitLook(person({ id, sex: 'unknown' })).woman).toBe(seedOf(id) < 0.5);
    expect(ids.some((id) => seedOf(id) < 0.5) && ids.some((id) => seedOf(id) >= 0.5)).toBe(true);
  });

  it('is gaunt 0.12 for the living and 0.95 for everyone else', () => {
    expect(portraitLook(person({ living: true })).gaunt).toBe(0.12);
    expect(portraitLook(person({ living: false })).gaunt).toBe(0.95);
    expect(portraitLook(person({ placeholder: true })).gaunt).toBe(0.95);
  });

  it('gives a beard only to some dead men born before 1900 (or with no birth year, died before 1930)', () => {
    const ids = Array.from({ length: 300 }, (_, i) => `man-${i}`);
    const bearded = (id: string) => (seedOf(id) * 7) % 1 < 0.6;
    const yes = ids.find(bearded) as string;
    const no = ids.find((id) => !bearded(id)) as string;
    expect(portraitLook(person({ id: yes, birthYear: 1871 })).beard).toBe(true);
    expect(portraitLook(person({ id: no, birthYear: 1871 })).beard).toBe(false);
    expect(portraitLook(person({ id: yes, birthYear: 1900 })).beard).toBe(false);
    expect(portraitLook(person({ id: yes, deathYear: 1929 })).beard).toBe(true);
    expect(portraitLook(person({ id: yes, deathYear: 1930 })).beard).toBe(false);
    expect(portraitLook(person({ id: yes, birthYear: 1910, deathYear: 1920 })).beard).toBe(false); // the birth year decides
    expect(portraitLook(person({ id: yes })).beard).toBe(false);
    expect(portraitLook(person({ id: yes, birthYear: 1871, living: true })).beard).toBe(false);
    expect(portraitLook(person({ id: yes, birthYear: 1871, placeholder: true })).beard).toBe(false);
    expect(portraitLook(person({ id: yes, birthYear: 1871, sex: 'female' })).beard).toBe(false);
  });

  it('is exactly { kind, seed, gaunt, woman, beard }', () => {
    const p = person({ id: 'fictional-josiah', birthYear: 1871, deathYear: 1923 });
    const look = portraitLook(p);
    expect(Object.keys(look).sort()).toEqual(['beard', 'gaunt', 'kind', 'seed', 'woman']);
    expect(look.seed).toBe(seedOf('fictional-josiah'));
    expect(look.kind).toBe('dead');
  });
});

const condition: fc.Arbitrary<Condition> = fc.record({
  id: fc.string(),
  originalText: fc.constantFrom('Dropsy', 'Consumption', 'Carcinoma of colon', 'Apoplexy', 'Sudden heart failure', 'x'),
  certainty: fc.constantFrom('confirmed' as const, 'probable' as const, 'possible' as const),
  ageAtDeath: fc.integer({ min: 0, max: 110 }),
  category: fc.constantFrom('colorectal-cancer', 'infection', 'stroke', 'diabetes'),
});

describe('Property 4: a face never depends on illnesses, names or places', () => {
  it('holds for any person and any change of name, conditions, birthplace or sources', () => {
    fc.assert(
      fc.property(
        fc.string(),
        fc.constantFrom('female' as const, 'male' as const, 'unknown' as const),
        fc.boolean(),
        fc.option(fc.boolean(), { nil: undefined }),
        fc.option(fc.integer({ min: 1700, max: 2030 }), { nil: undefined }),
        fc.option(fc.integer({ min: 1700, max: 2030 }), { nil: undefined }),
        fc.string(),
        fc.array(condition, { maxLength: 4 }),
        fc.option(fc.string(), { nil: undefined }),
        fc.array(fc.string(), { maxLength: 3 }),
        (id, sex, living, placeholder, birthYear, deathYear, name, conditions, birthplace, sourceIds) => {
          const base: Person = { id, name: 'A', sex, living, conditions: [], sourceIds: [] };
          if (placeholder !== undefined) base.placeholder = placeholder;
          if (birthYear !== undefined) base.birthYear = birthYear;
          if (deathYear !== undefined) base.deathYear = deathYear;
          const changed: Person = { ...base, name, conditions, sourceIds };
          if (birthplace !== undefined) changed.birthplace = birthplace;
          expect(portraitLook(changed)).toEqual(portraitLook(base));
          expect(portraitKind(changed)).toBe(portraitKind(base));
        },
      ),
    );
  });
});

describe('eyesOf', () => {
  it('follows the table', () => {
    const kinds: PortraitKind[] = ['covered', 'living', 'dead'];
    for (const watching of [false, true]) {
      for (const blackout of [false, true]) {
        expect(eyesOf('covered', watching, blackout)).toBe('closed');
        expect(eyesOf('living', watching, blackout)).toBe('open');
        expect(eyesOf('dead', watching, blackout)).toBe(watching || blackout ? 'staring' : 'closed');
      }
    }
    expect(kinds).toHaveLength(3);
  });

  it('has the contract openness', () => {
    expect(EYE_OPENNESS).toEqual({ closed: 0, open: 0.82, staring: 1.45 });
    expect(Object.isFrozen(EYE_OPENNESS)).toBe(true);
  });
});
