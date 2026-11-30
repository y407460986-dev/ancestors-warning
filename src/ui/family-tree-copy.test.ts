// The Step 07 copy: the required sentences (U6), the whole generationHeading table, and no banned phrase in any
// string, including function results.
import { describe, expect, it } from 'vitest';
import { BANNED_PHRASES } from '../core/rules';
import { familyRecordCopy } from '../content/family-record';
import { familyTreeCopy } from '../content/family-tree';

const { generationHeading } = familyTreeCopy;

/** Every string in the copy, calling each function with typical and odd arguments. */
function allStrings(value: unknown, path = 'copy'): Array<[string, string]> {
  if (typeof value === 'string') return [[path, value]];
  if (typeof value === 'function') {
    const argumentSets: unknown[][] = [
      [],
      ['Josiah Ashdown', "great-grandfather (father's side)", 'Dropsy'],
      [0, 0],
      [1],
      [2],
      [-1],
      [-2],
      [7],
      [-7],
      [1.5],
      [Number.NaN],
      [5_000_000, 12_718_080],
      [Number.MAX_SAFE_INTEGER],
      [null, undefined],
      [{}, {}],
      [['Ann', 'Bo', 'Cy']],
      ['high'],
      ['World Health Organization', 2026],
    ];
    return argumentSets.flatMap((args, i) => {
      const result: unknown = (value as (...a: unknown[]) => unknown)(...args);
      expect(typeof result, `${path}(#${i})`).toBe('string');
      return allStrings(result, `${path}(#${i})`);
    });
  }
  if (typeof value === 'object' && value !== null) {
    return Object.entries(value).flatMap(([key, child]) => allStrings(child, `${path}.${key}`));
  }
  throw new Error(`${path} is not a string, function or object`);
}

describe('familyTreeCopy', () => {
  it('contains the required sentences and titles word for word, as string values', () => {
    const strings = allStrings(familyTreeCopy).map(([, value]) => value);
    for (const sentence of [
      'This is a fictional example family. None of these people are real.',
      'Family Record',
      'Questions for our doctor',
      'Show a fictional example family',
      'Family tree',
    ]) {
      expect(strings).toContain(sentence);
    }
    expect(familyTreeCopy.fictionalBanner).toBe('This is a fictional example family. None of these people are real.');
    expect(familyTreeCopy.nav).toBe('Family tree');
    expect(familyTreeCopy.tree.behind).toBe('Behind this question');
    expect(familyTreeCopy.questions.showInTree).toBe('Show these relatives in the tree');
    // Step 12 W.
    expect(familyTreeCopy.tree.openRecord).toBe('Printable family record');
    expect(familyTreeCopy.tree.stopHighlighting).toBe('Clear the highlight');
    expect(familyTreeCopy.tree.editHere('Walter Ashdown')).toBe('Edit Walter Ashdown');
    expect(familyTreeCopy.tree.backToQuestions).toBe('Back to Questions for your doctor');
    expect(familyTreeCopy.record.back).toBe('Back to Family tree');
    expect(familyTreeCopy.example.offer).toBe(
      'Or look around first with a sample family of four generations, the Ashdowns. They are invented, and you can clear them at any time.',
    );
    expect(familyTreeCopy.example.clear).toBe('Clear the example');
    // Step 12b R5.
    expect(familyTreeCopy.example.clearTitle).toBe('Clear the example and the people you added?');
    expect(familyTreeCopy.example.clearText(['Ann', 'Bo'])).toBe('The example also holds Ann and Bo, added by you. Clearing it removes them too.');
    expect(familyTreeCopy.example.mark).toBe('FICTIONAL EXAMPLE');
    expect(familyTreeCopy.tree.notRecorded).toBe('Not recorded yet');
    expect(familyTreeCopy.tree.moreConditions(3)).toBe('and 3 more');
    expect(familyTreeCopy.record.relative('Edna Ashdown', "great-aunt (father's side)", 'Carcinoma of corpus uteri')).toBe(
      "Edna Ashdown, great-aunt (father's side): Carcinoma of corpus uteri",
    );
  });

  it('is a plain object of strings, string-returning functions and nested objects', () => {
    expect(Object.getPrototypeOf(familyTreeCopy)).toBe(Object.prototype);
    expect(allStrings(familyTreeCopy).length).toBeGreaterThan(20);
  });

  it('leaves the Step 06 copy as it was (the nav label lives here)', () => {
    expect(familyRecordCopy.nav).toEqual({
      label: 'Sections',
      family: 'My family',
      reader: 'Read a certificate',
      questions: 'Questions for your doctor',
    });
  });

  it('contains no banned phrase anywhere, including function results', () => {
    const found = allStrings(familyTreeCopy).flatMap(([path, value]) =>
      BANNED_PHRASES.filter((phrase) => value.toLowerCase().includes(phrase)).map((phrase) => `${path}: ${phrase}`),
    );
    expect(found).toEqual([]);
  });
});

describe('familyTreeCopy.generationHeading', () => {
  it('gives exactly the contract’s table', () => {
    const table: Array<[number, string]> = [
      [7, "Great-great-great-great-great-grandparents' generation"],
      [6, "Great-great-great-great-grandparents' generation"],
      [5, "Great-great-great-grandparents' generation"],
      [4, "Great-great-grandparents' generation"],
      [3, "Great-grandparents' generation"],
      [2, "Grandparents' generation"],
      [1, "Parents' generation"],
      [0, 'Your generation'],
      [-1, "Children's generation"],
      [-2, "Grandchildren's generation"],
      [-3, "Great-grandchildren's generation"],
      [-4, "Great-great-grandchildren's generation"],
      [-5, "Great-great-great-grandchildren's generation"],
      [-6, "Great-great-great-great-grandchildren's generation"],
    ];
    for (const [offset, heading] of table) expect(generationHeading(offset), String(offset)).toBe(heading);
  });

  it('follows G(n) for any integer offset, with ASCII apostrophes only', () => {
    for (let offset = 2; offset <= 40; offset++) {
      const great = 'great-'.repeat(offset - 2);
      const expected = (great + "grandparents' generation").replace(/^g/, 'G');
      expect(generationHeading(offset)).toBe(expected);
      expect(generationHeading(-offset)).toBe((great + "grandchildren's generation").replace(/^g/, 'G'));
    }
    expect(generationHeading(-0)).toBe('Your generation');
    for (let offset = -20; offset <= 20; offset++) expect(generationHeading(offset)).not.toMatch(/[‘’]/);
  });

  it('returns a string for odd arguments, and never throws (design.md C13)', () => {
    expect(generationHeading()).toBe('Your generation');
    expect(generationHeading(1.5)).toBe('');
    expect(generationHeading(Number.NaN)).toBe('');
    expect(generationHeading('2')).toBe('');
    expect(generationHeading(1e300)).toBe('');
  });
});
