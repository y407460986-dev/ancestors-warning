import { describe, expect, it } from 'vitest';
import { addPerson, createFamily, findPossibleDuplicates } from './index';
import type { Family, PersonInput } from './index';
import { normalizeForMatch } from './duplicates';
import { deepFreeze, input, unwrap } from './test-fixtures';

function familyOf(people: Record<string, Partial<PersonInput>>): Family {
  let family = createFamily();
  for (const [id, overrides] of Object.entries(people)) family = unwrap(addPerson(family, id, input(overrides)));
  return family;
}

describe('normalizeForMatch (G6)', () => {
  it.each([
    ['Mary Smith', 'mary smith'],
    ['  MARY   SMITH ', 'mary smith'],
    ['José Müller', 'jose muller'],
    ['Zoë Ångström', 'zoe angstrom'],
    ["John O'Neil, Jr.", 'john oneil jr'],
    ['Mary-Ann "Polly" Smith', 'maryann polly smith'],
    ['Mary\tAnn\nSmith', 'mary ann smith'],
  ])('%j → %j', (text, expected) => {
    expect(normalizeForMatch(text)).toBe(expected);
  });
});

describe('findPossibleDuplicates (G6)', () => {
  it('pairs people whose names differ only in case, diacritics, punctuation and spacing', () => {
    const family = familyOf({
      a: { name: 'José  Ruiz' },
      b: { name: 'jose ruiz' },
      c: { name: 'J.O.S.E. RUIZ' },
      d: { name: 'Josef Ruiz' },
    });
    expect(findPossibleDuplicates(family)).toEqual([
      ['a', 'b'],
      ['a', 'c'],
      ['b', 'c'],
    ]);
  });

  it('accepts birth years up to 2 apart, or a missing birth year', () => {
    const family = familyOf({
      a: { name: 'Ann', birthYear: 1900 },
      b: { name: 'Ann', birthYear: 1902 },
      c: { name: 'Ann', birthYear: 1903 },
      d: { name: 'Ann' },
    });
    expect(findPossibleDuplicates(family)).toEqual([
      ['a', 'b'],
      ['a', 'd'],
      ['b', 'c'],
      ['b', 'd'],
      ['c', 'd'],
    ]);
  });

  it('accepts equal birthplaces after normalization, or a missing birthplace', () => {
    const family = familyOf({
      a: { name: 'Ann', birthplace: 'Cork, Ireland' },
      b: { name: 'Ann', birthplace: 'cork ireland' },
      c: { name: 'Ann', birthplace: 'Ohio' },
      d: { name: 'Ann' },
    });
    expect(findPossibleDuplicates(family)).toEqual([
      ['a', 'b'],
      ['a', 'd'],
      ['b', 'd'],
      ['c', 'd'],
    ]);
  });

  it('lists each pair once as [smaller, larger] in string order, sorted', () => {
    // Added in reverse order; ids compare by UTF-16 code units ("B" < "a").
    const family = familyOf({ z: { name: 'Ann' }, a: { name: 'Ann' }, B: { name: 'Ann' } });
    expect(findPossibleDuplicates(family)).toEqual([
      ['B', 'a'],
      ['B', 'z'],
      ['a', 'z'],
    ]);
  });

  it('returns [] when nobody matches, and never changes the family', () => {
    const family = deepFreeze(familyOf({ a: { name: 'Ann' }, b: { name: 'Bea' } }));
    const snapshot = structuredClone(family);
    expect(findPossibleDuplicates(family)).toEqual([]);
    expect(family).toStrictEqual(snapshot);
  });
});
