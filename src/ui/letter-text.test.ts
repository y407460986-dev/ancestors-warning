// U3: what a letter says. Kinship labels are from the recipient; the screen and "Copy" use the same parts.
import { describe, expect, it } from 'vitest';
import { familyLetters } from '../core/insights';
import { CITATIONS } from '../core/rules';
import { familyInsightsCopy as copy } from '../content/family-insights';
import { familyRecordCopy } from '../content/family-record';
import { createFictionalFamily } from '../demo/fictional-family';
import { letterParts, letterPlainText } from './letter-text';

const { family } = createFictionalFamily();
const [arthurLetter, lilyLetter] = familyLetters(family);

describe('letterParts', () => {
  it('writes to Arthur with labels from Arthur, the citations with full URLs, and R0 under “Not a family risk”', () => {
    if (arthurLetter === undefined) throw new Error('Expected a letter to Arthur');
    const parts = letterParts(family, arthurLetter, true);
    expect(parts.recipientName).toBe('Arthur Ashdown');
    expect(parts.salutation).toBe('Dear Arthur,');
    expect(parts.opening).toBe(copy.letters.opening);
    expect(parts.questions.map((q) => [q.ruleId, q.relatives.map((r) => r.text)])).toEqual([
      ['R1', ['Walter Ashdown, father: Carcinoma of colon']],
      [
        'R2',
        [
          'Arthur Ashdown, you: Cancer of colon',
          "Edna Ashdown, aunt (father's side): Carcinoma of corpus uteri",
          'Walter Ashdown, father: Carcinoma of colon',
        ],
      ],
      ['R5', ['Thomas Ashdown, brother: Sudden heart failure']],
    ]);
    expect(parts.questions[0]).toMatchObject({
      question: arthurLetter.questions[0]?.question,
      citationTitle: CITATIONS.R1.title,
      citationLine: `${CITATIONS.R1.organization}, 2017`,
      url: 'https://doi.org/10.1053/j.gastro.2017.05.013',
    });
    expect(parts.notRiskHeading).toBe('Not a family risk');
    expect(parts.notRisk.map((q) => [q.ruleId, q.relatives.map((r) => r.text)])).toEqual([
      ['R0', ["Hannah Ashdown, grandmother (father's side): Consumption"]],
    ]);
    expect(parts.reassurance).toBe(familyRecordCopy.reassurance);
    expect(parts.notAdvice).toBe('This is not medical advice. Bring these questions to a doctor.');
    expect(parts.closing).toBe('With love,');
    expect(parts.signature).toBe('Alex Ashdown');
    expect(parts.fictional).toEqual({
      mark: 'FICTIONAL EXAMPLE',
      sentence: 'This is a fictional example family. None of these people are real.',
    });
  });

  it('writes to Lily with her mother Margaret behind the diabetes question', () => {
    if (lilyLetter === undefined) throw new Error('Expected a letter to Lily');
    const parts = letterParts(family, lilyLetter, false);
    expect(parts.salutation).toBe('Dear Lily,');
    expect(parts.questions.map((q) => q.ruleId)).toEqual(['R1', 'R2', 'R5', 'R6']);
    expect(parts.questions[3]?.relatives.map((r) => r.text)).toEqual(['Margaret Ashdown, mother: Sugar diabetes']);
    expect(parts.fictional).toBeNull();
  });
});

describe('letterPlainText', () => {
  it('holds everything the letter shows, in order', () => {
    if (arthurLetter === undefined) throw new Error('Expected a letter to Arthur');
    const parts = letterParts(family, arthurLetter, true);
    const text = letterPlainText(parts);
    const lines = text.split('\n');
    expect(lines.slice(0, 5)).toEqual([
      'FICTIONAL EXAMPLE',
      'This is a fictional example family. None of these people are real.',
      '',
      'Dear Arthur,',
      '',
    ]);
    const inOrder = [
      copy.letters.opening,
      `1. ${arthurLetter.questions[0]?.question}`,
      'Because of:',
      '- Walter Ashdown, father: Carcinoma of colon',
      `Where this comes from: ${CITATIONS.R1.title}. ${CITATIONS.R1.organization}, 2017. https://doi.org/10.1053/j.gastro.2017.05.013`,
      `2. ${arthurLetter.questions[1]?.question}`,
      "- Edna Ashdown, aunt (father's side): Carcinoma of corpus uteri",
      `3. ${arthurLetter.questions[2]?.question}`,
      familyRecordCopy.reassurance,
      'Not a family risk',
      "- Hannah Ashdown, grandmother (father's side): Consumption",
      CITATIONS.R0.url,
      'This is not medical advice. Bring these questions to a doctor.',
      'With love,',
      'Alex Ashdown',
    ];
    let from = 0;
    for (const piece of inOrder) {
      const at = text.indexOf(piece, from);
      expect(at, piece).toBeGreaterThanOrEqual(from);
      from = at + piece.length;
    }
    expect(lines[lines.length - 1]).toBe('Alex Ashdown');
  });

  it('leaves out the fictional mark for a real family', () => {
    if (lilyLetter === undefined) throw new Error('Expected a letter to Lily');
    const text = letterPlainText(letterParts(family, lilyLetter, false));
    expect(text.startsWith('Dear Lily,')).toBe(true);
    expect(text).not.toContain('FICTIONAL');
  });
});
