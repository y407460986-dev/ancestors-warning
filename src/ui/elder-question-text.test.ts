// U2: what each "Ask your elders" card says, for the example family and for the isMe / isCancer arguments.
import { describe, expect, it } from 'vitest';
import type { Family } from '../core/graph';
import { lookupTerm } from '../core/glossary';
import { elderQuestions } from '../core/insights';
import { familyInsightsCopy as copy } from '../content/family-insights';
import { createFictionalFamily } from '../demo/fictional-family';
import { elderQuestionCard } from './elder-question-text';

function cards(family: Family) {
  return elderQuestions(family).map((question, i) => elderQuestionCard(family, question, i));
}

describe('elderQuestionCard', () => {
  it('gives the example family’s three cards, with names, labels from me and both glossary notes', () => {
    const shown = cards(createFictionalFamily().family).map(({ name, label, text, why, note }) => ({ name, label, text, why, note }));
    expect(shown).toEqual([
      {
        name: 'Margaret Ashdown',
        label: 'mother',
        text: 'Who were the parents of Margaret Ashdown? Ask for their names, the years they were born and died, and what illnesses they had.',
        why: copy.elders.why['missing-parents'],
        note: null,
      },
      {
        name: 'Ruth Ashdown',
        label: "grandmother (father's side)",
        text: 'What was behind Ruth Ashdown’s “Apoplexy”, and did a doctor ever say more about it?',
        why: copy.elders.why['unclear-term'],
        note: 'Old records also used apoplexy for other sudden deaths, so it was not always a stroke.',
      },
      {
        name: 'Josiah Ashdown',
        label: "great-grandfather (father's side)",
        text: 'What was behind Josiah Ashdown’s “Dropsy”, and did a doctor ever say more about it?',
        why: copy.elders.why['unclear-term'],
        note: lookupTerm('dropsy').entry?.notes ?? 'missing',
      },
    ]);
  });

  it('asks “Who were your parents?” on my own new record', () => {
    const family: Family = {
      version: 1,
      meId: 'me',
      people: { me: { id: 'me', name: 'Sam Fictional', sex: 'unknown', living: true, conditions: [], sourceIds: [] } },
      parentLinks: [],
    };
    const [card] = cards(family);
    expect(card?.name).toBe('Sam Fictional');
    expect(card?.label).toBe('you');
    expect(card?.text).toBe(
      'Who were your parents? Ask for their names, the years they were born and died, and what illnesses they had.',
    );
  });

  it('asks where an “other cancer” started, and gives each kind its question text', () => {
    const family: Family = {
      version: 1,
      meId: 'me',
      people: {
        me: { id: 'me', name: 'Sam Fictional', sex: 'unknown', living: true, conditions: [], sourceIds: [] },
        mum: {
          id: 'mum',
          name: 'Ann Fictional',
          sex: 'female',
          living: false,
          sourceIds: [],
          conditions: [
            { id: 'a', originalText: 'Carcinoma', category: 'other-cancer', heritability: 'unclear', certainty: 'confirmed' },
            { id: 'b', originalText: 'Sugar diabetes', category: 'diabetes', heritability: 'may_run_in_families', certainty: 'possible' },
          ],
        },
        dad: { id: 'dad', name: 'Bo Fictional', sex: 'male', living: false, conditions: [], sourceIds: [] },
        uf: { id: 'uf', name: 'Unknown father', sex: 'male', living: false, placeholder: true, conditions: [], sourceIds: [] },
      },
      parentLinks: [
        { parentId: 'mum', childId: 'me' },
        { parentId: 'dad', childId: 'me' },
        { parentId: 'uf', childId: 'dad' },
      ],
    };
    // Degree 1 first (dad, then mum's three condition questions in kind order), then degree 2.
    expect(cards(family).map((card) => [card.name, card.label, card.text])).toEqual([
      ['Bo Fictional', 'father', 'What did Bo Fictional die of, and how old were they?'],
      ['Ann Fictional', 'mother', 'How old was Ann Fictional when “Sugar diabetes” was first found?'],
      [
        'Ann Fictional',
        'mother',
        'Where in the body did Ann Fictional’s “Carcinoma” start, and did a doctor ever say more about it?',
      ],
      [
        'Ann Fictional',
        'mother',
        'Is there a record of Ann Fictional’s “Sugar diabetes”, such as a death certificate or a doctor’s letter? Who in the family knew about it?',
      ],
      [
        'Bo Fictional',
        'father',
        'Who were the parents of Bo Fictional? Ask for their names, the years they were born and died, and what illnesses they had.',
      ],
      [
        'Ann Fictional',
        'mother',
        'Who were the parents of Ann Fictional? Ask for their names, the years they were born and died, and what illnesses they had.',
      ],
      [
        'Unknown father',
        "grandfather (father's side)",
        'Who was this person? Ask for a name, the years they were born and died, and what illnesses they had.',
      ],
    ]);
  });
});
