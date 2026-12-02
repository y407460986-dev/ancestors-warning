// R8 parseSex, R9 certificatePeople and R10 proposeFromCertificate: the people and causes a confirmed certificate
// names. Nothing is estimated: no birth year from the age, no title-casing, no guessed sex.
import { parseAge, parseCertificateDate } from '../certificate';
import type { FieldKey } from '../certificate';
import type { Family, PersonId, PersonInput, Sex } from '../graph';
import { conditionFromDraft, draftConditions } from './conditions';
import { clean, compareIds, lettersOnly, levenshtein, normalizeName } from './text';
import type { CauseField, CertificatePeople, CertificateProposal, ConditionExtra } from './types';

const FEMALE_WORDS: ReadonlySet<string> = new Set(['female', 'f', 'fem', 'woman']);
const MALE_WORDS: ReadonlySet<string> = new Set(['male', 'm', 'man']);

/** R8. */
export function parseSex(text: string): Sex {
  const s = lettersOnly(text);
  if (FEMALE_WORDS.has(s)) return 'female';
  if (MALE_WORDS.has(s)) return 'male';
  if (s.length >= 5 && levenshtein(s, 'female') <= 1) return 'female';
  return 'unknown';
}

/**
 * What a certificate writes for a parent nobody knew ("Unknown", "Not known", "Don't know"): no one to add. Letters
 * only, lower case. 4 of the 40 parents on the 20 test certificates say so (eval/truth.json).
 */
export const PARENT_NOT_KNOWN: ReadonlySet<string> = new Set(['unknown', 'notknown', 'dontknow', 'donotknow', 'notstated', 'nk', 'unk']);

function parent(name: string, sex: Sex, birthplace: string): PersonInput | null {
  if (name === '' || PARENT_NOT_KNOWN.has(lettersOnly(name))) return null;
  const person: PersonInput = { name, sex, living: false };
  if (birthplace !== '') person.birthplace = birthplace;
  return person;
}

/** R9. */
export function certificatePeople(fields: Record<FieldKey, string>): CertificatePeople {
  const deceased: PersonInput = { name: clean(fields.fullName), sex: parseSex(fields.sex), living: false };
  const birthYear = parseCertificateDate(fields.dateOfBirth).year;
  const deathYear = parseCertificateDate(fields.dateOfDeath).year;
  const birthplace = clean(fields.birthplace);
  if (birthYear !== undefined) deceased.birthYear = birthYear;
  if (deathYear !== undefined) deceased.deathYear = deathYear;
  if (birthplace !== '') deceased.birthplace = birthplace;

  const people: CertificatePeople = {
    deceased,
    father: parent(clean(fields.fatherName), 'male', clean(fields.fatherBirthplace)),
    mother: parent(clean(fields.motherMaidenName), 'female', clean(fields.motherBirthplace)),
  };
  const ageAtDeath = parseAge(fields.age).years;
  if (ageAtDeath !== undefined) people.ageAtDeath = ageAtDeath;
  return people;
}

const CAUSE_FIELDS: readonly CauseField[] = ['causeOfDeath', 'contributoryCause'];

/** R10: ids of the people (not placeholders) whose non-empty normalized name equals the proposed person's. */
function matchesFor(family: Family, proposed: PersonInput | null): PersonId[] {
  if (proposed === null) return [];
  const wanted = normalizeName(proposed.name);
  return Object.values(family.people)
    .filter((person) => person.placeholder !== true)
    .filter((person) => {
      const name = normalizeName(person.name);
      return name !== '' && name === wanted;
    })
    .map((person) => person.id)
    .sort(compareIds);
}

/** R10. */
export function proposeFromCertificate(family: Family, fields: Record<FieldKey, string>): CertificateProposal {
  const people = certificatePeople(fields);
  const extra: ConditionExtra = { certainty: 'confirmed' };
  if (people.ageAtDeath !== undefined) extra.ageAtDeath = people.ageAtDeath;

  const conditions = CAUSE_FIELDS.flatMap((field) =>
    draftConditions(fields[field]).map((draft) => ({ field, draft, condition: conditionFromDraft(draft, extra) })),
  );
  return {
    ...people,
    conditions,
    matches: {
      deceased: matchesFor(family, people.deceased),
      father: matchesFor(family, people.father),
      mother: matchesFor(family, people.mother),
    },
  };
}
