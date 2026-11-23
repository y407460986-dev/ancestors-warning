// Property-based tests P1–P6 of design.md ("Correctness Properties").
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { FIELD_KEYS } from '../certificate';
import type { FieldKey } from '../certificate';
import { addParentLink, addPerson, createFamily, exportFamily, importFamily, relationshipCoefficient, setMe } from '../graph';
import type { Certainty, Family, GraphErrorCode, PersonId, PersonInput, Sex } from '../graph';
import { findTermsInText, getGlossary } from '../glossary';
import {
  addRelative,
  applyCertificate,
  attachParent,
  certificatePeople,
  conditionFromDraft,
  createRecord,
  draftConditions,
  exportRecord,
  importRecord,
  kinshipOf,
  parseSex,
  proposeFromCertificate,
} from './index';
import type { CertificatePlan, ConditionDraft, FamilyRecord, PersonChoice, Relation } from './index';
import { deepFreeze, snapshot, unwrap } from './test-fixtures';

// ---------------------------------------------------------------------------------------------------------------
// Generators. Operations refer to people by a `Ref`: usually "the n-th person now in the family" (resolved when the
// operation runs), sometimes a raw id that may not exist. New people get ids from a pool, so ids sometimes collide.
// ---------------------------------------------------------------------------------------------------------------

const GRAPH_ERROR_CODES: readonly GraphErrorCode[] = [
  'unknown-person',
  'duplicate-id',
  'self-link',
  'duplicate-link',
  'too-many-parents',
  'cycle',
  'parent-not-older',
  'invalid-json',
  'invalid-schema',
];

const NEW_IDS = [...'abcdefghijklmnopqrstuvwxyz'].map((letter) => `p-${letter}`).concat(['me', '__proto__']);
const newIdArb = fc.constantFrom(...NEW_IDS);
type Ref = { pick: number } | { id: PersonId };
const refArb: fc.Arbitrary<Ref> = fc.oneof(
  { weight: 5, arbitrary: fc.nat().map((pick): Ref => ({ pick })) },
  { weight: 1, arbitrary: fc.constantFrom('nobody', 'p-a', '__proto__').map((id): Ref => ({ id })) },
);

function resolve(family: Family, ref: Ref): PersonId {
  if ('id' in ref) return ref.id;
  const ids = Object.keys(family.people).sort();
  return ids.length === 0 ? 'nobody' : (ids[ref.pick % ids.length] as PersonId);
}

const NAMES = ['Fictional Ann', 'fictional ann.', 'Fictional Bo', 'Fictional Cy', 'Fictional Dee', 'Unknown father', ' '];
const sexArb = fc.constantFrom<Sex>('female', 'male', 'unknown');
const certaintyArb = fc.constantFrom<Certainty>('confirmed', 'probable', 'possible');

const personArb: fc.Arbitrary<PersonInput> = fc
  .record(
    {
      name: fc.constantFrom(...NAMES),
      sex: sexArb,
      living: fc.boolean(),
      birthYear: fc.integer({ min: 1800, max: 2020 }),
      deathYear: fc.integer({ min: 1850, max: 2025 }),
      birthplace: fc.constantFrom('Ohio', 'Ireland', ''),
      placeholder: fc.boolean(),
    },
    { requiredKeys: ['name', 'sex', 'living'], noNullPrototype: true },
  )
  .map((person) => person as PersonInput);

const FIELD_TEXTS = ['', 'Female', 'Male', 'F', 'Margaret W. Kane', 'John Kane', 'Fictional Ann', 'March 15th 1832', '1912',
  '80 2', 'Ireland', 'dropsy', 'Carcinoma of colon, apoplexy', 'consumpton', 'Canli Candiae dilitatin 2ds', '  '];
const fieldTextArb = fc.oneof(fc.constantFrom(...FIELD_TEXTS), fc.string({ maxLength: 12 }));
// Left free to use null-prototype objects: applyCertificate must copy the texts into a plain object.
const fieldsArb: fc.Arbitrary<Record<FieldKey, string>> = fc.record(
  Object.fromEntries(FIELD_KEYS.map((key) => [key, fieldTextArb])) as Record<FieldKey, fc.Arbitrary<string>>,
);

const relationArb = fc.constantFrom<Relation>('parent', 'child', 'sibling');
const placeholderIdsArb = fc.option(fc.array(fc.oneof(newIdArb, fc.constantFrom('ph1', 'ph2', 'ph3', 'ph4')), { maxLength: 3 }), {
  nil: undefined,
});

type ChoiceSpec = { kind: 'existing'; ref: Ref } | { kind: 'new'; id: PersonId; person: PersonInput };
const choiceArb: fc.Arbitrary<ChoiceSpec> = fc.oneof(
  refArb.map((ref): ChoiceSpec => ({ kind: 'existing', ref })),
  fc.record({ id: newIdArb, person: personArb }).map(({ id, person }): ChoiceSpec => ({ kind: 'new', id, person })),
);

const conditionArb = fc
  .record(
    {
      id: fc.constantFrom('c1', 'c2', 'c3', 'c4', 'c5'),
      originalText: fc.constantFrom('dropsy', 'Cancer of the uterus', 'apoplexi', 'Family memory of sugar'),
      certainty: certaintyArb,
      category: fc.constantFrom('colorectal-cancer', 'other', 'injury'),
      ageAtDeath: fc.integer({ min: 0, max: 100 }),
      ageAtDiagnosis: fc.integer({ min: 0, max: 100 }),
    },
    { requiredKeys: ['id', 'originalText', 'certainty'], noNullPrototype: true },
  )
  .map((condition) => condition as CertificatePlan['conditions'][number]);

interface PlanSpec {
  sourceId: string;
  fileName: string;
  fields: Record<FieldKey, string>;
  deceased: ChoiceSpec;
  link?: { anchor: Ref; relation: Relation; placeholderIds?: PersonId[] };
  father: ChoiceSpec | null;
  mother: ChoiceSpec | null;
  conditions: CertificatePlan['conditions'];
}

const planArb: fc.Arbitrary<PlanSpec> = fc.record(
  {
    sourceId: fc.constantFrom('s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8'),
    fileName: fc.constantFrom('', 'kane.jpg', 'Margaret W. Kane, 1912'),
    fields: fieldsArb,
    deceased: choiceArb,
    link: fc.record(
      { anchor: refArb, relation: relationArb, placeholderIds: fc.array(fc.constantFrom('ph1', 'ph2', 'ph3', 'p-a'), { maxLength: 3 }) },
      { requiredKeys: ['anchor', 'relation'], noNullPrototype: true },
    ),
    father: fc.option(choiceArb, { nil: null }),
    mother: fc.option(choiceArb, { nil: null }),
    conditions: fc.array(conditionArb, { maxLength: 3 }),
  },
  { requiredKeys: ['sourceId', 'fileName', 'fields', 'deceased', 'father', 'mother', 'conditions'], noNullPrototype: true },
);

type OperationSpec =
  | { kind: 'addRelative'; anchor: Ref; relation: Relation; id: PersonId; person: PersonInput; placeholderIds?: PersonId[] }
  | { kind: 'attachParent'; parent: Ref; child: Ref }
  | { kind: 'applyCertificate'; plan: PlanSpec };

const operationArb: fc.Arbitrary<OperationSpec> = fc.oneof(
  {
    weight: 4,
    arbitrary: fc
      .record({ anchor: refArb, relation: relationArb, id: newIdArb, person: personArb, placeholderIds: placeholderIdsArb })
      .map((op): OperationSpec => {
        const { placeholderIds, ...rest } = op;
        return placeholderIds === undefined ? { kind: 'addRelative', ...rest } : { kind: 'addRelative', ...rest, placeholderIds };
      }),
  },
  { weight: 3, arbitrary: fc.record({ parent: refArb, child: refArb }).map((op): OperationSpec => ({ kind: 'attachParent', ...op })) },
  { weight: 3, arbitrary: planArb.map((plan): OperationSpec => ({ kind: 'applyCertificate', plan })) },
);

type Operation =
  | { kind: 'addRelative'; anchorId: PersonId; relation: Relation; id: PersonId; person: PersonInput; placeholderIds?: PersonId[] }
  | { kind: 'attachParent'; parentId: PersonId; childId: PersonId }
  | { kind: 'applyCertificate'; plan: CertificatePlan };

function resolveChoice(family: Family, choice: ChoiceSpec): PersonChoice {
  return choice.kind === 'existing' ? { kind: 'existing', id: resolve(family, choice.ref) } : choice;
}

/** The concrete operation for the record as it is now. */
function resolveOperation(record: FamilyRecord, spec: OperationSpec): Operation {
  const family = record.family;
  if (spec.kind === 'attachParent') {
    return { kind: 'attachParent', parentId: resolve(family, spec.parent), childId: resolve(family, spec.child) };
  }
  if (spec.kind === 'addRelative') {
    const { anchor, ...rest } = spec;
    return { ...rest, anchorId: resolve(family, anchor) };
  }
  const { link, deceased, father, mother, ...rest } = spec.plan;
  const choice = resolveChoice(family, deceased);
  const withLink =
    link === undefined
      ? choice
      : {
          ...choice,
          link: {
            anchorId: resolve(family, link.anchor),
            relation: link.relation,
            ...(link.placeholderIds === undefined ? {} : { placeholderIds: link.placeholderIds }),
          },
        };
  return {
    kind: 'applyCertificate',
    plan: {
      ...rest,
      deceased: withLink,
      father: father === null ? null : resolveChoice(family, father),
      mother: mother === null ? null : resolveChoice(family, mother),
    },
  };
}

function startRecord(): FamilyRecord {
  const me = unwrap(addPerson(createFamily(), 'me', { name: 'Fictional Me', sex: 'female', living: true, birthYear: 1990 }));
  return { ...createRecord(), family: unwrap(setMe(me, 'me')) };
}

type Step = { record: FamilyRecord; ok: true } | { record: FamilyRecord; ok: false; error: { code: GraphErrorCode; message: string } };

/** Runs one concrete operation; the record is replaced only when it succeeds. */
function run(record: FamilyRecord, op: Operation): Step & { result: unknown } {
  if (op.kind === 'applyCertificate') {
    const result = applyCertificate(record, op.plan);
    return result.ok ? { record: result.value, ok: true, result } : { record, ok: false, error: result.error, result };
  }
  const result =
    op.kind === 'attachParent'
      ? attachParent(record.family, op.parentId, op.childId)
      : addRelative(record.family, {
          anchorId: op.anchorId,
          relation: op.relation,
          id: op.id,
          person: op.person,
          ...(op.placeholderIds === undefined ? {} : { placeholderIds: op.placeholderIds }),
        });
  return result.ok
    ? { record: { ...record, family: result.value }, ok: true, result }
    : { record, ok: false, error: result.error, result };
}

function build(specs: readonly OperationSpec[]): FamilyRecord {
  return specs.reduce((record, spec) => run(record, resolveOperation(record, spec)).record, startRecord());
}

const opsArb = fc.array(operationArb, { maxLength: 25, size: 'max' });

/** Small random acyclic families: each person gets up to two parents among the earlier people. */
const smallFamilyArb: fc.Arbitrary<Family> = fc
  .integer({ min: 1, max: 10 })
  .chain((size) =>
    fc.tuple(
      fc.array(sexArb, { minLength: size, maxLength: size }),
      fc.array(fc.tuple(fc.nat(), fc.nat(), fc.integer({ min: 0, max: 2 })), { minLength: size, maxLength: size }),
    ),
  )
  .map(([sexes, parentPicks]) => {
    let family = createFamily();
    sexes.forEach((sex, i) => {
      family = unwrap(addPerson(family, `p${i}`, { name: `Fictional ${i}`, sex, living: false }));
    });
    parentPicks.forEach(([x, y, count], i) => {
      if (i === 0) return;
      for (const parent of [...new Set([x % i, y % i])].slice(0, count)) {
        const linked = addParentLink(family, `p${parent}`, `p${i}`);
        if (linked.ok) family = linked.value;
      }
    });
    return family;
  });

const GLOSSARY_WORDS = getGlossary().flatMap((entry) => [entry.term, ...entry.variants.slice(0, 2)]);
const textArb = fc
  .tuple(
    fc.array(
      fc.oneof(
        fc.constantFrom(...GLOSSARY_WORDS),
        fc.constantFrom('apoplexi', 'consumpton', 'diabetis', 'and', 'of', ',', 'Ca.', 'T.B.', 'the', '2ds'),
        fc.string({ maxLength: 8 }),
      ),
      { maxLength: 5 },
    ),
    fc.constantFrom('', ' ', '  \n', '\t'),
    fc.constantFrom('', ' ', ' \n'),
  )
  .map(([words, before, after]) => before + words.join(' ') + after);

const draftArb: fc.Arbitrary<ConditionDraft> = fc.oneof(
  fc.tuple(fc.string(), fc.constantFrom(...getGlossary())).map(([originalText, entry]): ConditionDraft => ({ originalText, status: 'exact', entry })),
  fc.tuple(fc.string(), fc.constantFrom(...getGlossary())).map(([originalText, entry]): ConditionDraft => ({ originalText, status: 'fuzzy', entry })),
  fc.string().map((originalText): ConditionDraft => ({ originalText, status: 'unknown' })),
);

const extraArb = fc.record(
  { certainty: certaintyArb, ageAtDiagnosis: fc.integer({ min: 0, max: 110 }), ageAtDeath: fc.integer({ min: 0, max: 110 }) },
  { requiredKeys: ['certainty'], noNullPrototype: true },
);

function hasUndefinedValue(value: unknown): boolean {
  if (value === undefined) return true;
  if (typeof value !== 'object' || value === null) return false;
  return Object.values(value).some(hasUndefinedValue);
}

// ---------------------------------------------------------------------------------------------------------------
// Properties
// ---------------------------------------------------------------------------------------------------------------

describe('family-record properties', () => {
  it('P1: importRecord(exportRecord(r)) is ok and deep-equals r (Requirements 1.2, 1.3, 1.12, 7.9)', () => {
    fc.assert(
      fc.property(opsArb, (ops) => {
        const record = build(ops);
        expect(hasUndefinedValue(record)).toBe(false);
        const imported = importRecord(exportRecord(record));
        expect(imported.ok).toBe(true);
        if (imported.ok) expect(imported.value).toStrictEqual(record);
      }),
      { numRuns: 200 },
    );
  });

  it('P2: no function mutates deep-frozen inputs, and a failure is only { ok: false, error } (Requirements 7.10, 8.2, 8.3)', () => {
    fc.assert(
      fc.property(opsArb, operationArb, fieldsArb, refArb, refArb, (ops, spec, fields, refA, refB) => {
        const record = deepFreeze(build(ops));
        const op = deepFreeze(resolveOperation(record, spec));
        const frozenFields = deepFreeze(fields);
        const before = snapshot(record);
        const opBefore = snapshot(op);
        const fieldsBefore = snapshot(frozenFields);

        const step = run(record, op);
        if (!step.ok) {
          expect(Object.keys(step.result as object).sort()).toEqual(['error', 'ok']);
          expect(Object.keys(step.error).sort()).toEqual(['code', 'message']);
          expect(GRAPH_ERROR_CODES).toContain(step.error.code);
          expect(typeof step.error.message).toBe('string');
          expect(step.record).toBe(record);
        }

        exportRecord(record);
        kinshipOf(record.family, resolve(record.family, refA), resolve(record.family, refB));
        certificatePeople(frozenFields);
        proposeFromCertificate(record.family, frozenFields);
        for (const key of FIELD_KEYS) {
          parseSex(frozenFields[key]);
          for (const draft of draftConditions(frozenFields[key])) {
            conditionFromDraft(deepFreeze(draft), deepFreeze({ certainty: 'possible' as const, ageAtDeath: 3 }));
          }
        }
        expect(record).toStrictEqual(before);
        // Generated objects may have a null prototype, which structuredClone does not keep: compare values only.
        expect(op).toEqual(opBefore);
        expect(frozenFields).toEqual(fieldsBefore);
      }),
      { numRuns: 150 },
    );
  });

  it('P3: after successful operations the family imports again and every source reference is grounded (Requirements 2.4, 2.9, 3.10, 7.2, 7.6, 7.8, 7.9)', () => {
    fc.assert(
      fc.property(opsArb, (specs) => {
        let record = startRecord();
        for (const spec of specs) {
          const step = run(record, resolveOperation(record, spec));
          if (!step.ok) continue;
          record = step.record;
          const family = importFamily(exportFamily(record.family));
          expect(family.ok).toBe(true);
          if (family.ok) expect(family.value).toStrictEqual(record.family);
          for (const person of Object.values(record.family.people)) {
            for (const sourceId of person.sourceIds) expect(Object.hasOwn(record.sources, sourceId)).toBe(true);
            for (const condition of person.conditions) {
              if (condition.sourceId !== undefined) expect(Object.hasOwn(record.sources, condition.sourceId)).toBe(true);
            }
          }
        }
      }),
      { numRuns: 200 },
    );
  });

  it('P4: kinship is self for one person, and not-blood exactly when the coefficient is 0 (Requirements 4.1–4.5)', () => {
    fc.assert(
      fc.property(smallFamilyArb, (family) => {
        const ids = Object.keys(family.people);
        for (const a of ids) {
          expect(kinshipOf(family, a, a)).toStrictEqual({ key: 'self', up: 0, down: 0 });
          for (const b of ids) {
            const kinship = kinshipOf(family, a, b);
            expect(kinship.key === 'not-blood').toBe(relationshipCoefficient(family, a, b) === 0);
            if (kinship.key === 'not-blood' || kinship.key === 'self') expect([kinship.up, kinship.down]).toEqual([0, 0]);
            const back = kinshipOf(family, b, a);
            expect(back.up + back.down).toBe(kinship.up + kinship.down);
          }
        }
      }),
      { numRuns: 400 },
    );
  });

  it('P5: every draft keeps the trimmed text, and exact drafts come from findTermsInText (Requirements 5.1–5.4)', () => {
    fc.assert(
      fc.property(textArb, (text) => {
        const drafts = draftConditions(text);
        const t = text.trim();
        if (t === '') expect(drafts).toEqual([]);
        const found = findTermsInText(t).map((result) => result.entry);
        const exact = drafts.filter((draft) => draft.status === 'exact');
        for (const draft of drafts) expect(draft.originalText).toBe(t);
        for (const draft of exact) expect(found).toContain(draft.entry);
        expect(new Set(exact.map((draft) => draft.entry?.term)).size).toBe(exact.length);
        if (exact.length < drafts.length) expect(drafts).toHaveLength(1);
      }),
    );
  });

  it('P6: conditions carry glossary data exactly for exact drafts, and no undefined values (Requirements 5.5, 5.6, 8.4)', () => {
    fc.assert(
      fc.property(draftArb, extraArb, (draft, extra) => {
        const condition = conditionFromDraft(draft, extra);
        expect(hasUndefinedValue(condition)).toBe(false);
        expect(condition.originalText).toBe(draft.originalText);
        expect(condition.certainty).toBe(extra.certainty);
        expect(condition.ageAtDiagnosis).toBe(extra.ageAtDiagnosis);
        expect(condition.ageAtDeath).toBe(extra.ageAtDeath);
        if (draft.status === 'exact') {
          expect(condition.modernTerm).toBe(draft.entry?.modernMeaning[0]);
          expect(condition.category).toBe(draft.entry?.category);
          expect(condition.heritability).toBe(draft.entry?.heritability);
        } else {
          for (const key of ['modernTerm', 'category', 'heritability']) expect(Object.hasOwn(condition, key)).toBe(false);
        }
      }),
    );
  });

  it('the generators reach the interesting outcomes (sanity check for P1–P3)', () => {
    const outcomes = new Set<string>();
    let largest = 0;
    let placeholdersReplaced = 0;
    fc.assert(
      fc.property(opsArb, (specs) => {
        let record = startRecord();
        for (const spec of specs) {
          const op = resolveOperation(record, spec);
          const step = run(record, op);
          outcomes.add(`${op.kind}:${step.ok ? 'ok' : step.error.code}`);
          const before = record.family.people;
          const after = step.record.family.people;
          if (Object.values(before).some((person) => person.placeholder === true && !Object.hasOwn(after, person.id))) {
            placeholdersReplaced++;
          }
          record = step.record;
        }
        largest = Math.max(largest, Object.keys(record.family.people).length);
      }),
      { numRuns: 300, seed: 20261123 },
    );
    for (const expected of [
      'addRelative:ok',
      'addRelative:duplicate-id',
      'addRelative:invalid-schema',
      'attachParent:ok',
      'attachParent:too-many-parents',
      'attachParent:cycle',
      'applyCertificate:ok',
      'applyCertificate:duplicate-id',
      'applyCertificate:unknown-person',
    ]) {
      expect(outcomes).toContain(expected);
    }
    expect(placeholdersReplaced).toBeGreaterThan(0);
    expect(largest).toBeGreaterThanOrEqual(10);
  });
});
