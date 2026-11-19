import { describe, expect, it } from 'vitest';
import { addPerson, createFamily, exportFamily, importFamily, setMe, updatePerson } from './index';
import type { Family } from './index';
import { build, input, unwrap } from './test-fixtures';

/** A small valid family with every optional field in use. */
function sampleFamily(): Family {
  let family = build(['gm', 'gf', 'me'], ['gm>me', 'gf>me']);
  family = unwrap(
    addPerson(family, 'aunt', {
      name: 'Bridget Byrne',
      sex: 'female',
      birthYear: 1921,
      deathYear: 1971,
      birthplace: 'Cork, Ireland',
      living: false,
      placeholder: false,
      conditions: [
        {
          id: 'c1',
          originalText: 'cancer of uterus',
          modernTerm: 'endometrial cancer',
          category: 'cancer',
          heritability: 'may_run_in_families',
          ageAtDiagnosis: 46.5,
          ageAtDeath: 47,
          certainty: 'probable',
          sourceId: 's1',
        },
      ],
      sourceIds: ['s1'],
    }),
  );
  return unwrap(setMe(family, 'me'));
}

/** Valid exported JSON with one change applied to the parsed object. */
function exportedWith(change: (data: Record<string, any>) => void): string {
  const data = JSON.parse(exportFamily(sampleFamily())) as Record<string, any>;
  change(data);
  return JSON.stringify(data);
}

function expectSchemaError(json: string): void {
  const result = importFamily(json);
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.error.code).toBe('invalid-schema');
}

describe('exportFamily / importFamily round trip (G8)', () => {
  it('returns a JSON string', () => {
    const text = exportFamily(sampleFamily());
    expect(typeof text).toBe('string');
    expect(() => JSON.parse(text)).not.toThrow();
  });

  it('round-trips a family exactly', () => {
    const family = sampleFamily();
    expect(unwrap(importFamily(exportFamily(family)))).toStrictEqual(family);
  });

  it('round-trips the empty family', () => {
    expect(unwrap(importFamily(exportFamily(createFamily())))).toStrictEqual(createFamily());
  });

  it('round-trips ids such as __proto__', () => {
    const family = unwrap(addPerson(createFamily(), '__proto__', input({ name: 'Odd id' })));
    const imported = unwrap(importFamily(exportFamily(family)));
    expect(Object.keys(imported.people)).toEqual(['__proto__']);
    expect(Object.getPrototypeOf(imported.people)).toBe(Object.prototype);
  });

  it('accepts a parent who is not older than the child (birth years changed after linking)', () => {
    const family = unwrap(updatePerson(sampleFamily(), 'gm', { birthYear: 2000 }));
    const withChild = unwrap(updatePerson(family, 'me', { birthYear: 1990 }));
    expect(importFamily(exportFamily(withChild)).ok).toBe(true);
  });

  it('ignores fields the schema does not define', () => {
    const json = exportedWith((data) => {
      data.extra = true;
      data.people.me.nickname = 'x';
    });
    expect(unwrap(importFamily(json))).toStrictEqual(sampleFamily());
  });
});

describe('importFamily errors (G8)', () => {
  it.each(['', 'not json', '{"version": 1,', 'undefined'])('fails with invalid-json for %j', (text) => {
    const result = importFamily(text);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('invalid-json');
  });

  it.each(['null', '[]', '42', '"family"'])('fails with invalid-schema for the non-object %s', (text) => {
    expectSchemaError(text);
  });

  it('fails with invalid-schema for a wrong version', () => {
    expectSchemaError(exportedWith((data) => (data.version = 2)));
    expectSchemaError(exportedWith((data) => delete data.version));
  });

  it.each<[string, (data: Record<string, any>) => void]>([
    ['missing meId', (data) => delete data.meId],
    ['meId of the wrong type', (data) => (data.meId = 7)],
    ['missing people', (data) => delete data.people],
    ['people as an array', (data) => (data.people = [])],
    ['missing parentLinks', (data) => delete data.parentLinks],
    ['parentLinks not an array', (data) => (data.parentLinks = {})],
    ['a link without childId', (data) => delete data.parentLinks[0].childId],
    ['a person missing name', (data) => delete data.people.me.name],
    ['a blank name', (data) => (data.people.me.name = '  ')],
    ['a person missing living', (data) => delete data.people.me.living],
    ['a wrong sex', (data) => (data.people.me.sex = 'f')],
    ['a string birth year', (data) => (data.people.me.birthYear = '1950')],
    ['a fractional birth year', (data) => (data.people.me.birthYear = 1950.5)],
    ['a null birthplace', (data) => (data.people.me.birthplace = null)],
    ['conditions not an array', (data) => (data.people.me.conditions = null)],
    ['sourceIds with a number', (data) => (data.people.me.sourceIds = [1])],
    ['a condition without certainty', (data) => delete data.people.aunt.conditions[0].certainty],
    ['a condition with a bad heritability', (data) => (data.people.aunt.conditions[0].heritability = 'yes')],
    ['a negative age', (data) => (data.people.aunt.conditions[0].ageAtDeath = -1)],
    ['an empty person id', (data) => (data.people.me.id = '')],
    ['a person id that differs from its key', (data) => (data.people.me.id = 'someone-else')],
  ])('fails with invalid-schema for %s', (_label, change) => {
    expectSchemaError(exportedWith(change));
  });

  it('fails with invalid-schema for a link to an unknown person', () => {
    expectSchemaError(exportedWith((data) => data.parentLinks.push({ parentId: 'ghost', childId: 'me' })));
    expectSchemaError(exportedWith((data) => data.parentLinks.push({ parentId: 'gm', childId: 'ghost' })));
  });

  it('fails with invalid-schema for a child with more than two parents', () => {
    expectSchemaError(exportedWith((data) => data.parentLinks.push({ parentId: 'aunt', childId: 'me' })));
  });

  it('fails with invalid-schema for a duplicate link', () => {
    expectSchemaError(exportedWith((data) => data.parentLinks.push({ parentId: 'gm', childId: 'me' })));
  });

  it('fails with invalid-schema for a cycle', () => {
    // gm → me (existing) → aunt → gm; nobody gets a third parent, so only the cycle is wrong.
    expectSchemaError(
      exportedWith((data) =>
        data.parentLinks.push({ parentId: 'me', childId: 'aunt' }, { parentId: 'aunt', childId: 'gm' }),
      ),
    );
    expectSchemaError(
      exportedWith((data) => {
        data.parentLinks = [
          { parentId: 'gm', childId: 'aunt' },
          { parentId: 'aunt', childId: 'gf' },
          { parentId: 'gf', childId: 'gm' },
        ];
      }),
    );
  });

  it('fails with invalid-schema for a self-link', () => {
    expectSchemaError(exportedWith((data) => data.parentLinks.push({ parentId: 'aunt', childId: 'aunt' })));
  });

  it('fails with invalid-schema for a meId that is not a person', () => {
    expectSchemaError(exportedWith((data) => (data.meId = 'ghost')));
  });
});
