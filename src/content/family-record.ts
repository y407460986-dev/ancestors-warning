// All user-facing text of the family record (Step 06), in one place so it can be reviewed against
// .kiro/steering/medical-safety.md. Plain words; questions for a doctor only; nothing that sounds like a diagnosis.
// src/ui/family-record-copy.test.ts checks that no string here (including function results) contains a banned phrase.
// Every function accepts any arguments (defaults and type checks) and always returns a string.
import type { GraphErrorCode, Sex } from '../core/graph';
import type { Kinship, KinshipKey, Relation } from '../core/record';
import type { ConditionCategory, FindingCertainty } from '../core/rules';

const KINSHIP_WORDS: Readonly<Record<KinshipKey, Readonly<Record<Sex, string>>>> = {
  self: { female: 'you', male: 'you', unknown: 'you' },
  parent: { female: 'mother', male: 'father', unknown: 'parent' },
  child: { female: 'daughter', male: 'son', unknown: 'child' },
  sibling: { female: 'sister', male: 'brother', unknown: 'sibling' },
  'half-sibling': { female: 'half-sister', male: 'half-brother', unknown: 'half-sibling' },
  grandparent: { female: 'grandmother', male: 'grandfather', unknown: 'grandparent' },
  grandchild: { female: 'granddaughter', male: 'grandson', unknown: 'grandchild' },
  'aunt-uncle': { female: 'aunt', male: 'uncle', unknown: 'aunt or uncle' },
  'niece-nephew': { female: 'niece', male: 'nephew', unknown: 'niece or nephew' },
  cousin: { female: 'first cousin', male: 'first cousin', unknown: 'first cousin' },
  'other-blood': { female: 'blood relative', male: 'blood relative', unknown: 'blood relative' },
  'not-blood': { female: 'not a blood relative', male: 'not a blood relative', unknown: 'not a blood relative' },
};

/** Keys whose label gets G(up − 2) / G(down − 2). */
const GREAT_BY_UP: ReadonlySet<KinshipKey> = new Set(['grandparent', 'aunt-uncle']);
const GREAT_BY_DOWN: ReadonlySet<KinshipKey> = new Set(['grandchild', 'niece-nephew']);

/** G(n): 'great-' repeated n times (none for a negative or non-integer n). */
function great(n: unknown): string {
  return typeof n === 'number' && Number.isInteger(n) && n > 0 ? 'great-'.repeat(Math.min(n, 50)) : '';
}

function kinshipLabel(kinship?: Kinship, sex?: Sex): string {
  const k: Partial<Kinship> = typeof kinship === 'object' && kinship !== null ? kinship : {};
  const key: KinshipKey = typeof k.key === 'string' && Object.hasOwn(KINSHIP_WORDS, k.key) ? k.key : 'not-blood';
  const s: Sex = sex === 'female' || sex === 'male' ? sex : 'unknown';
  let label = KINSHIP_WORDS[key][s];
  if (GREAT_BY_UP.has(key)) label = great((k.up ?? 0) - 2) + label;
  if (GREAT_BY_DOWN.has(key)) label = great((k.down ?? 0) - 2) + label;
  if (k.side === 'father') label += " (father's side)";
  else if (k.side === 'mother') label += " (mother's side)";
  return label;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : typeof value === 'number' && Number.isFinite(value) ? String(value) : '';
}

function nameOr(value: unknown, fallback: string): string {
  const name = text(value).trim();
  return name === '' ? fallback : name;
}

/** "Ann", "Ann and Bo", "Ann, Bo and Cy". */
function listOf(names: unknown): string {
  const list = Array.isArray(names) ? names.map(text).filter((name) => name !== '') : [];
  if (list.length <= 1) return list[0] ?? '';
  return `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
}

const GRAPH_ERRORS: Readonly<Record<GraphErrorCode, string>> = {
  'unknown-person': 'That person is no longer in your family record. Please close this form and try again.',
  'duplicate-id': 'This was already recorded. Please close this form and try again.',
  'self-link': 'A person cannot be their own parent.',
  'duplicate-link': 'These two people are already linked as parent and child.',
  'too-many-parents':
    'This person already has two parents recorded. If one of them is wrong, edit or delete that parent first.',
  cycle: 'This would make someone their own ancestor. Please check who is the parent and who is the child.',
  'parent-not-older': 'A parent must be born before their child. Please check the birth years.',
  'invalid-json': 'This is not a family record file.',
  'invalid-schema': 'Some details are missing. Please check them and try again.',
};

const RELATION_WORD_LABELS = {
  mother: 'Mother',
  father: 'Father',
  sister: 'Sister',
  brother: 'Brother',
  daughter: 'Daughter',
  son: 'Son',
} as const;

const CATEGORY_LABELS: Readonly<Record<ConditionCategory, string>> = {
  'colorectal-cancer': 'Bowel cancer (colon or rectum)',
  'advanced-adenoma': 'Advanced adenoma (a large or worrying growth in the bowel)',
  'endometrial-cancer': 'Cancer of the womb lining (endometrium)',
  'small-bowel-cancer': 'Cancer of the small bowel',
  'ureter-cancer': 'Cancer of the ureter (the tube from kidney to bladder)',
  'renal-pelvis-cancer': 'Cancer of the renal pelvis (where urine collects in the kidney)',
  'breast-cancer': 'Breast cancer',
  'ovarian-cancer': 'Ovarian cancer',
  'other-cancer': 'Another cancer',
  'coronary-heart-disease': 'Coronary heart disease or heart attack',
  'sudden-cardiac-death': 'Sudden death from a heart cause',
  'heart-failure': 'Heart failure (a weak or tired heart)',
  stroke: 'Stroke',
  diabetes: 'Diabetes',
  'kidney-disease': 'Kidney disease',
  infection: 'An infection',
  injury: 'An injury or accident',
  other: 'Something else',
};

const RELATIONS: Readonly<Record<Relation, string>> = { parent: 'Parent', child: 'Child', sibling: 'Brother or sister' };

const FINDING_CERTAINTY: Readonly<Record<FindingCertainty, string>> = { high: 'high', medium: 'medium', low: 'low' };

export const familyRecordCopy = {
  // The six sentences the contract requires word for word (U11).
  notAdvice: 'This is not medical advice. Bring these questions to a doctor.',
  reassurance: 'Many people with a family history never get the disease, and screening can find problems early.',
  livingReminder: 'This person is living. Ask their permission before you record their health information.',
  notConnected: 'This person is not connected to you yet, so they do not count in the questions for your doctor.',
  privacy: 'Your family record is saved only in this browser. It is never uploaded.',
  deleteConfirm:
    'Delete your whole family record from this browser? This cannot be undone. Export it first if you want a copy.',

  kinshipLabel,

  nav: {
    label: 'Sections',
    family: 'My family',
    reader: 'Read a certificate',
    questions: 'Questions for your doctor',
  },

  status: {
    loading: 'Loading your family record…',
    saving: 'Saving…',
    saved: 'Saved in this browser',
    saveFailed: 'Could not save in this browser. Your latest change may be lost when you close this page.',
    unavailable:
      'This browser cannot save here (for example, in a private window). You can still use this page, then save a ' +
      'backup file before you close it.',
    undo: 'Undo',
    redo: 'Redo',
    // W asks for "Your family record is safe."; the banned-phrase rule forbids "safe" (design.md, contract issue 2).
    viewFailed: 'This page could not be opened. Your family record has not changed.',
    reload: 'Reload',
  },

  broken: {
    heading: 'Your saved family record could not be read',
    text:
      'The family record saved in this browser could not be opened. Nothing has been deleted. Download a copy first, ' +
      'then start over with an empty record.',
    download: 'Download the damaged record',
    startOver: 'Start over',
    startOverTitle: 'Start over with an empty family record?',
    startOverText: 'The damaged record saved in this browser will be replaced. Download it first if you want to keep it.',
    startOverConfirm: 'Start over',
  },

  common: {
    save: 'Save',
    cancel: 'Cancel',
    optional: 'optional',
    close: 'Close',
    keep: 'Keep',
  },

  sexOptions: { female: 'Female', male: 'Male', unknown: 'Not known' } satisfies Record<Sex, string>,

  personFields: {
    name: 'Name',
    sex: 'Sex',
    birthYear: 'Birth year',
    deathYear: 'Death year',
    stillLiving: 'Still living',
    birthplace: 'Place of birth',
    yearHint: 'A year such as 1923.',
    nameRequired: 'Please write a name.',
    yearInvalid: 'Please write the year in numbers, such as 1923.',
    ageInvalid: 'Please write the age in numbers, such as 52.',
    life: 'Are they living?',
    living: 'Living',
    died: 'Has died',
    lifeRequired: 'Please choose: living, or has died.',
  },

  start: {
    heading: 'Start with yourself',
    intro: 'Everything here is arranged around you. Start with your name. The rest is optional.',
    openBackup: 'Open a saved backup',
    submit: 'Start my family record',
    started: (name: unknown = ''): string =>
      `Welcome, ${nameOr(name, 'friend')}. Your family record has started. Now add your relatives.`,
  },

  add: {
    heading: 'Add a relative',
    intro: 'Choose how the new person is related to someone already in your family.',
    relation: 'Who are they?',
    words: RELATION_WORD_LABELS,
    of: 'of',
    relations: RELATIONS,
    relationOf: (relation: unknown = '', name: unknown = ''): string =>
      `${text(relation)} of ${nameOr(name, 'this person')}`,
    siblingNote:
      'If their parents are not recorded yet, “Unknown father” and “Unknown mother” are added so the brothers and ' +
      'sisters stay together. You can fill in their names later.',
    submit: 'Add to my family',
    added: (name: unknown = ''): string => `${nameOr(name, 'The new person')} was added to your family record.`,
  },

  people: {
    heading: 'Your family',
    count: (count: unknown = 0): string => {
      const n = typeof count === 'number' && Number.isFinite(count) ? count : 0;
      return n === 1 ? '1 person' : `${n} people`;
    },
    living: 'living',
    born: (year: unknown = ''): string => `born ${text(year)}`,
    died: (year: unknown = ''): string => `died ${text(year)}`,
    deceased: 'has died',
    yearsUnknown: 'years not recorded',
    placeholderNote: 'Not recorded yet. Edit their details when you know who they are.',
    edit: 'Edit details',
    editLabel: (name: unknown = ''): string => `Edit details: ${nameOr(name, 'this person')}`,
    editHeading: (name: unknown = ''): string => `Edit ${nameOr(name, 'this person')}`,
    delete: 'Delete',
    deleteLabel: (name: unknown = ''): string => `Delete ${nameOr(name, 'this person')}`,
    deleteTitle: (name: unknown = ''): string => `Delete ${nameOr(name, 'this person')}?`,
    deleteText: (name: unknown = ''): string =>
      `${nameOr(name, 'This person')} and the illnesses recorded for them will be removed from your family record.`,
    deleteLinks: (names: unknown = []): string => {
      const list = listOf(names);
      return list === '' ? '' : `Their links to ${list} will be removed too.`;
    },
    deleteYou: 'This is you. Without you, the questions for your doctor cannot be worked out until you start again.',
    deleteConfirm: 'Delete',
    deleteCancel: 'Keep',
    deleted: (name: unknown = ''): string => `${nameOr(name, 'The person')} was deleted.`,
    saved: (name: unknown = ''): string => `The details of ${nameOr(name, 'this person')} were saved.`,
    readCertificate: 'Read a certificate',
    connect: 'Connect to the family',
    connectHeading: (name: unknown = ''): string => `How is ${nameOr(name, 'this person')} related?`,
    deletedLinks: (name: unknown = '', list: unknown = []): string => {
      const names = typeof list === 'string' ? list : listOf(list);
      return names === ''
        ? `${nameOr(name, 'The person')} was deleted.`
        : `${nameOr(name, 'The person')} was deleted, with the links to ${names}.`;
    },
  },

  conditions: {
    heading: 'Illnesses and causes of death',
    none: 'No illnesses recorded.',
    add: 'Add an illness',
    addLabel: (name: unknown = ''): string => `Add an illness for ${nameOr(name, 'this person')}`,
    addHeading: (name: unknown = ''): string => `Add an illness for ${nameOr(name, 'this person')}`,
    editHeading: 'Edit this illness',
    edit: 'Edit',
    editLabel: (original: unknown = ''): string => `Edit: ${nameOr(original, 'this illness')}`,
    remove: 'Remove',
    removeLabel: (original: unknown = ''): string => `Remove: ${nameOr(original, 'this illness')}`,
    removeTitle: (original: unknown = ''): string => `Remove “${nameOr(original, 'this illness')}”?`,
    removeText: 'It will be removed from this person’s record.',
    fromCertificate: 'From a certificate',
    modern: (term: unknown = ''): string => `today: ${text(term)}`,
    textLabel: 'Illness or cause of death',
    textHint: 'Use the words of the record or of the family, such as “dropsy” or “sugar diabetes”.',
    textRequired: 'Please write what was written or remembered.',
    category: 'What kind of illness',
    notSure: 'Not sure',
    categories: CATEGORY_LABELS,
    ageAtDiagnosis: 'Age when it started',
    ageAtDeath: 'Age at death',
    certainty: 'How do you know?',
    certaintyOptions: {
      confirmed: 'On a record (certificate or doctor’s letter)',
      probable: 'A doctor told the family',
      possible: 'Family memory',
    },
    save: 'Save illness',
  },

  glossary: {
    heading: 'Old words explained',
    meaning: (term: unknown = '', meaning: unknown = ''): string => `${text(term)}: today we would say ${text(meaning)}`,
    heritability: {
      may_run_in_families: 'May run in families',
      unclear: 'Not clear whether it runs in families',
      not_a_family_risk: 'Not a family risk: an infection or an injury',
    },
    source: (title: unknown = '', year: unknown = ''): string => `Source: ${text(title)} (${text(year)})`,
    didYouMean: (term: unknown = ''): string => `Did you mean ‘${text(term)}’? Please check.`,
    useThis: 'Yes, use this',
    useThisLabel: (term: unknown = ''): string => `Yes, use this: ${text(term)}`,
    using: (term: unknown = ''): string => `Using ‘${text(term)}’ for the kind of illness and today’s words.`,
    chooseThis: 'Use this one',
    chooseThisLabel: (term: unknown = ''): string => `Use this one: ${text(term)}`,
    unknown: 'Unknown term — please check',
  },

  errors: GRAPH_ERRORS,
  errorFor: (code: unknown = ''): string =>
    typeof code === 'string' && Object.hasOwn(GRAPH_ERRORS, code)
      ? GRAPH_ERRORS[code as GraphErrorCode]
      : 'Something went wrong. Nothing was changed.',

  data: {
    heading: 'Your data',
    export: 'Save a backup file',
    exportNote: 'Saves one file to your device. You can open it again on this or another computer.',
    savedFile: 'Saved',
    exported: (fileName: unknown = ''): string => `Downloaded ${nameOr(fileName, 'your family record')}.`,
    fileName: (date: unknown = ''): string => `family-record-${text(date)}.json`,
    import: 'Open a saved backup',
    importInvalid: 'This file is not a backup that this page can read. Nothing was changed.',
    importTitle: 'Replace your family record?',
    importText: (count: unknown = 0): string => {
      const n = typeof count === 'number' && Number.isFinite(count) ? count : 0;
      return (
        `The file holds a family record with ${n === 1 ? '1 person' : `${n} people`}. It will replace the family ` +
        'record in this browser. Export the current one first if you want a copy.'
      );
    },
    importConfirm: 'Replace',
    imported: 'The family record from the file is now in this browser.',
    delete: 'Delete everything',
    deleteTitle: 'Delete everything?',
    deleteButton: 'Delete everything',
    deleted: 'Your family record was deleted from this browser.',
    deleteFailed: 'Your family record could not be deleted from this browser. Please try again.',
  },

  review: {
    addButton: 'Add to my family',
    heading: 'Add this certificate to your family',
    intro:
      'Check who this certificate is about, and how they fit into your family. Only the details you checked are ' +
      'used. The image itself is not kept.',
    whoDied: 'Who is this certificate for?',
    newPerson: 'Add as a new person',
    existingPerson: 'Already in my family',
    dontAdd: 'Don’t add',
    choosePerson: 'Person',
    possibleMatch: (label: unknown = ''): string => `Possible match: ${text(label)}`,
    relationQuestion: 'How are they related to your family?',
    relation: 'They are the',
    of: 'of',
    notConnectedOption: 'Not sure yet',
    chooseWord: 'Choose how they are related',
    yourName: 'First, your name. The family is arranged around you.',
    continue: 'Continue',
    addFather: 'Add the father',
    addMother: 'Add the mother',
    backToAnswers: 'Back to the details',
    parentsHeading: 'Father and mother',
    father: 'Father',
    mother: 'Mother',
    notOnCertificate: 'Not found on this certificate.',
    causesHeading: 'Causes of death',
    noCauses: 'No cause of death was found. You can add one later on “My family”.',
    include: (original: unknown = ''): string => `Add “${text(original)}”`,
    fromField: { causeOfDeath: 'Cause of death', contributoryCause: 'Other causes (contributory)' },
    ageAtDeath: (age: unknown = ''): string => `Age at death: ${text(age)}`,
    ageAtDeathUnknown: 'Age at death: not found',
    save: 'Save to my family',
    cancel: 'Cancel',
    added: (name: unknown = ''): string => `${nameOr(name, 'The person')} was added to your family record.`,
    addedNote: 'This certificate was added to your family record.',
    noMe: 'Start with yourself on “My family” first, so this certificate can be connected to your family.',
  },

  questions: {
    heading: 'Questions for your doctor',
    intro:
      'These questions come from medical guidelines and the illnesses recorded in your family. Each one says which ' +
      'relatives it comes from, how sure it is, and where it comes from.',
    noMe: 'Start with yourself on “My family”. Then the questions for your doctor appear here.',
    goToFamily: 'Go to My family',
    askHeading: 'Questions to ask',
    becauseOf: 'Because of',
    relative: (name: unknown = '', label: unknown = ''): string => `${nameOr(name, 'A relative')} (${text(label)})`,
    certainty: (level: unknown = ''): string => {
      const word = typeof level === 'string' && Object.hasOwn(FINDING_CERTAINTY, level) ? FINDING_CERTAINTY[level as FindingCertainty] : text(level);
      return `How sure: ${word}`;
    },
    citation: 'Where this comes from',
    section: (section: unknown = ''): string => `Section: ${text(section)}`,
    citationLine: (organization: unknown = '', year: unknown = ''): string => `${text(organization)}, ${text(year)}`,
    openGuideline: 'Read the guideline',
    openGuidelineLabel: (title: unknown = ''): string => `Read the guideline (opens in a new tab): ${text(title)}`,
    notRiskHeading: 'Not a family risk',
    none:
      'No questions yet. Add your parents, brothers and sisters, children and grandparents on “My family”, with the ' +
      'illnesses they had or died of, and any questions for your doctor will appear here.',
  },
};

export type FamilyRecordCopy = typeof familyRecordCopy;
