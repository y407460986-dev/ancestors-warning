// The Step 08 copy: the U6 shape and strings word for word (with ’ “ ” and the ASCII '), the function tables, and no
// banned phrase in any string, including function results.
import { describe, expect, it } from 'vitest';
import { BANNED_PHRASES } from '../core/rules';
import { familyInsightsCopy as copy } from '../content/family-insights';

/** Every string in the copy, calling each function with typical and odd arguments. */
function allStrings(value: unknown, path = 'copy'): Array<[string, string]> {
  if (typeof value === 'string') return [[path, value]];
  if (typeof value === 'function') {
    const argumentSets: unknown[][] = [
      [],
      ['Josiah Ashdown', "great-grandfather (father's side)", 'Dropsy'],
      ['Ruth Ashdown', 'Apoplexy', true],
      ['Ruth Ashdown', true],
      [39, 2029, 5],
      [40, null, null],
      ['R1'],
      ['R6'],
      ['heart'],
      ['not-inherited'],
      [3, 'cancer'],
      [1, 'diabetes'],
      [0, 0],
      [Number.NaN],
      [null, undefined],
      [{}, {}],
      [['Ann', 'Bo']],
      ['   '],
    ];
    return argumentSets.flatMap((args, i) => {
      const result: unknown = (value as (...a: unknown[]) => unknown)(...args);
      expect(typeof result, `${path}(#${i})`).toBe('string');
      return allStrings(result, `${path}(#${i})`);
    });
  }
  if (typeof value === 'object' && value !== null) {
    expect(Object.getPrototypeOf(value), path).toBe(Object.prototype);
    return Object.entries(value).flatMap(([key, child]) => allStrings(child, `${path}.${key}`));
  }
  throw new Error(`${path} is not a string, function or object`);
}

describe('familyInsightsCopy: U6 strings', () => {
  it('has the nav label, headings and fixed sentences word for word', () => {
    expect(copy.nav).toBe('Ask your elders');
    expect(copy.elders.heading).toBe('Questions to ask your older relatives');
    // Step 12 W.
    expect(copy.elders.intro).toBe(
      'Older relatives often remember what no record says. These questions point to the gaps that matter most in your family record.',
    );
    expect(copy.elders.notePrefix).toBe('Note from our glossary:');
    expect(copy.elders.none).toBe(
      'Nothing is missing in what is recorded so far. As you add relatives, questions to ask will appear here.',
    );
    expect(copy.elders.writeAnswer).toBe('Write down the answer');
    expect(copy.letters.copied).toBe('Copied');
    expect(copy.letters.copyFailed).toBe('The letter could not be copied here. Please select its text and copy it yourself.');
    expect(copy.letters.back).toBe('Back to Questions for your doctor');
    expect(copy.elders.print).toBe('Print these questions');
    expect(copy.letters.heading).toBe('Letters to your relatives');
    expect(copy.letters.open).toBe('Write to your relatives');
    expect(copy.letters.privacy).toBe(
      'Before you send a letter, check that the people named in it are happy for you to share their health information.',
    );
    expect(copy.letters.opening).toBe(
      "I have been putting together our family's health history, and some of what I found may matter to you too. These are questions you could bring to your doctor. They are not medical advice.",
    );
    expect(copy.timeline.heading).toBe('When to ask');
    expect(copy.timeline.now).toBe('At your next check-up');
    expect(copy.groups.heading).toBe('Highlight by illness');
  });

  it('has the six why lines, one per question kind', () => {
    expect(copy.elders.why).toEqual({
      'missing-parents': 'A whole branch of the family is missing here. Illnesses on that side count too.',
      'unknown-person': 'This relative has no name or details in your family record yet.',
      'cause-unknown': 'Without a cause of death, this relative cannot count in your questions for the doctor.',
      'age-unknown': 'Some questions for your doctor depend on how young a relative was when an illness was found.',
      'unclear-term': 'This old term does not say exactly what the illness was.',
      unconfirmed: 'This illness is marked as only possible. A record would make your questions more certain.',
    });
  });

  it('builds the elder questions exactly, with ’ “ ” as shown', () => {
    const { ask } = copy.elders;
    expect(ask.missingParents('Alex Ashdown', true)).toBe(
      'Who were your parents? Ask for their names, the years they were born and died, and what illnesses they had.',
    );
    expect(ask.missingParents('Margaret Ashdown', false)).toBe(
      'Who were the parents of Margaret Ashdown? Ask for their names, the years they were born and died, and what illnesses they had.',
    );
    expect(ask.missingParents('Margaret Ashdown', 'yes')).toBe(
      'Who were the parents of Margaret Ashdown? Ask for their names, the years they were born and died, and what illnesses they had.',
    );
    expect(ask.unknownPerson()).toBe(
      'Who was this person? Ask for a name, the years they were born and died, and what illnesses they had.',
    );
    expect(ask.causeUnknown('Ann Fictional')).toBe('What did Ann Fictional die of, and how old were they?');
    expect(ask.ageUnknown('Ann Fictional', 'Cancer')).toBe('How old was Ann Fictional when “Cancer” was first found?');
    expect(ask.unclearTerm('Ruth Ashdown', 'Apoplexy', false)).toBe(
      'What was behind Ruth Ashdown’s “Apoplexy”, and did a doctor ever say more about it?',
    );
    expect(ask.unclearTerm('Ann Fictional', 'Carcinoma', true)).toBe(
      'Where in the body did Ann Fictional’s “Carcinoma” start, and did a doctor ever say more about it?',
    );
    expect(ask.unconfirmed('Ann Fictional', 'Sugar diabetes')).toBe(
      'Is there a record of Ann Fictional’s “Sugar diabetes”, such as a death certificate or a doctor’s letter? Who in the family knew about it?',
    );
    for (const text of [ask.ageUnknown('A', 'B'), ask.unclearTerm('A', 'B'), ask.unconfirmed('A', 'B')]) {
      expect(text).toMatch(/“B”/);
      expect(text).not.toMatch(/["']/);
    }
    expect(copy.letters.opening).toContain("family's");
    expect(copy.letters.opening).not.toMatch(/[‘’]/);
  });

  it('greets by the first word of the trimmed name, or “Dear relative,”', () => {
    expect(copy.letters.salutation('Arthur Ashdown')).toBe('Dear Arthur,');
    expect(copy.letters.salutation('  Lily   May Ashdown ')).toBe('Dear Lily,');
    expect(copy.letters.salutation('Émile')).toBe('Dear Émile,');
    expect(copy.letters.salutation('')).toBe('Dear relative,');
    expect(copy.letters.salutation('   ')).toBe('Dear relative,');
    expect(copy.letters.salutation()).toBe('Dear relative,');
  });

  it('has the timeline titles and the “From age” line', () => {
    expect(['R1', 'R2', 'R3', 'R4', 'R5', 'R6'].map((id) => copy.timeline.title(id))).toEqual([
      'Ask about a colonoscopy (a camera check of the large bowel)',
      'Ask about genetic counseling for Lynch syndrome',
      'Ask about genetic counseling for inherited breast and ovarian cancer (BRCA)',
      'Ask about a cholesterol check',
      'Ask about checks for inherited heart conditions',
      'Ask about diabetes screening',
    ]);
    expect(copy.timeline.title('R0')).toBe('');
    expect(copy.timeline.title('toString')).toBe('');
    expect(copy.timeline.when(39, 2029, 5)).toBe('From age 39 (2029), then every 5 years');
    expect(copy.timeline.when(40, null, null)).toBe('From age 40');
    expect(copy.timeline.when(40, 2030, null)).toBe('From age 40 (2030)');
    expect(copy.timeline.when(35, null, 5)).toBe('From age 35, then every 5 years');
    expect(copy.timeline.when(39.5, 2029.5, 5)).toBe('From age 39.5 (2029.5), then every 5 years');
  });

  it('has the five group labels', () => {
    expect(['heart', 'cancer', 'diabetes', 'not-inherited', 'other'].map((g) => copy.groups.label(g))).toEqual([
      'Heart and blood vessels',
      'Cancer and growths',
      'Diabetes',
      'Infection or injury (not a family risk)',
      'Other or not known',
    ]);
    expect(copy.groups.label('__proto__')).toBe('');
    expect(copy.groups.status(3, 'cancer')).toBe('Cancer and growths: 3 people in the tree');
    expect(copy.groups.status(1, 'diabetes')).toBe('Diabetes: 1 person in the tree');
    expect(copy.groups.showEveryone).toBe('Show everyone');
  });
});

describe('familyInsightsCopy: shape and safety', () => {
  it('is a plain object of strings, string-returning functions and nested objects', () => {
    expect(Object.getPrototypeOf(copy)).toBe(Object.prototype);
    expect(allStrings(copy).length).toBeGreaterThan(100);
  });

  it('contains no banned phrase anywhere, including function results', () => {
    const found = allStrings(copy).flatMap(([path, value]) =>
      BANNED_PHRASES.filter((phrase) => value.toLowerCase().includes(phrase)).map((phrase) => `${path}: ${phrase}`),
    );
    expect(found).toEqual([]);
  });
});
