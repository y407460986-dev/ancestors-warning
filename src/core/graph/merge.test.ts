import { describe, expect, it } from 'vitest';
import { addParentLink, addPerson, createFamily, mergePeople, setMe } from './index';
import type { Family, GraphErrorCode, PersonInput, Result } from './index';
import { build, deepFreeze, input, unwrap } from './test-fixtures';

function expectError(result: Result<Family>, code: GraphErrorCode): void {
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.error.code).toBe(code);
}

function familyOf(people: Record<string, Partial<PersonInput>>, links: readonly string[] = []): Family {
  let family = createFamily();
  for (const [id, overrides] of Object.entries(people)) family = unwrap(addPerson(family, id, input(overrides)));
  for (const link of links) {
    const [parentId = '', childId = ''] = link.split('>');
    family = unwrap(addParentLink(family, parentId, childId));
  }
  return family;
}

describe('mergePeople (G7)', () => {
  it('fails with unknown-person when either id is missing', () => {
    const family = build(['a']);
    expectError(mergePeople(family, 'a', 'nobody'), 'unknown-person');
    expectError(mergePeople(family, 'nobody', 'a'), 'unknown-person');
  });

  it('fails with self-link when keep and drop are the same', () => {
    expectError(mergePeople(build(['a']), 'a', 'a'), 'self-link');
  });

  it('moves every link that mentions drop to keep and removes duplicates', () => {
    // keep and drop share the parent m; drop also has the child k.
    const family = build(['m', 'keep', 'drop', 'k'], ['m>keep', 'm>drop', 'drop>k']);
    const merged = unwrap(mergePeople(family, 'keep', 'drop'));
    expect(merged.parentLinks).toStrictEqual([
      { parentId: 'm', childId: 'keep' },
      { parentId: 'keep', childId: 'k' },
    ]);
  });

  it("keeps keep's fields and fills missing optional fields from drop", () => {
    const family = familyOf({
      keep: { name: 'Abel Byrne', sex: 'male', living: false, birthYear: 1862 },
      drop: {
        name: 'A. Byrne',
        sex: 'unknown',
        living: true,
        birthYear: 1863,
        deathYear: 1923,
        birthplace: 'Cork',
        placeholder: false,
      },
    });
    const merged = unwrap(mergePeople(family, 'keep', 'drop'));
    expect(merged.people.keep).toStrictEqual({
      id: 'keep',
      name: 'Abel Byrne',
      sex: 'male',
      living: false,
      birthYear: 1862,
      deathYear: 1923,
      birthplace: 'Cork',
      placeholder: false,
      conditions: [],
      sourceIds: [],
    });
  });

  it('combines conditions (by id, keep first) and sourceIds without duplicates', () => {
    const family = familyOf({
      keep: {
        conditions: [{ id: 'c1', originalText: 'dropsy', certainty: 'confirmed' }],
        sourceIds: ['s1', 's2'],
      },
      drop: {
        conditions: [
          { id: 'c1', originalText: 'dropsy (copy)', certainty: 'possible' },
          { id: 'c2', originalText: 'apoplexy', certainty: 'probable' },
        ],
        sourceIds: ['s2', 's3'],
      },
    });
    const merged = unwrap(mergePeople(family, 'keep', 'drop'));
    expect(merged.people.keep?.conditions).toStrictEqual([
      { id: 'c1', originalText: 'dropsy', certainty: 'confirmed' },
      { id: 'c2', originalText: 'apoplexy', certainty: 'probable' },
    ]);
    expect(merged.people.keep?.sourceIds).toStrictEqual(['s1', 's2', 's3']);
  });

  it('moves meId to keep and deletes drop', () => {
    const family = unwrap(setMe(build(['keep', 'drop']), 'drop'));
    const merged = unwrap(mergePeople(family, 'keep', 'drop'));
    expect(merged.meId).toBe('keep');
    expect(Object.keys(merged.people)).toEqual(['keep']);
  });

  it('leaves meId alone when it is someone else', () => {
    const family = unwrap(setMe(build(['me', 'keep', 'drop']), 'me'));
    expect(unwrap(mergePeople(family, 'keep', 'drop')).meId).toBe('me');
  });

  it('fails with too-many-parents when the merged child would have three parents, leaving the input unchanged', () => {
    const family = deepFreeze(build(['m', 'f', 'x', 'keep', 'drop'], ['m>keep', 'f>keep', 'x>drop']));
    const snapshot = structuredClone(family);
    expectError(mergePeople(family, 'keep', 'drop'), 'too-many-parents');
    expect(family).toStrictEqual(snapshot);
  });

  it('fails with cycle when drop is an ancestor of keep', () => {
    const family = deepFreeze(build(['drop', 'mid', 'keep'], ['drop>mid', 'mid>keep']));
    const snapshot = structuredClone(family);
    expectError(mergePeople(family, 'keep', 'drop'), 'cycle');
    expect(family).toStrictEqual(snapshot);
  });

  it('fails with cycle when keep and drop are parent and child', () => {
    expectError(mergePeople(build(['p', 'c'], ['p>c']), 'p', 'c'), 'cycle');
    expectError(mergePeople(build(['p', 'c'], ['p>c']), 'c', 'p'), 'cycle');
  });
});
