// Unit tests for the insights rules: one describe per rule I1–I4, then the example family's exact results.
// All people are fictional.
import { describe, expect, it } from 'vitest';
import type { Condition } from '../graph';
import { lookupTerm } from '../glossary';
import { CONDITION_CATEGORIES, evaluateRules } from '../rules';
import {
  CONDITION_GROUPS,
  ELDER_QUESTION_KINDS,
  MODULE_NAME,
  conditionGroup,
  doctorTimeline,
  elderQuestions,
  familyLetters,
  personGroups,
} from './index';
import type { ElderQuestion } from './index';
import { createFictionalFamily } from '../../demo/fictional-family';
import { condition, family, person, standardFamily } from './test-fixtures';

const mayRun = (id: string, extra: Partial<Omit<Condition, 'id'>> = {}) =>
  condition(id, { heritability: 'may_run_in_families', ...extra });
const unclear = (id: string, extra: Partial<Omit<Condition, 'id'>> = {}) => condition(id, { heritability: 'unclear', ...extra });

function q(
  kind: ElderQuestion['kind'],
  personId: string,
  degree: ElderQuestion['degree'],
  conditionId: string | null = null,
  note: string | null = null,
): ElderQuestion {
  return { kind, personId, conditionId, degree, note };
}

/** In the standard family dad's parents are not recorded, so every result starts from this question. */
const DAD_MISSING = q('missing-parents', 'dad', 2);

describe('module', () => {
  it('exports MODULE_NAME and the two ordered lists', () => {
    expect(MODULE_NAME).toBe('core/insights');
    expect(ELDER_QUESTION_KINDS).toEqual([
      'missing-parents',
      'unknown-person',
      'cause-unknown',
      'age-unknown',
      'unclear-term',
      'unconfirmed',
    ]);
    expect(CONDITION_GROUPS).toEqual(['heart', 'cancer', 'diabetes', 'not-inherited', 'other']);
    expect(Object.isFrozen(ELDER_QUESTION_KINDS)).toBe(true);
    expect(Object.isFrozen(CONDITION_GROUPS)).toBe(true);
  });
});

describe('I1 elderQuestions', () => {
  it('returns [] without a me, and when meId names nobody', () => {
    const lonely = family([person('a', { living: false })], [], null);
    expect(elderQuestions(lonely)).toEqual([]);
    expect(elderQuestions({ ...lonely, meId: 'ghost' })).toEqual([]);
    expect(elderQuestions({ ...lonely, meId: '__proto__' })).toEqual([]);
  });

  it('asks about my parents when fewer than two are recorded (degree 1)', () => {
    expect(elderQuestions(family([person('me')], [], 'me'))).toEqual([q('missing-parents', 'me', 1)]);
    const oneParent = family([person('me'), person('mum')], ['mum>me'], 'me');
    expect(elderQuestions(oneParent)).toEqual([q('missing-parents', 'me', 1), q('missing-parents', 'mum', 2)]);
  });

  it('asks about the parents of a parent of me with fewer than two parents (degree 2)', () => {
    expect(elderQuestions(standardFamily())).toEqual([DAD_MISSING]);
  });

  it('counts placeholder parents as parents, and never asks about the parents of a placeholder parent', () => {
    const f = family(
      [person('me'), person('uf', { placeholder: true, living: false }), person('um', { placeholder: true, living: false })],
      ['uf>me', 'um>me'],
      'me',
    );
    expect(elderQuestions(f)).toEqual([q('unknown-person', 'uf', 1), q('unknown-person', 'um', 1)]);
  });

  it('checks me even when me is a placeholder', () => {
    expect(elderQuestions(family([person('me', { placeholder: true })], [], 'me'))).toEqual([q('missing-parents', 'me', 1)]);
  });

  it('asks who a placeholder was (not its cause of death), and still asks about its conditions', () => {
    const f = standardFamily({
      mgm: { placeholder: true, living: false },
      mgf: { placeholder: true, living: false, conditions: [mayRun('c1')] },
    });
    expect(elderQuestions(f)).toEqual([
      DAD_MISSING,
      q('unknown-person', 'mgf', 2),
      q('unknown-person', 'mgm', 2),
      q('age-unknown', 'mgf', 2, 'c1'),
    ]);
  });

  it('asks for the cause of death only when living === false and no condition is recorded', () => {
    const f = standardFamily({
      mgm: { living: false },
      mgf: { living: false, deathYear: 1950, conditions: [condition('c1', { heritability: 'not_a_family_risk' })] },
      aunt: { living: true, deathYear: 2000 },
    });
    expect(elderQuestions(f)).toEqual([DAD_MISSING, q('cause-unknown', 'mgm', 2)]);
  });

  it('never asks about me or my own conditions', () => {
    const f = standardFamily({ me: { living: false, conditions: [unclear('c1'), mayRun('c2', { certainty: 'possible' })] } });
    expect(elderQuestions(f)).toEqual([DAD_MISSING]);
  });

  it('includes degree 3, and leaves out distant and unrelated people', () => {
    const f = standardFamily({ cousin: { living: false }, cousinKid: { living: false }, spouse: { living: false } });
    expect(elderQuestions(f)).toEqual([DAD_MISSING, q('cause-unknown', 'cousin', 3)]);
  });

  it('gives each kind of condition question, in kind order, with the condition id', () => {
    const f = standardFamily({
      sister: {
        conditions: [
          mayRun('c1'),
          mayRun('c2', { ageAtDiagnosis: 0, certainty: 'possible' }),
          mayRun('c3', { certainty: 'possible' }),
          unclear('c4'),
          condition('c5'),
          condition('c6', { heritability: 'not_a_family_risk', certainty: 'possible' }),
          mayRun('c7', { ageAtDeath: 40, certainty: 'probable' }),
        ],
      },
    });
    expect(elderQuestions(f)).toEqual([
      q('age-unknown', 'sister', 1, 'c1'),
      q('age-unknown', 'sister', 1, 'c3'),
      q('unclear-term', 'sister', 1, 'c4'),
      q('unclear-term', 'sister', 1, 'c5'),
      q('unconfirmed', 'sister', 1, 'c2'),
      q('unconfirmed', 'sister', 1, 'c3'),
      DAD_MISSING,
    ]);
  });

  it('takes the note of an unclear term from the glossary (exact or fuzzy), otherwise null', () => {
    expect(lookupTerm('Dropsey').status).toBe('fuzzy');
    expect(lookupTerm('Mystery fever').status).toBe('unknown');
    const brights = lookupTerm("Bright's disease");
    expect(brights.status).toBe('exact');
    expect(brights.entry?.notes).toBeUndefined();
    const apoplexyNote = lookupTerm('apoplexy').entry?.notes;
    const dropsyNote = lookupTerm('dropsy').entry?.notes;
    expect(apoplexyNote).toBe('Old records also used apoplexy for other sudden deaths, so it was not always a stroke.');
    expect(dropsyNote).toMatch(/^Dropsy is a sign, not a disease\./);

    const f = standardFamily({
      sister: {
        conditions: [
          unclear('a', { originalText: 'Apoplexy' }),
          unclear('b', { originalText: 'Dropsey' }),
          unclear('c', { originalText: 'Mystery fever' }),
          unclear('d', { originalText: "Bright's disease" }),
          condition('e', { originalText: 'APOPLEXY', category: 'stroke' }),
        ],
      },
    });
    expect(elderQuestions(f)).toEqual([
      q('unclear-term', 'sister', 1, 'a', apoplexyNote),
      q('unclear-term', 'sister', 1, 'b', dropsyNote),
      q('unclear-term', 'sister', 1, 'c', null),
      q('unclear-term', 'sister', 1, 'd', null),
      q('unclear-term', 'sister', 1, 'e', apoplexyNote),
      DAD_MISSING,
    ]);
  });

  it('sorts by degree, kind, person id and condition id, all in plain string order', () => {
    const f = family(
      [
        person('me'),
        person('mum'),
        person('dad'),
        person('mgm', { living: false, conditions: [unclear('k')] }),
        person('mgf', { placeholder: true, living: false }),
        person('aunt', { conditions: [unclear('z'), unclear('a'), unclear('B')] }),
        person('Uncle', { conditions: [unclear('m')] }),
        person('sister', { conditions: [mayRun('b')] }),
        person('gmGone', { living: false }),
      ],
      ['mgm>mum', 'mgf>mum', 'mgm>aunt', 'mgf>aunt', 'mgm>Uncle', 'mgf>Uncle', 'mum>me', 'dad>me', 'mum>sister', 'dad>sister', 'gmGone>dad'],
      'me',
    );
    expect(elderQuestions(f)).toEqual([
      q('age-unknown', 'sister', 1, 'b'),
      q('missing-parents', 'dad', 2),
      q('unknown-person', 'mgf', 2),
      q('cause-unknown', 'gmGone', 2),
      q('unclear-term', 'Uncle', 2, 'm'),
      q('unclear-term', 'aunt', 2, 'B'),
      q('unclear-term', 'aunt', 2, 'a'),
      q('unclear-term', 'aunt', 2, 'z'),
      q('unclear-term', 'mgm', 2, 'k'),
    ]);
  });
});

const crc = (id: string, extra: Partial<Omit<Condition, 'id'>> = {}) => mayRun(id, { category: 'colorectal-cancer', ...extra });
const diabetes = (id: string, extra: Partial<Omit<Condition, 'id'>> = {}) => mayRun(id, { category: 'diabetes', ...extra });
const tb = (id: string) => condition(id, { category: 'infection', heritability: 'not_a_family_risk', originalText: 'Consumption' });

/** [recipient, degree, question rule ids, reassurance rule ids] of each letter. */
function letterSummary(letters: ReturnType<typeof familyLetters>) {
  return letters.map((l) => [l.recipientId, l.degree, l.questions.map((f) => f.ruleId), l.reassurance.map((f) => f.ruleId)]);
}

describe('I2 familyLetters', () => {
  it('returns [] without a me, and when meId names nobody', () => {
    const f = standardFamily({ mum: { conditions: [diabetes('d')] } }, null);
    expect(familyLetters(f)).toEqual([]);
    expect(familyLetters({ ...f, meId: 'ghost' })).toEqual([]);
  });

  it('runs the rules from the recipient’s own place in the family', () => {
    const f = standardFamily({ mgm: { living: false, deathYear: 2000, conditions: [crc('crc', { ageAtDiagnosis: 50 })] } });
    expect(evaluateRules(f)).toEqual([]); // my grandmother is not a first-degree relative of mine
    const letters = familyLetters(f);
    expect(letterSummary(letters)).toEqual([
      ['mum', 1, ['R1'], []],
      ['aunt', 2, ['R1'], []],
    ]);
    for (const letter of letters) {
      const own = evaluateRules({ ...f, meId: letter.recipientId });
      expect(letter.questions).toEqual(own.filter((finding) => finding.kind === 'ask-doctor'));
      expect(letter.reassurance).toEqual(own.filter((finding) => finding.kind === 'reassurance'));
    }
  });

  it('keeps the reassurance with the questions, and skips a relative with reassurance only', () => {
    const onlyTb = standardFamily({ mgm: { living: false, conditions: [tb('tb')] } });
    expect(evaluateRules({ ...onlyTb, meId: 'mum' }).map((f) => f.kind)).toEqual(['reassurance']);
    expect(familyLetters(onlyTb)).toEqual([]);

    const both = standardFamily({
      mgm: { living: false, conditions: [tb('tb')] },
      mgf: { living: false, conditions: [crc('crc', { ageAtDiagnosis: 70 })] },
    });
    expect(letterSummary(familyLetters(both))).toEqual([
      ['mum', 1, ['R1'], ['R0']],
      ['aunt', 2, ['R1'], ['R0']],
    ]);
  });

  it('writes only to living, recorded blood relatives other than me, including distant ones', () => {
    const extra = (f: ReturnType<typeof standardFamily>) => ({
      ...f,
      people: { ...f.people, spouseMum: person('spouseMum') },
      parentLinks: [...f.parentLinks, { parentId: 'spouseMum', childId: 'spouse' }],
    });
    const people = {
      cousin: { living: false, deathYear: 2010, conditions: [diabetes('dm')] },
      spouse: { conditions: [diabetes('dm')] },
    };
    // The aunt and the cousin's child are first-degree relatives of the cousin; the spouse's mother is not my relative.
    expect(letterSummary(familyLetters(extra(standardFamily(people))))).toEqual([
      ['aunt', 2, ['R6'], []],
      ['cousinKid', 'distant', ['R6'], []],
    ]);
    expect(letterSummary(familyLetters(extra(standardFamily({ ...people, aunt: { living: false } }))))).toEqual([
      ['cousinKid', 'distant', ['R6'], []],
    ]);
    expect(letterSummary(familyLetters(extra(standardFamily({ ...people, aunt: { placeholder: true } }))))).toEqual([
      ['cousinKid', 'distant', ['R6'], []],
    ]);

    const mumAffected = familyLetters(standardFamily({ mum: { living: false, conditions: [diabetes('dm')] } }));
    expect(letterSummary(mumAffected)).toEqual([
      ['sister', 1, ['R6'], []],
      ['aunt', 2, ['R6'], []],
      ['mgf', 2, ['R6'], []],
      ['mgm', 2, ['R6'], []],
    ]);
  });

  it('sorts by degree, then by birth year, name and id (comparePeople)', () => {
    const f = family(
      [
        person('me', { birthYear: 1990 }),
        person('mum', { birthYear: 1960 }),
        person('dad', { birthYear: 1958, living: false, conditions: [diabetes('dm')] }),
        person('sister', { birthYear: 1985 }),
        person('abby', { birthYear: 1992 }),
        person('mgm', { living: false, conditions: [diabetes('dm')] }),
        person('mgf'),
        person('aunt', { name: 'Zoe' }),
        person('uncle', { name: 'Ann' }),
      ],
      [
        'mgm>mum',
        'mgf>mum',
        'mgm>aunt',
        'mgf>aunt',
        'mgm>uncle',
        'mgf>uncle',
        'mum>me',
        'dad>me',
        'mum>sister',
        'dad>sister',
        'mum>abby',
        'dad>abby',
      ],
      'me',
    );
    expect(familyLetters(f).map((l) => [l.recipientId, l.degree])).toEqual([
      ['mum', 1],
      ['sister', 1],
      ['abby', 1],
      ['uncle', 2],
      ['aunt', 2],
    ]);
  });
});

/** Me (born `meBirthYear`, or with no birth year for null), dad and mum. */
function timelineFamily(dad: Condition[], mum: Condition[] = [], meBirthYear: number | null = 1990) {
  return family(
    [
      person('me', meBirthYear === null ? {} : { birthYear: meBirthYear }),
      person('dad', { conditions: dad }),
      person('mum', { conditions: mum }),
    ],
    ['dad>me', 'mum>me'],
    'me',
  );
}

const r1 = (fromAge: number, fromYear: number | null, everyYears: number | null, due: boolean) => ({
  ruleId: 'R1',
  fromAge,
  fromYear,
  everyYears,
  due,
});

describe('I3 doctorTimeline', () => {
  it('returns [] without a me, and when meId names nobody', () => {
    const f = timelineFamily([crc('c', { ageAtDiagnosis: 45 })]);
    expect(doctorTimeline({ ...f, meId: null }, 2026)).toEqual([]);
    expect(doctorTimeline({ ...f, meId: 'ghost' }, 2026)).toEqual([]);
  });

  it('starts at 40 with no interval when one relative was diagnosed at 60 or older', () => {
    const f = timelineFamily([crc('c', { ageAtDiagnosis: 65 })]);
    expect(doctorTimeline(f, 2026)).toEqual([r1(40, 2030, null, false)]);
    expect(doctorTimeline(f, 2030)).toEqual([r1(40, 2030, null, true)]);
  });

  it('is early with two affected people at any age', () => {
    const f = timelineFamily([crc('c', { ageAtDiagnosis: 70 })], [crc('c', { ageAtDiagnosis: 75 })]);
    expect(doctorTimeline(f, 2026)).toEqual([r1(40, 2030, 5, false)]);
    const noAges = timelineFamily([crc('c')], [crc('c')]);
    expect(doctorTimeline(noAges, 2026)).toEqual([r1(40, 2030, 5, false)]);
  });

  it('is early with one relative diagnosed before 60, starting 10 years before the youngest age', () => {
    expect(doctorTimeline(timelineFamily([crc('c', { ageAtDiagnosis: 45 })]), 2026)).toEqual([r1(35, 2025, 5, true)]);
    expect(doctorTimeline(timelineFamily([crc('c', { ageAtDeath: 48 })]), 2026)).toEqual([r1(38, 2028, 5, false)]);
    // The age at diagnosis wins over the age at death (`ageAtDiagnosis ?? ageAtDeath`).
    expect(doctorTimeline(timelineFamily([crc('c', { ageAtDiagnosis: 55, ageAtDeath: 45 })]), 2026)).toEqual([
      r1(40, 2030, 5, false),
    ]);
    expect(doctorTimeline(timelineFamily([crc('c', { ageAtDiagnosis: 49.5 })]), 2026)).toEqual([r1(39.5, 2029.5, 5, false)]);
  });

  it('never starts before age 0 or after 40', () => {
    expect(doctorTimeline(timelineFamily([crc('c', { ageAtDiagnosis: 6 })]), 1990)).toEqual([r1(0, 1990, 5, true)]);
    expect(doctorTimeline(timelineFamily([crc('c', { ageAtDiagnosis: 59 })]), 2026)).toEqual([r1(40, 2030, 5, false)]);
  });

  it('is due from exactly the start age, and never due without my birth year', () => {
    const f = timelineFamily([crc('c', { ageAtDiagnosis: 49 })]);
    expect(doctorTimeline(f, 2028)).toEqual([r1(39, 2029, 5, false)]);
    expect(doctorTimeline(f, 2029)).toEqual([r1(39, 2029, 5, true)]);
    const unknownYear = timelineFamily([crc('c', { ageAtDiagnosis: 49 })], [], null);
    expect(doctorTimeline(unknownYear, 3000)).toEqual([r1(39, null, 5, false)]);
  });

  it('gives other rules no age, and makes them due whatever my birth year', () => {
    const entry = { ruleId: 'R6', fromAge: null, fromYear: null, everyYears: null, due: true };
    expect(doctorTimeline(timelineFamily([diabetes('d')]), 2026)).toEqual([entry]);
    expect(doctorTimeline(timelineFamily([diabetes('d')], [], null), 2026)).toEqual([entry]);
  });

  it('lists due entries first in rule order, then the others by start age', () => {
    const f = timelineFamily([crc('c', { ageAtDiagnosis: 49 }), diabetes('d')]);
    expect(doctorTimeline(f, 2026).map((e) => [e.ruleId, e.due])).toEqual([
      ['R6', true],
      ['R1', false],
    ]);
    expect(doctorTimeline(f, 2029).map((e) => [e.ruleId, e.due])).toEqual([
      ['R1', true],
      ['R6', true],
    ]);
  });
});

describe('I4 conditionGroup and personGroups', () => {
  const EXPECTED: Record<string, string> = {
    'colorectal-cancer': 'cancer',
    'advanced-adenoma': 'cancer',
    'endometrial-cancer': 'cancer',
    'small-bowel-cancer': 'cancer',
    'ureter-cancer': 'cancer',
    'renal-pelvis-cancer': 'cancer',
    'breast-cancer': 'cancer',
    'ovarian-cancer': 'cancer',
    'other-cancer': 'cancer',
    'coronary-heart-disease': 'heart',
    'sudden-cardiac-death': 'heart',
    'heart-failure': 'heart',
    stroke: 'heart',
    diabetes: 'diabetes',
    'kidney-disease': 'other',
    infection: 'not-inherited',
    injury: 'not-inherited',
    other: 'other',
  };

  it('puts every category in its group', () => {
    expect(Object.keys(EXPECTED)).toEqual([...CONDITION_CATEGORIES]);
    for (const category of CONDITION_CATEGORIES) {
      expect(conditionGroup({ category }), category).toBe(EXPECTED[category]);
      expect(conditionGroup({ category, heritability: 'may_run_in_families' }), category).toBe(EXPECTED[category]);
    }
  });

  it('lets an earlier group win over not_a_family_risk', () => {
    const nafr = 'not_a_family_risk' as const;
    expect(conditionGroup({ category: 'stroke', heritability: nafr })).toBe('heart');
    expect(conditionGroup({ category: 'colorectal-cancer', heritability: nafr })).toBe('cancer');
    expect(conditionGroup({ category: 'diabetes', heritability: nafr })).toBe('diabetes');
    expect(conditionGroup({ category: 'kidney-disease', heritability: nafr })).toBe('not-inherited');
    expect(conditionGroup({ category: 'other', heritability: nafr })).toBe('not-inherited');
    expect(conditionGroup({ category: 'Stroke', heritability: nafr })).toBe('not-inherited');
    expect(conditionGroup({ heritability: nafr })).toBe('not-inherited');
  });

  it('puts unknown and missing categories in other', () => {
    for (const category of ['Stroke', 'cancer', 'heart', '__proto__', 'toString', '', undefined]) {
      expect(conditionGroup(category === undefined ? {} : { category }), String(category)).toBe('other');
      expect(conditionGroup(category === undefined ? { heritability: 'unclear' } : { category, heritability: 'unclear' })).toBe(
        'other',
      );
    }
  });

  it('gives a person’s distinct groups in CONDITION_GROUPS order, and [] without conditions', () => {
    const p = person('p', {
      conditions: [
        condition('a', { category: 'other' }),
        condition('b', { category: 'breast-cancer' }),
        condition('c', { category: 'heart-failure' }),
        condition('d', { category: 'other-cancer' }),
        condition('e', { category: 'injury' }),
      ],
    });
    expect(personGroups(p)).toEqual(['heart', 'cancer', 'not-inherited', 'other']);
    expect(personGroups(person('q'))).toEqual([]);
    expect(personGroups(person('r', { placeholder: true, conditions: [condition('a', { category: 'diabetes' })] }))).toEqual([
      'diabetes',
    ]);
  });
});

describe('the example family (exact results of the contract)', () => {
  const { family: ashdowns } = createFictionalFamily();
  const id = (key: string) => `fictional-${key}`;
  const nullAges = { fromAge: null, fromYear: null, everyYears: null, due: true };

  it('asks the elders exactly three questions, with both glossary notes', () => {
    expect(elderQuestions(ashdowns)).toEqual([
      q('missing-parents', id('margaret'), 2),
      q(
        'unclear-term',
        id('ruth'),
        2,
        'fictional-ruth-1',
        'Old records also used apoplexy for other sudden deaths, so it was not always a stroke.',
      ),
      q('unclear-term', id('josiah'), 3, 'fictional-josiah-1', lookupTerm('dropsy').entry?.notes ?? 'missing note'),
    ]);
  });

  it('writes two letters, to Arthur and to Lily, both degree 1 (none to Margaret)', () => {
    expect(letterSummary(familyLetters(ashdowns))).toEqual([
      [id('arthur'), 1, ['R1', 'R2', 'R5'], ['R0']],
      [id('lily'), 1, ['R1', 'R2', 'R5', 'R6'], ['R0']],
    ]);
  });

  it('puts R2, R5 and R6 at the next check-up in 2026, then R1 from age 39 (2029) every 5 years', () => {
    expect(doctorTimeline(ashdowns, 2026)).toEqual([
      { ruleId: 'R2', ...nullAges },
      { ruleId: 'R5', ...nullAges },
      { ruleId: 'R6', ...nullAges },
      r1(39, 2029, 5, false),
    ]);
    expect(doctorTimeline(ashdowns, 2029)).toEqual([
      r1(39, 2029, 5, true),
      { ruleId: 'R2', ...nullAges },
      { ruleId: 'R5', ...nullAges },
      { ruleId: 'R6', ...nullAges },
    ]);
  });

  it('gives each person the contract’s groups', () => {
    const groups = Object.fromEntries(Object.values(ashdowns.people).map((p) => [p.id, personGroups(p)]));
    expect(groups).toEqual({
      [id('josiah')]: ['other'],
      [id('hannah')]: ['not-inherited'],
      [id('walter')]: ['cancer'],
      [id('ruth')]: ['heart'],
      [id('edna')]: ['cancer'],
      [id('arthur')]: ['cancer'],
      [id('margaret')]: ['diabetes'],
      [id('thomas')]: ['heart'],
      [id('alex')]: [],
      [id('lily')]: [],
    });
  });
});
