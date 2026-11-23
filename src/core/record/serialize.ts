// R1 createRecord and R2 export / import of the whole family record ("Export my family record").
// The text stays on the user's device; nothing here touches the network.
import { FIELD_KEYS } from '../certificate';
import type { FieldKey } from '../certificate';
import { createFamily, importFamily } from '../graph';
import type { Family, Result } from '../graph';
import { fail, ok, quoteId } from './result';
import { hasExactKeys, isPlainObject } from './text';
import type { CertificateSource, FamilyRecord, SourceId } from './types';

const RECORD_KEYS = ['version', 'family', 'sources'] as const;
const SOURCE_KEYS = ['id', 'kind', 'fileName', 'fields'] as const;

/** R1. */
export function createRecord(): FamilyRecord {
  return { version: 1, family: createFamily(), sources: {} };
}

/** R2: a JSON string; `importRecord` reads it back to an equal record. */
export function exportRecord(record: FamilyRecord): string {
  return JSON.stringify(record, null, 2);
}

type Check<T> = { ok: true; value: T } | { ok: false; message: string };

/** A source's 12 field texts, copied in FIELD_KEYS order; a message when they are not exactly the 12 strings. */
export function checkFields(value: unknown, path: string): Check<Record<FieldKey, string>> {
  if (!isPlainObject(value) || !hasExactKeys(value, FIELD_KEYS)) {
    return { ok: false, message: `${path} must have exactly the 12 certificate field keys.` };
  }
  const fields: Partial<Record<FieldKey, string>> = {};
  for (const key of FIELD_KEYS) {
    const text = value[key];
    if (typeof text !== 'string') return { ok: false, message: `${path}.${key} must be a string.` };
    fields[key] = text;
  }
  return { ok: true, value: fields as Record<FieldKey, string> };
}

function checkSource(key: string, value: unknown): Check<CertificateSource> {
  const path = `sources[${quoteId(key)}]`;
  if (!isPlainObject(value) || !hasExactKeys(value, SOURCE_KEYS)) {
    return { ok: false, message: `${path} must have exactly the keys id, kind, fileName and fields.` };
  }
  if (value.id !== key) return { ok: false, message: `${path}.id must equal its key in sources.` };
  if (value.kind !== 'certificate') return { ok: false, message: `${path}.kind must be "certificate".` };
  if (typeof value.fileName !== 'string') return { ok: false, message: `${path}.fileName must be a string.` };
  const fields = checkFields(value.fields, `${path}.fields`);
  if (!fields.ok) return fields;
  return { ok: true, value: { id: key, kind: 'certificate', fileName: value.fileName, fields: fields.value } };
}

/** The first person `sourceIds` entry or condition `sourceId` that names no source, as a message. */
function missingSource(family: Family, sources: Record<SourceId, CertificateSource>): string | null {
  for (const [personId, person] of Object.entries(family.people)) {
    for (const sourceId of person.sourceIds) {
      if (!Object.hasOwn(sources, sourceId)) {
        return `people[${quoteId(personId)}].sourceIds names ${quoteId(sourceId)}, which is not in sources.`;
      }
    }
    for (const condition of person.conditions) {
      if (condition.sourceId !== undefined && !Object.hasOwn(sources, condition.sourceId)) {
        return (
          `people[${quoteId(personId)}] condition ${quoteId(condition.id)} names source ` +
          `${quoteId(condition.sourceId)}, which is not in sources.`
        );
      }
    }
  }
  return null;
}

/** R2, checks in the contract's order. */
export function importRecord(json: string): Result<FamilyRecord> {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return fail('invalid-json', 'The text is not valid JSON.');
  }

  if (!isPlainObject(data) || !hasExactKeys(data, RECORD_KEYS)) {
    return fail('invalid-schema', 'A family record must be an object with exactly version, family and sources.');
  }
  if (data.version !== 1) return fail('invalid-schema', 'version must be 1.');

  const family = importFamily(JSON.stringify(data.family));
  if (!family.ok) return fail('invalid-schema', `family: ${family.error.message}`);

  if (!isPlainObject(data.sources)) return fail('invalid-schema', 'sources must be an object.');
  const entries: Array<[SourceId, CertificateSource]> = [];
  for (const [key, raw] of Object.entries(data.sources)) {
    const checked = checkSource(key, raw);
    if (!checked.ok) return fail('invalid-schema', checked.message);
    entries.push([key, checked.value]);
  }
  // Object.fromEntries defines own properties, so an id such as "__proto__" stays an ordinary key.
  const sources: Record<SourceId, CertificateSource> = Object.fromEntries(entries);

  const missing = missingSource(family.value, sources);
  if (missing !== null) return fail('invalid-schema', missing);

  return ok({ version: 1, family: family.value, sources });
}
