// All new user-facing text of Step 08 (questions for older relatives, letters to relatives, "When to ask", tree
// colours), in one place so it can be reviewed against .kiro/steering/medical-safety.md. Plain words; questions for a
// doctor only; nothing that sounds like a diagnosis. The U6 strings are word for word, with ’ “ ” in the question
// texts and the ASCII ' in "family's". src/ui/family-insights-copy.test.ts checks every string, including function
// results, for banned phrases. Every function accepts any arguments (defaults and type checks) and returns a string.

/** Strings and numbers as they are; anything else counts as empty. */
function text(value: unknown): string {
  return typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '';
}

function nameOr(value: unknown, fallback: string): string {
  const name = text(value).trim();
  return name === '' ? fallback : name;
}

function peopleCount(count: unknown): string {
  const n = typeof count === 'number' && Number.isFinite(count) ? count : 0;
  return n === 1 ? '1 person' : `${n} people`;
}

const RULE_TITLES: Readonly<Record<string, string>> = {
  R1: 'Ask about a colonoscopy (a camera check of the large bowel)',
  R2: 'Ask about genetic counseling for Lynch syndrome',
  R3: 'Ask about genetic counseling for inherited breast and ovarian cancer (BRCA)',
  R4: 'Ask about a cholesterol check',
  R5: 'Ask about checks for inherited heart conditions',
  R6: 'Ask about diabetes screening',
};

const GROUP_LABELS: Readonly<Record<string, string>> = {
  heart: 'Heart and blood vessels',
  cancer: 'Cancer and growths',
  diabetes: 'Diabetes',
  'not-inherited': 'Infection or injury (not a family risk)',
  other: 'Other or not known',
};

function lookup(table: Readonly<Record<string, string>>, key: unknown): string {
  return typeof key === 'string' && Object.hasOwn(table, key) ? (table[key] as string) : '';
}

export const familyInsightsCopy = {
  nav: 'Ask your elders',

  elders: {
    heading: 'Questions to ask your older relatives',
    intro:
      'Older relatives often remember what no record says. These questions point to the gaps that matter most in ' +
      'your family record. Ask them while you can.',
    ask: {
      missingParents: (name: unknown = '', isMe: unknown = false): string =>
        isMe === true
          ? 'Who were your parents? Ask for their names, the years they were born and died, and what illnesses they had.'
          : `Who were the parents of ${text(name)}? Ask for their names, the years they were born and died, and what illnesses they had.`,
      unknownPerson: (): string =>
        'Who was this person? Ask for a name, the years they were born and died, and what illnesses they had.',
      causeUnknown: (name: unknown = ''): string => `What did ${text(name)} die of, and how old were they?`,
      ageUnknown: (name: unknown = '', original: unknown = ''): string =>
        `How old was ${text(name)} when “${text(original)}” was first found?`,
      unclearTerm: (name: unknown = '', original: unknown = '', isCancer: unknown = false): string =>
        isCancer === true
          ? `Where in the body did ${text(name)}’s “${text(original)}” start, and did a doctor ever say more about it?`
          : `What was behind ${text(name)}’s “${text(original)}”, and did a doctor ever say more about it?`,
      unconfirmed: (name: unknown = '', original: unknown = ''): string =>
        `Is there a record of ${text(name)}’s “${text(original)}”, such as a death certificate or a doctor’s letter? Who in the family knew about it?`,
    },
    why: {
      'missing-parents': 'A whole branch of the family is missing here. Illnesses on that side count too.',
      'unknown-person': 'This person is only a placeholder in your family record.',
      'cause-unknown': 'Without a cause of death, this relative cannot count in your questions for the doctor.',
      'age-unknown': 'Some questions for your doctor depend on how young a relative was when an illness was found.',
      'unclear-term': 'This old term does not say exactly what the illness was.',
      unconfirmed: 'This illness is marked as only possible. A record would make your questions more certain.',
    },
    notePrefix: 'Note from our glossary:',
    none: 'No gaps found in what is recorded so far. Add more relatives and more questions will appear here.',
    print: 'Print these questions',
    // Extra keys (design.md D1).
    noMe: 'Start with yourself on “My family”. Then questions for your older relatives appear here.',
    goToFamily: 'Go to My family',
  },

  letters: {
    heading: 'Letters to your relatives',
    open: 'Write to your relatives',
    privacy:
      'Before you send a letter, check that the people named in it are happy for you to share their health information.',
    opening:
      "I have been putting together our family's health history, and some of what I found may matter to you too. " +
      'These are questions you could bring to your doctor. They are not medical advice.',
    salutation: (name: unknown = ''): string => {
      const trimmed = typeof name === 'string' ? name.trim() : '';
      if (trimmed === '') return 'Dear relative,';
      const first = trimmed.split(/\s+/)[0] as string;
      return `Dear ${first},`;
    },
    // Extra keys (design.md D1).
    back: 'Back',
    none:
      'No letters to write yet. A letter appears here for each living blood relative who has questions to bring to ' +
      'their own doctor.',
    neverSent: 'This page never sends a letter anywhere. You choose whether to print it or copy it into your own message.',
    printAll: 'Print all letters',
    print: 'Print this letter',
    printLabel: (name: unknown = ''): string => `Print this letter: ${nameOr(name, 'a relative')}`,
    copy: 'Copy the letter text',
    copyLabel: (name: unknown = ''): string => `Copy the letter text: ${nameOr(name, 'a relative')}`,
    copied: (name: unknown = ''): string =>
      `The letter to ${nameOr(name, 'your relative')} was copied. You can paste it into an email or a message.`,
    copyFailed:
      'The letter could not be copied here. Please select the text of the letter with your mouse or finger, then copy ' +
      'it by hand.',
    letterLabel: (name: unknown = ''): string => `Letter to ${nameOr(name, 'a relative')}`,
    questionsLabel: 'Questions you could ask your doctor',
    closing: 'With love,',
  },

  timeline: {
    heading: 'When to ask',
    now: 'At your next check-up',
    title: (ruleId: unknown = ''): string => lookup(RULE_TITLES, ruleId),
    when: (fromAge: unknown = '', fromYear: unknown = null, everyYears: unknown = null): string => {
      let line = `From age ${text(fromAge)}`;
      if (typeof fromYear === 'number') line += ` (${String(fromYear)})`;
      if (typeof everyYears === 'number') line += `, then every ${String(everyYears)} years`;
      return line;
    },
    // Extra key (design.md D1).
    label: 'When to ask your doctor about each question',
  },

  groups: {
    heading: 'Colour by illness',
    label: (group: unknown = ''): string => lookup(GROUP_LABELS, group),
    // Extra keys (design.md D1).
    legendLabel: 'Choose an illness group to see who in the tree had it.',
    showEveryone: 'Show everyone',
    status: (count: unknown = 0, group: unknown = ''): string => {
      const label = lookup(GROUP_LABELS, group);
      return label === '' ? '' : `${label}: ${peopleCount(count)} in the tree`;
    },
  },
};

export type FamilyInsightsCopy = typeof familyInsightsCopy;
