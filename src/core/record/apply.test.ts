import { describe, expect, it } from 'vitest';
import { parentsOf } from '../graph';
import type { Family } from '../graph';
import { applyCertificate, createRecord, exportRecord, importRecord } from './index';
import type { CertificatePlan, FamilyRecord } from './index';
import { KANE_OCR_FIELDS, deepFreeze, errorCode, familyOf, fieldsWith, input, snapshot, unwrap } from './test-fixtures';

/** Me, my mother and my maternal grandmother (fictional). */
function baseRecord(): FamilyRecord {
  const family: Family = familyOf(
    {
      me: { name: 'Fictional Me', sex: 'female', birthYear: 1990, living: true },
      mum: { name: 'Fictional Mum', sex: 'female', birthYear: 1960 },
      gran: { name: 'Fictional Gran', sex: 'female', birthYear: 1880 },
    },
    ['mum>me', 'gran>mum'],
    'me',
  );
  return { ...createRecord(), family };
}

const KANE = { ...KANE_OCR_FIELDS, fullName: 'Margaret W. Kane', fatherName: 'John Kane', motherMaidenName: 'Mary Doe' };

function kanePlan(overrides: Partial<CertificatePlan> = {}): CertificatePlan {
  return {
    sourceId: 's1',
    fileName: 'kane.jpg',
    fields: KANE,
    deceased: {
      kind: 'new',
      id: 'kane',
      person: input({ name: 'Margaret W. Kane', sex: 'female', birthYear: 1832, deathYear: 1912 }),
      link: { anchorId: 'gran', relation: 'parent' },
    },
    father: { kind: 'new', id: 'john', person: input({ name: 'John Kane', sex: 'male' }) },
    mother: { kind: 'new', id: 'mary', person: input({ name: 'Mary Doe', sex: 'female' }) },
    conditions: [{ id: 'c1', originalText: 'Cardiac dilatation', certainty: 'confirmed', ageAtDeath: 80 }],
    ...overrides,
  };
}

describe('R11 applyCertificate', () => {
  it('adds the deceased (linked), the conditions, both parents and the source', () => {
    const record = unwrap(applyCertificate(baseRecord(), kanePlan()));
    const { people } = record.family;
    expect(people.kane).toStrictEqual({
      id: 'kane',
      name: 'Margaret W. Kane',
      sex: 'female',
      living: false,
      birthYear: 1832,
      deathYear: 1912,
      conditions: [{ id: 'c1', originalText: 'Cardiac dilatation', certainty: 'confirmed', ageAtDeath: 80, sourceId: 's1' }],
      sourceIds: ['s1'],
    });
    expect(people.john!.sourceIds).toEqual(['s1']);
    expect(people.mary!.sourceIds).toEqual(['s1']);
    expect(parentsOf(record.family, 'gran')).toEqual(['kane']);
    expect(parentsOf(record.family, 'kane')).toEqual(['john', 'mary']);
    expect(record.sources).toStrictEqual({ s1: { id: 's1', kind: 'certificate', fileName: 'kane.jpg', fields: KANE } });
    expect(unwrap(importRecord(exportRecord(record)))).toStrictEqual(record);
  });

  it('fails with duplicate-id when the source id is already used', () => {
    const once = unwrap(applyCertificate(baseRecord(), kanePlan()));
    expect(errorCode(applyCertificate(once, kanePlan({ deceased: { kind: 'existing', id: 'kane' }, father: null, mother: null, conditions: [] })))).toBe(
      'duplicate-id',
    );
  });

  it('adds a new deceased without a link through addPerson, and appends the source id', () => {
    const plan = kanePlan({
      deceased: { kind: 'new', id: 'kane', person: { ...input({ name: 'K' }), sourceIds: ['s1'] } },
      father: null,
      mother: null,
      conditions: [],
    });
    const record = unwrap(applyCertificate(baseRecord(), plan));
    expect(parentsOf(record.family, 'kane')).toEqual([]);
    expect(record.family.parentLinks).toEqual(baseRecord().family.parentLinks);
    // "Appended", even when already there (design.md C6).
    expect(record.family.people.kane!.sourceIds).toEqual(['s1', 's1']);
  });

  it('passes addRelative errors through for a new linked deceased', () => {
    const unknownAnchor = kanePlan({
      deceased: { kind: 'new', id: 'kane', person: input({ name: 'K' }), link: { anchorId: 'nobody', relation: 'parent' } },
    });
    expect(errorCode(applyCertificate(baseRecord(), unknownAnchor))).toBe('unknown-person');
    const duplicate = kanePlan({ deceased: { kind: 'new', id: 'mum', person: input({ name: 'K' }) } });
    expect(errorCode(applyCertificate(baseRecord(), duplicate))).toBe('duplicate-id');
    const tooYoung = kanePlan({
      deceased: { kind: 'new', id: 'kane', person: input({ name: 'K', birthYear: 1900 }), link: { anchorId: 'gran', relation: 'parent' } },
    });
    expect(errorCode(applyCertificate(baseRecord(), tooYoung))).toBe('parent-not-older');
  });

  it('a sibling link with placeholders lets the certificate parents replace them', () => {
    const plan = kanePlan({
      deceased: {
        kind: 'new',
        id: 'aunt',
        person: input({ name: 'Fictional Aunt', sex: 'female' }),
        link: { anchorId: 'mum', relation: 'sibling', placeholderIds: ['phF'] },
      },
      father: { kind: 'new', id: 'grandpa', person: input({ name: 'Fictional Grandpa', sex: 'male' }) },
      mother: { kind: 'existing', id: 'gran' },
      conditions: [],
    });
    const record = unwrap(applyCertificate(baseRecord(), plan));
    expect(Object.hasOwn(record.family.people, 'phF')).toBe(false);
    expect(parentsOf(record.family, 'aunt').sort()).toEqual(['gran', 'grandpa']);
    expect(parentsOf(record.family, 'mum').sort()).toEqual(['gran', 'grandpa']);
    expect(record.family.people.grandpa!.sourceIds).toEqual(['s1']);
    expect(Object.hasOwn(record.family.people.grandpa!, 'placeholder')).toBe(false);
    expect(record.family.people.gran!.sourceIds).toEqual(['s1']);
  });

  it('patches an existing deceased without overwriting anything', () => {
    const base = baseRecord();
    const record = unwrap(
      applyCertificate(base, kanePlan({ deceased: { kind: 'existing', id: 'gran' }, father: null, mother: null, conditions: [] })),
    );
    // gran had a name, sex and birth year: only the death year, birthplace, living and the source are added.
    expect(record.family.people.gran).toStrictEqual({
      ...base.family.people.gran!,
      living: false,
      deathYear: 1912,
      birthplace: 'Forland',
      sourceIds: ['s1'],
    });
  });

  it('fills the sex of an existing deceased only when it is unknown', () => {
    const base = baseRecord();
    const family = familyOf({ x: { name: 'X', living: true, sex: 'unknown' }, y: { name: 'Y', sex: 'male' } });
    const record: FamilyRecord = { ...base, family };
    const plan = (id: string) => kanePlan({ deceased: { kind: 'existing', id }, father: null, mother: null, conditions: [] });
    expect(unwrap(applyCertificate(record, plan('x'))).family.people.x).toMatchObject({ sex: 'female', living: false, birthYear: 1832 });
    expect(unwrap(applyCertificate(record, plan('y'))).family.people.y!.sex).toBe('male');
    const unknownSex = kanePlan({ fields: { ...KANE, sex: '?' }, deceased: { kind: 'existing', id: 'x' }, father: null, mother: null, conditions: [] });
    expect(unwrap(applyCertificate(record, unknownSex)).family.people.x!.sex).toBe('unknown');
  });

  it('does not append the source id twice to an existing person, and ignores a link there (design.md C7)', () => {
    const base = baseRecord();
    const withSource: FamilyRecord = {
      family: { ...base.family, people: { ...base.family.people, gran: { ...base.family.people.gran!, sourceIds: ['s1'] } } },
      sources: {},
      version: 1,
    };
    const plan = kanePlan({
      deceased: { kind: 'existing', id: 'gran', link: { anchorId: 'me', relation: 'child' } },
      father: null,
      mother: null,
      conditions: [],
    });
    const record = unwrap(applyCertificate(withSource, plan));
    expect(record.family.people.gran!.sourceIds).toEqual(['s1']);
    expect(record.family.parentLinks).toEqual(base.family.parentLinks);
  });

  it('fails with unknown-person for an unknown existing deceased, father or mother', () => {
    expect(errorCode(applyCertificate(baseRecord(), kanePlan({ deceased: { kind: 'existing', id: 'nobody' } })))).toBe('unknown-person');
    expect(errorCode(applyCertificate(baseRecord(), kanePlan({ father: { kind: 'existing', id: 'nobody' } })))).toBe('unknown-person');
    expect(errorCode(applyCertificate(baseRecord(), kanePlan({ mother: { kind: 'existing', id: 'nobody' } })))).toBe('unknown-person');
  });

  it('fails with duplicate-id for a condition id used by the deceased or twice in the plan', () => {
    const condition = { id: 'c1', originalText: 'x', certainty: 'possible' as const };
    expect(errorCode(applyCertificate(baseRecord(), kanePlan({ conditions: [condition, { ...condition }] })))).toBe('duplicate-id');
    const base = baseRecord();
    const used: FamilyRecord = {
      ...base,
      family: { ...base.family, people: { ...base.family.people, gran: { ...base.family.people.gran!, conditions: [condition] } } },
    };
    expect(errorCode(applyCertificate(used, kanePlan({ deceased: { kind: 'existing', id: 'gran' }, conditions: [condition] })))).toBe(
      'duplicate-id',
    );
  });

  it('fails with invalid-schema for an invalid condition, after the id checks (design.md C8)', () => {
    const bad = { id: 'c2', originalText: 'x', certainty: 'possible' as const, ageAtDeath: -1 };
    expect(errorCode(applyCertificate(baseRecord(), kanePlan({ conditions: [bad] })))).toBe('invalid-schema');
    expect(errorCode(applyCertificate(baseRecord(), kanePlan({ conditions: [{ ...bad, id: '' }] })))).toBe('invalid-schema');
    const repeated = { id: 'c3', originalText: 'y', certainty: 'possible' as const };
    expect(errorCode(applyCertificate(baseRecord(), kanePlan({ conditions: [bad, repeated, repeated] })))).toBe('duplicate-id');
  });

  it('adds an existing father, then links him (self-link for the deceased themselves)', () => {
    const plan = kanePlan({ father: { kind: 'existing', id: 'kane' } });
    expect(errorCode(applyCertificate(baseRecord(), plan))).toBe('self-link');
    const newSame = kanePlan({ father: { kind: 'new', id: 'kane', person: input({ name: 'J' }) } });
    expect(errorCode(applyCertificate(baseRecord(), newSame))).toBe('duplicate-id');
  });

  it('passes link errors through for the parents (too-many-parents, cycle)', () => {
    const twoParents = kanePlan({
      deceased: { kind: 'existing', id: 'me' },
      father: { kind: 'new', id: 'dad', person: input({ name: 'Dad', sex: 'male' }) },
      mother: { kind: 'new', id: 'mum2', person: input({ name: 'Mum 2', sex: 'female' }) },
      conditions: [],
    });
    expect(errorCode(applyCertificate(baseRecord(), twoParents))).toBe('too-many-parents');
    const cycle = kanePlan({ deceased: { kind: 'existing', id: 'gran' }, father: { kind: 'existing', id: 'me' }, mother: null, conditions: [] });
    expect(errorCode(applyCertificate(baseRecord(), cycle))).toBe('cycle');
  });

  it('stores only the 12 field keys, and fails with invalid-schema for out-of-type fields (design.md C5)', () => {
    const extra = { ...KANE, image: 'data:image/jpeg;base64,...' } as unknown as CertificatePlan['fields'];
    const record = unwrap(applyCertificate(baseRecord(), kanePlan({ fields: extra })));
    expect(record.sources.s1!.fields).toStrictEqual(KANE);
    const missing = { ...KANE } as Partial<CertificatePlan['fields']>;
    delete missing.sex;
    expect(errorCode(applyCertificate(baseRecord(), kanePlan({ fields: missing as CertificatePlan['fields'] })))).toBe('invalid-schema');
    expect(errorCode(applyCertificate(baseRecord(), kanePlan({ fileName: 3 as unknown as string })))).toBe('invalid-schema');
  });

  it('is all or nothing, and never mutates its inputs', () => {
    const record = deepFreeze(baseRecord());
    const before = snapshot(record);
    const failing = deepFreeze(kanePlan({ mother: { kind: 'existing', id: 'nobody' } }));
    const result = applyCertificate(record, failing);
    expect(result).toStrictEqual({ ok: false, error: { code: 'unknown-person', message: expect.any(String) } });
    expect(record).toStrictEqual(before);
    const plan = deepFreeze(kanePlan());
    expect(applyCertificate(record, plan).ok).toBe(true);
    expect(record).toStrictEqual(before);
  });

  it('keeps the existing sources and accepts empty field texts', () => {
    const first = unwrap(applyCertificate(baseRecord(), kanePlan()));
    const second = unwrap(
      applyCertificate(
        first,
        kanePlan({
          sourceId: 's2',
          fileName: '',
          fields: fieldsWith({}),
          deceased: { kind: 'existing', id: 'kane' },
          father: { kind: 'existing', id: 'john' },
          mother: null,
          conditions: [],
        }),
      ),
    );
    expect(Object.keys(second.sources)).toEqual(['s1', 's2']);
    expect(second.family.people.kane!.sourceIds).toEqual(['s1', 's2']);
    expect(second.family.people.john!.sourceIds).toEqual(['s1', 's2']);
    expect(second.family.parentLinks).toEqual(first.family.parentLinks);
  });
});
