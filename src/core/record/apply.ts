// R11 applyCertificate: adds a confirmed certificate to the family record, all or nothing. The steps run in the
// contract's order on local copies; the record is only built when every step succeeded.
import { FIELD_KEYS } from '../certificate';
import type { FieldKey } from '../certificate';
import { addPerson, updatePerson } from '../graph';
import type { Condition, Family, Person, PersonId, PersonInput, Result } from '../graph';
import { certificatePeople } from './certificate-people';
import { addRelative, attachParent } from './relatives';
import { fail, ok, quoteId } from './result';
import { checkFields } from './serialize';
import { isPlainObject } from './text';
import type { AddRelativeRequest, CertificatePlan, CertificateSource, FamilyRecord, PersonChoice, SourceId } from './types';

function getPerson(family: Family, id: PersonId): Person | undefined {
  return Object.hasOwn(family.people, id) ? family.people[id] : undefined;
}

function unknownPerson(id: PersonId): ReturnType<typeof fail> {
  return fail('unknown-person', `No person with id ${quoteId(id)} in this family.`);
}

/** The person input with the source id appended to its sourceIds. */
function withSource(person: PersonInput, sourceId: SourceId): PersonInput {
  return { ...person, sourceIds: [...(person.sourceIds ?? []), sourceId] };
}

/** Appends the source id to an existing person's sourceIds when it is missing. */
function addSourceTo(family: Family, id: PersonId, sourceId: SourceId): Result<Family> {
  const person = getPerson(family, id);
  if (person === undefined) return unknownPerson(id);
  if (person.sourceIds.includes(sourceId)) return ok(family);
  return updatePerson(family, id, { sourceIds: [...person.sourceIds, sourceId] });
}

/** Step 2: the deceased, added or patched. */
function applyDeceased(family: Family, plan: CertificatePlan, fields: Record<FieldKey, string>): Result<Family> {
  const choice = plan.deceased;
  if (choice.kind === 'new') {
    const person = withSource(choice.person, plan.sourceId);
    if (choice.link === undefined) return addPerson(family, choice.id, person);
    const request: AddRelativeRequest = {
      anchorId: choice.link.anchorId,
      relation: choice.link.relation,
      id: choice.id,
      person,
    };
    if (choice.link.placeholderIds !== undefined) request.placeholderIds = choice.link.placeholderIds;
    return addRelative(family, request);
  }

  // 'existing': a link is not used (design.md, contract issue C7).
  const person = getPerson(family, choice.id);
  if (person === undefined) return unknownPerson(choice.id);
  // Fill only what is missing; never overwrite what the user already entered.
  const certificate = certificatePeople(fields).deceased;
  const patch: Partial<Omit<Person, 'id'>> = { living: false };
  if (person.birthYear === undefined && certificate.birthYear !== undefined) patch.birthYear = certificate.birthYear;
  if (person.deathYear === undefined && certificate.deathYear !== undefined) patch.deathYear = certificate.deathYear;
  if (person.birthplace === undefined && certificate.birthplace !== undefined) patch.birthplace = certificate.birthplace;
  if (person.sex === 'unknown' && certificate.sex !== 'unknown') patch.sex = certificate.sex;
  if (!person.sourceIds.includes(plan.sourceId)) patch.sourceIds = [...person.sourceIds, plan.sourceId];
  return updatePerson(family, choice.id, patch);
}

/** Step 3: the plan's conditions appended to the deceased, each with the source id. */
function applyConditions(family: Family, deceasedId: PersonId, plan: CertificatePlan): Result<Family> {
  const deceased = getPerson(family, deceasedId);
  if (deceased === undefined) return unknownPerson(deceasedId);
  const used = new Set(deceased.conditions.map((condition) => condition.id));
  for (const condition of plan.conditions) {
    if (used.has(condition.id)) return fail('duplicate-id', `The condition id ${quoteId(condition.id)} is already used.`);
    used.add(condition.id);
  }
  // updatePerson validates every condition (invalid-schema) and keeps only the schema's keys.
  const added: Condition[] = plan.conditions.map((condition) => ({ ...condition, sourceId: plan.sourceId }));
  return updatePerson(family, deceasedId, { conditions: [...deceased.conditions, ...added] });
}

/** Step 4: a father or mother, added or found, then linked as a parent of the deceased. */
function applyParent(family: Family, choice: PersonChoice, deceasedId: PersonId, sourceId: SourceId): Result<Family> {
  const recorded =
    choice.kind === 'new'
      ? addPerson(family, choice.id, withSource(choice.person, sourceId))
      : addSourceTo(family, choice.id, sourceId);
  if (!recorded.ok) return recorded;
  return attachParent(recorded.value, choice.id, deceasedId);
}

/** R11. */
export function applyCertificate(record: FamilyRecord, plan: CertificatePlan): Result<FamilyRecord> {
  if (Object.hasOwn(record.sources, plan.sourceId)) {
    return fail('duplicate-id', `A source with id ${quoteId(plan.sourceId)} already exists.`);
  }

  // Only the 12 field keys are used and stored. Out-of-type values are caught at step 5.
  const given: Record<string, unknown> = isPlainObject(plan.fields) ? plan.fields : {};
  const rawFields = Object.fromEntries(FIELD_KEYS.map((key) => [key, given[key]]));

  const withDeceased = applyDeceased(record.family, plan, rawFields as Record<FieldKey, string>);
  if (!withDeceased.ok) return withDeceased;
  const deceasedId = plan.deceased.id;

  const withConditions = applyConditions(withDeceased.value, deceasedId, plan);
  if (!withConditions.ok) return withConditions;

  let family = withConditions.value;
  for (const choice of [plan.father, plan.mother]) {
    if (choice === null) continue;
    const linked = applyParent(family, choice, deceasedId, plan.sourceId);
    if (!linked.ok) return linked;
    family = linked.value;
  }

  // A missing or non-string field, or a non-string file name, would make a record that importRecord rejects, so
  // such out-of-type input fails here instead (design.md, contract issue C5).
  const fields = checkFields(rawFields, 'plan.fields');
  if (!fields.ok) return fail('invalid-schema', fields.message);
  if (typeof plan.fileName !== 'string') return fail('invalid-schema', 'plan.fileName must be a string.');

  const source: CertificateSource = {
    id: plan.sourceId,
    kind: 'certificate',
    fileName: plan.fileName,
    fields: fields.value,
  };
  // A computed key defines an own property even for an id such as "__proto__".
  return ok({ version: 1, family, sources: { ...record.sources, [plan.sourceId]: source } });
}
