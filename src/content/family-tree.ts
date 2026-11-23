// All new user-facing text of Step 07 (family tree, Family Record Page, fictional example family), in one place so
// it can be reviewed against .kiro/steering/medical-safety.md. Plain words; questions for a doctor only.
// src/ui/family-tree-copy.test.ts checks that no string here (including function results) contains a banned phrase.
// Every function accepts any arguments (defaults and type checks) and always returns a string.

function text(value: unknown): string {
  return typeof value === 'string' ? value : typeof value === 'number' && Number.isFinite(value) ? String(value) : '';
}

function nameOr(value: unknown, fallback: string): string {
  const name = text(value).trim();
  return name === '' ? fallback : name;
}

function capitalised(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/**
 * The heading of one generation of the Family Record Page, `offset` generations above me (negative = below).
 * G(n) is 'great-' repeated n times. Not an integer → '' (design.md C13).
 */
function generationHeading(offset: unknown = 0): string {
  if (typeof offset !== 'number' || !Number.isInteger(offset)) return '';
  if (offset === 1) return "Parents' generation";
  if (offset === 0) return 'Your generation';
  if (offset === -1) return "Children's generation";
  const base = offset >= 2 ? "grandparents' generation" : "grandchildren's generation";
  try {
    return capitalised('great-'.repeat(Math.abs(offset) - 2) + base);
  } catch {
    return ''; // an offset so large that the text cannot be built
  }
}

export const familyTreeCopy = {
  // The sentences and titles the contract requires word for word (U6).
  fictionalBanner: 'This is a fictional example family. None of these people are real.',
  recordTitle: 'Family Record',
  doctorQuestionsHeading: 'Questions for our doctor',
  showExample: 'Show a fictional example family',
  nav: 'Family tree',

  generationHeading,

  readerLoading: 'Opening the certificate reader…',
  viewLoading: 'Opening…',

  example: {
    mark: 'FICTIONAL EXAMPLE',
    offer:
      'Or look around first with an invented family of four generations, the Ashdowns. You can clear it at any ' +
      'time and start your own.',
    shown: 'The fictional example family is shown. Clear it when you want to start your own family record.',
    clear: 'Clear the example',
  },

  tree: {
    heading: 'Family tree',
    intro:
      'Everyone connected to you, one generation to a row, with the oldest at the top. Choose a person to see ' +
      'their details.',
    noMe: 'Start with yourself on “My family”. Then your family tree appears here.',
    goToFamily: 'Go to My family',
    regionLabel: 'Family tree drawing',
    regionHint: 'On a narrow screen, scroll sideways inside the tree to see everyone.',
    moreConditions: (count: unknown = 0): string => {
      const n = typeof count === 'number' && Number.isFinite(count) ? count : 0;
      return `and ${n} more`;
    },
    notRecorded: 'Not recorded yet',
    behind: 'Behind this question',
    highlightIntro: 'Showing the relatives behind this question:',
    stopHighlighting: 'Stop highlighting',
    openRecord: 'Open the Family Record Page',
    othersHeading: 'Not connected to you yet',
  },

  details: {
    heading: (name: unknown = ''): string => nameOr(name, 'This person'),
    birthplace: (place: unknown = ''): string => `Place of birth: ${nameOr(place, 'not recorded')}`,
    ageStarted: (age: unknown = ''): string => `Age when it started: ${text(age)}`,
    ageAtDeath: (age: unknown = ''): string => `Age at death: ${text(age)}`,
    certainty: (words: unknown = ''): string => `How sure: ${text(words)}`,
    close: 'Close details',
  },

  questions: {
    showInTree: 'Show these relatives in the tree',
  },

  record: {
    print: 'Print this page',
    back: 'Back',
    noMe: 'Start with yourself on “My family”. Then your Family Record Page can be made.',
    /** "Edna Ashdown, great-aunt (father's side): Carcinoma of corpus uteri". */
    relative: (name: unknown = '', label: unknown = '', original: unknown = ''): string => {
      const kin = text(label).trim();
      const who = kin === '' ? nameOr(name, 'A relative') : `${nameOr(name, 'A relative')}, ${kin}`;
      const what = text(original).trim();
      return what === '' ? who : `${who}: ${what}`;
    },
    citationLine: (organization: unknown = '', year: unknown = ''): string => `${text(organization)}, ${text(year)}`,
  },
};

export type FamilyTreeCopy = typeof familyTreeCopy;
