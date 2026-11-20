// Printed phrases of old US death certificates, exactly as listed in the Step 05b contract (already normalized:
// upper-case A–Z/0–9 words separated by single spaces). They come from the 20 real forms in eval/certificates/:
// Pennsylvania forms of 1906–1930s (values often under their label, labels such as "NAME OF / FATHER" on two lines)
// and the 1939+ US standard form, which numbers its items ("12. Name" is the father's name).
import type { FieldKey } from './types';

export const FIELD_KEYS: readonly FieldKey[] = Object.freeze([
  'fullName',
  'sex',
  'dateOfBirth',
  'age',
  'birthplace',
  'fatherName',
  'fatherBirthplace',
  'motherMaidenName',
  'motherBirthplace',
  'dateOfDeath',
  'causeOfDeath',
  'contributoryCause',
] as const);

/** A field whose lowest OCR score is below this needs a human check. */
export const REVIEW_THRESHOLD = 0.85 as const;

export const FIELD_LABELS: Readonly<Record<FieldKey, readonly string[]>> = Object.freeze({
  fullName: Object.freeze(['FULL NAME', 'NAME OF DECEASED']),
  sex: Object.freeze(['SEX']),
  dateOfBirth: Object.freeze(['DATE OF BIRTH', 'BIRTH DATE']),
  age: Object.freeze(['AGE']),
  birthplace: Object.freeze(['BIRTHPLACE', 'PLACE OF BIRTH']),
  fatherName: Object.freeze(['NAME OF FATHER', 'FATHERS NAME', 'FATHER NAME']),
  fatherBirthplace: Object.freeze(['BIRTHPLACE OF FATHER', 'FATHERS BIRTHPLACE']),
  motherMaidenName: Object.freeze(['MAIDEN NAME OF MOTHER', 'MOTHERS MAIDEN NAME', 'MAIDEN NAME']),
  motherBirthplace: Object.freeze(['BIRTHPLACE OF MOTHER', 'MOTHERS BIRTHPLACE']),
  dateOfDeath: Object.freeze(['DATE OF DEATH']),
  causeOfDeath: Object.freeze([
    'CAUSE OF DEATH',
    'IMMEDIATE CAUSE OF DEATH',
    'IMMEDIATE CAUSE',
    'DISEASE OR CONDITION DIRECTLY LEADING TO DEATH',
  ]),
  contributoryCause: Object.freeze(['CONTRIBUTORY', 'OTHER CONDITIONS', 'OTHER SIGNIFICANT CONDITIONS']),
});

/**
 * An extra fatherName label that only counts right after an item number ("13. NAME", "12. Name"): on the 1939+
 * forms FATHER and MOTHER are printed sideways, so the item reads just "Name" (rule 6).
 */
export const NUMBERED_NAME_LABEL = 'NAME';

/** Printed words that end a value. Never add place words such as COUNTY or CITY: they appear in real birthplaces. */
export const STOP_LABELS: readonly string[] = Object.freeze([
  'PERSONAL AND STATISTICAL PARTICULARS',
  'MEDICAL CERTIFICATE OF DEATH',
  'MEDICAL CERTIFICATION',
  'PLACE OF DEATH',
  'COLOR OR RACE',
  'COLOR',
  'RACE',
  'SINGLE MARRIED WIDOWED OR DIVORCED',
  'SINGLE MARRIED',
  'SINGLE WIDOWED',
  'WIDOWED OR DIVORCED',
  'IF LESS THAN',
  'IF LESS',
  'LESS THAN',
  'OCCUPATION',
  'USUAL OCCUPATION',
  'TRADE PROFESSION',
  'INDUSTRY OR BUSINESS',
  'NAME OF EMPLOYER',
  'THE ABOVE IS TRUE',
  'THE ABOVE STATED',
  'INFORMANT',
  'ADDRESS',
  'FILED',
  'REGISTRAR',
  'I HEREBY CERTIFY',
  'HEREBY CERTIFY',
  'DURATION',
  'SIGNED',
  'SPECIAL INFORMATION',
  'MAJOR FINDINGS',
  'PLACE OF BURIAL',
  'DATE OF BURIAL',
  'UNDERTAKER',
  'LENGTH OF RESIDENCE',
  'USUAL RESIDENCE',
  'RESIDENCE',
  'FULL NAME OF HOSPITAL',
  'NAME OF HOSPITAL',
  'NAME OF HUSBAND',
  'HUSBAND OF',
  'WIFE OF',
  'SOCIAL SECURITY',
  'DATE OF ONSET',
  'INTERVAL BETWEEN ONSET AND DEATH',
  'NAME OF OPERATION',
  'AUTOPSY',
  'WHERE WAS DISEASE CONTRACTED',
  'IN DEATHS OF CHILDREN',
  'PHYSICIAN',
  'CITIZEN OF WHAT COUNTRY',
  'ARMED FORCES',
  'KIND OF BUSINESS',
  'HOW LONG',
  'STATE THE DISEASE CAUSING DEATH',
  'HOW MANY',
  'VETERAN',
  'HOSPITAL OR INSTITUTION',
  'GIVE ITS NAME INSTEAD',
  'IF DEATH OCCURRED',
  'NAVY OR ARMY',
  'IF NONRESIDENT',
  'USUAL PLACE OF ABODE',
  'LESS',
  'THAN',
  'AGE OF HUSBAND',
]);

/** Printed hints that are dropped from values but do not end them. */
export const PRINTED_FILLERS: readonly string[] = Object.freeze([
  'STATE OR COUNTRY',
  'STATE OR FOREIGN COUNTRY',
  'CITY TOWN OR COUNTY',
  'CITY OR TOWN',
  'MONTH DAY YEAR',
  'MONTH DAY AND YEAR',
  'WAS AS FOLLOWS',
  'WERE AS FOLLOWS',
  'AS FOLLOWS',
  'OF DECEASED',
  'SECONDARY',
  'WRITE THE WORD',
  'TYPE OR PRINT',
  'INCLUDE PREGNANCY WITHIN 3 MONTHS OF DEATH',
  'IN YEARS LAST BIRTHDAY',
  'ANTECEDENT CAUSES',
  'AND RELATED CAUSES OF IMPORTANCE',
  'CAUSES OF IMPORTANCE',
  'IN ORDER OF ONSET',
  'NOT RELATED TO PRINCIPAL CAUSE',
  'INCLUDE PREGNANCY',
  'PREGNANCY WITHIN',
  'MONTHS OF DEATH',
]);

/**
 * Printed unit words ("unit words"), dropped from dateOfBirth, dateOfDeath, age, causeOfDeath and contributoryCause
 * (rule 15). A surname such as "Day" survives in every other field.
 */
export const DATE_AGE_WORDS: readonly string[] = Object.freeze([
  'YEAR',
  'YEARS',
  'YRS',
  'MONTH',
  'MONTHS',
  'MOS',
  'DAY',
  'DAYS',
  'DS',
  'HOUR',
  'HOURS',
  'HRS',
  'HR',
  'MINUTE',
  'MINUTES',
  'MIN',
  'MINS',
]);

/** Phrases that mark the medical (right) half of the form. */
export const RIGHT_COLUMN_MARKERS: readonly string[] = Object.freeze([
  ...FIELD_LABELS.dateOfDeath,
  ...FIELD_LABELS.causeOfDeath,
  ...FIELD_LABELS.contributoryCause,
  'MEDICAL CERTIFICATE OF DEATH',
  'MEDICAL CERTIFICATION',
  'HEREBY CERTIFY',
  'I HEREBY CERTIFY',
]);

/** Fields whose value may run over several written lines. */
export const MULTILINE_FIELDS: readonly FieldKey[] = Object.freeze([
  'dateOfBirth',
  'dateOfDeath',
  'causeOfDeath',
  'contributoryCause',
] as const);

/** Fields whose unit words (DATE_AGE_WORDS) are not kept (rule 15). */
export const UNIT_WORD_FIELDS: readonly FieldKey[] = Object.freeze([
  'dateOfBirth',
  'dateOfDeath',
  'age',
  'causeOfDeath',
  'contributoryCause',
] as const);

/** Fields whose below rows stop at the first row without a word, once a word was taken (rule 14.5). */
export const DATE_AGE_FIELDS: readonly FieldKey[] = Object.freeze(['dateOfBirth', 'dateOfDeath', 'age'] as const);

/** Characters stripped from both ends of a value. */
export const EDGE_CHARACTERS = '.,:;*()[]-_\'"';
