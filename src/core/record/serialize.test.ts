import { describe, expect, it } from 'vitest';
import { FIELD_KEYS } from '../certificate';
import { createFamily } from '../graph';
import { createRecord, exportRecord, importRecord } from './index';
import type { FamilyRecord } from './index';
import { emptyFields, errorCode, familyOf, fieldsWith, unwrap } from './test-fixtures';

function recordWithSource(): FamilyRecord {
  const family = familyOf({ me: { name: 'Fictional Me', living: true } }, [], 'me');
  const me = family.people.me!;
  return {
    version: 1,
    family: {
      ...family,
      people: {
        me: {
          ...me,
          sourceIds: ['s1'],
          conditions: [{ id: 'c1', originalText: 'dropsy', certainty: 'confirmed', sourceId: 's1' }],
        },
      },
    },
    sources: { s1: { id: 's1', kind: 'certificate', fileName: 'scan.jpg', fields: fieldsWith({ fullName: 'A' }) } },
  };
}

/** The exported text of a valid record, changed by `edit`. */
function edited(edit: (data: Record<string, any>) => void): string {
  const data = JSON.parse(exportRecord(recordWithSource()));
  edit(data);
  return JSON.stringify(data);
}

describe('R1 createRecord', () => {
  it('returns version 1, an empty family and no sources', () => {
    expect(createRecord()).toStrictEqual({ version: 1, family: createFamily(), sources: {} });
  });

  it('returns a new object each time', () => {
    const a = createRecord();
    expect(createRecord()).not.toBe(a);
    expect(createRecord().family).not.toBe(a.family);
  });
});

describe('R2 export / import', () => {
  it('exports a JSON string that imports back to an equal record', () => {
    const record = recordWithSource();
    const json = exportRecord(record);
    expect(typeof json).toBe('string');
    expect(JSON.parse(json)).toEqual(record);
    expect(unwrap(importRecord(json))).toStrictEqual(record);
    expect(unwrap(importRecord(exportRecord(createRecord())))).toStrictEqual(createRecord());
  });

  it('fails with invalid-json for text that does not parse', () => {
    for (const text of ['', '{', 'nope', '{"version":1,}']) expect(errorCode(importRecord(text))).toBe('invalid-json');
  });

  it('fails with invalid-schema unless the value is an object with exactly version, family and sources', () => {
    for (const text of ['null', '[]', '1', '"record"', 'true']) expect(errorCode(importRecord(text))).toBe('invalid-schema');
    expect(errorCode(importRecord(edited((d) => delete d.sources)))).toBe('invalid-schema');
    expect(errorCode(importRecord(edited((d) => delete d.family)))).toBe('invalid-schema');
    expect(errorCode(importRecord(edited((d) => delete d.version)))).toBe('invalid-schema');
    expect(errorCode(importRecord(edited((d) => (d.extra = 1))))).toBe('invalid-schema');
  });

  it('fails with invalid-schema when version is not 1', () => {
    for (const version of [2, '1', 0, null]) {
      expect(errorCode(importRecord(edited((d) => (d.version = version))))).toBe('invalid-schema');
    }
  });

  it('fails with invalid-schema when the family does not import', () => {
    expect(errorCode(importRecord(edited((d) => (d.family = null))))).toBe('invalid-schema');
    expect(errorCode(importRecord(edited((d) => (d.family.version = 2))))).toBe('invalid-schema');
    expect(errorCode(importRecord(edited((d) => (d.family.meId = 'nobody'))))).toBe('invalid-schema');
    expect(errorCode(importRecord(edited((d) => d.family.parentLinks.push({ parentId: 'me', childId: 'me' }))))).toBe(
      'invalid-schema',
    );
  });

  it('fails with invalid-schema when sources is not a plain object', () => {
    for (const sources of [null, [], 'x', 3]) {
      expect(errorCode(importRecord(edited((d) => (d.sources = sources))))).toBe('invalid-schema');
    }
  });

  it('fails with invalid-schema when a source does not have exactly id, kind, fileName and fields', () => {
    expect(errorCode(importRecord(edited((d) => delete d.sources.s1.fileName)))).toBe('invalid-schema');
    expect(errorCode(importRecord(edited((d) => (d.sources.s1.image = 'data:'))))).toBe('invalid-schema');
    expect(errorCode(importRecord(edited((d) => (d.sources.s1 = null))))).toBe('invalid-schema');
    expect(errorCode(importRecord(edited((d) => (d.sources.s1 = []))))).toBe('invalid-schema');
  });

  it('fails with invalid-schema for a wrong id, kind or fileName', () => {
    expect(errorCode(importRecord(edited((d) => (d.sources.s1.id = 's2'))))).toBe('invalid-schema');
    expect(errorCode(importRecord(edited((d) => (d.sources.s1.kind = 'interview'))))).toBe('invalid-schema');
    expect(errorCode(importRecord(edited((d) => (d.sources.s1.fileName = null))))).toBe('invalid-schema');
    expect(errorCode(importRecord(edited((d) => (d.sources.s1.fileName = 3))))).toBe('invalid-schema');
  });

  it('fails with invalid-schema unless fields has exactly the 12 field keys with string values', () => {
    expect(errorCode(importRecord(edited((d) => delete d.sources.s1.fields.sex)))).toBe('invalid-schema');
    expect(errorCode(importRecord(edited((d) => (d.sources.s1.fields.occupation = ''))))).toBe('invalid-schema');
    expect(errorCode(importRecord(edited((d) => (d.sources.s1.fields.age = 80))))).toBe('invalid-schema');
    expect(errorCode(importRecord(edited((d) => (d.sources.s1.fields = null))))).toBe('invalid-schema');
    expect(errorCode(importRecord(edited((d) => (d.sources.s1.fields = [...FIELD_KEYS]))))).toBe('invalid-schema');
  });

  it('fails with invalid-schema when a sourceIds entry or a condition sourceId names no source', () => {
    expect(errorCode(importRecord(edited((d) => (d.family.people.me.sourceIds = ['s1', 'gone']))))).toBe(
      'invalid-schema',
    );
    expect(errorCode(importRecord(edited((d) => (d.family.people.me.conditions[0].sourceId = 'gone'))))).toBe(
      'invalid-schema',
    );
    expect(errorCode(importRecord(edited((d) => (d.sources = {}))))).toBe('invalid-schema');
  });

  it('allows a source that nobody refers to', () => {
    const record: FamilyRecord = {
      ...createRecord(),
      sources: { lonely: { id: 'lonely', kind: 'certificate', fileName: '', fields: emptyFields() } },
    };
    expect(unwrap(importRecord(exportRecord(record)))).toStrictEqual(record);
  });

  it('keeps ids such as "__proto__" as ordinary keys', () => {
    const record: FamilyRecord = {
      ...createRecord(),
      sources: Object.fromEntries([
        ['__proto__', { id: '__proto__', kind: 'certificate' as const, fileName: '', fields: emptyFields() }],
      ]),
    };
    const imported = unwrap(importRecord(exportRecord(record)));
    expect(Object.hasOwn(imported.sources, '__proto__')).toBe(true);
    expect(Object.getPrototypeOf(imported.sources)).toBe(Object.prototype);
    expect(imported).toStrictEqual(record);
  });
});
