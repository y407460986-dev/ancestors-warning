// The family-record copy: the exact kinship table (U3), the six required sentences (U11), a plain-words message for
// every GraphErrorCode (U4), and no banned phrase in any string, including function results.
import { describe, expect, it } from 'vitest';
import type { GraphErrorCode, Sex } from '../core/graph';
import type { Kinship, KinshipKey } from '../core/record';
import { BANNED_PHRASES, CONDITION_CATEGORIES } from '../core/rules';
import { familyRecordCopy } from '../content/family-record';

const { kinshipLabel } = familyRecordCopy;
const SEXES: readonly Sex[] = ['female', 'male', 'unknown'];

/** Every string in the copy, calling each function with typical and odd arguments. */
function allStrings(value: unknown, path = 'copy'): Array<[string, string]> {
  if (typeof value === 'string') return [[path, value]];
  if (typeof value === 'function') {
    const argumentSets: unknown[][] = [
      [],
      ['Margaret W. Kane, 1912', 1903],
      [0, 0],
      [1],
      [2],
      [5_000_000, 12_718_080],
      [null, undefined],
      [{}, {}],
      [['Ann', 'Bo', 'Cy']],
      [{ key: 'grandparent', up: 4, down: 0, side: 'mother' }, 'female'],
      [{ key: 'aunt-uncle', up: 2, down: 1, side: 'father' }, 'male'],
      ['high'],
      ['parent-not-older'],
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

/** The contract's table, row by row: [key, female, male, unknown]; G() rows use the prefix for up/down − 2. */
const TABLE: ReadonlyArray<readonly [KinshipKey, string, string, string]> = [
  ['self', 'you', 'you', 'you'],
  ['parent', 'mother', 'father', 'parent'],
  ['child', 'daughter', 'son', 'child'],
  ['sibling', 'sister', 'brother', 'sibling'],
  ['half-sibling', 'half-sister', 'half-brother', 'half-sibling'],
  ['grandparent', 'grandmother', 'grandfather', 'grandparent'],
  ['grandchild', 'granddaughter', 'grandson', 'grandchild'],
  ['aunt-uncle', 'aunt', 'uncle', 'aunt or uncle'],
  ['niece-nephew', 'niece', 'nephew', 'niece or nephew'],
  ['cousin', 'first cousin', 'first cousin', 'first cousin'],
  ['other-blood', 'blood relative', 'blood relative', 'blood relative'],
  ['not-blood', 'not a blood relative', 'not a blood relative', 'not a blood relative'],
];

/** The (up, down) that kinshipOf gives for the base form of each key. */
const BASE_SHAPE: Record<KinshipKey, [number, number]> = {
  self: [0, 0],
  parent: [1, 0],
  child: [0, 1],
  sibling: [1, 1],
  'half-sibling': [1, 1],
  grandparent: [2, 0],
  grandchild: [0, 2],
  'aunt-uncle': [2, 1],
  'niece-nephew': [1, 2],
  cousin: [2, 2],
  'other-blood': [3, 3],
  'not-blood': [0, 0],
};

describe('familyRecordCopy.kinshipLabel', () => {
  it('gives exactly the table label for every key and sex', () => {
    for (const [key, ...labels] of TABLE) {
      const [up, down] = BASE_SHAPE[key];
      SEXES.forEach((sex, i) => expect(kinshipLabel({ key, up, down }, sex), `${key}/${sex}`).toBe(labels[i]));
    }
  });

  it('adds G(up − 2) for grandparents and aunts/uncles, and G(down − 2) for grandchildren and nieces/nephews', () => {
    const cases: Array<[Kinship, Sex, string]> = [
      [{ key: 'grandparent', up: 3, down: 0 }, 'male', 'great-grandfather'],
      [{ key: 'grandparent', up: 5, down: 0 }, 'unknown', 'great-great-great-grandparent'],
      [{ key: 'grandchild', up: 0, down: 3 }, 'female', 'great-granddaughter'],
      [{ key: 'grandchild', up: 0, down: 4 }, 'male', 'great-great-grandson'],
      [{ key: 'aunt-uncle', up: 3, down: 1 }, 'female', 'great-aunt'],
      [{ key: 'aunt-uncle', up: 4, down: 1 }, 'unknown', 'great-great-aunt or uncle'],
      [{ key: 'niece-nephew', up: 1, down: 3 }, 'male', 'great-nephew'],
      [{ key: 'niece-nephew', up: 1, down: 4 }, 'unknown', 'great-great-niece or nephew'],
      // No G() for the other keys, whatever up and down are.
      [{ key: 'cousin', up: 2, down: 2 }, 'female', 'first cousin'],
      [{ key: 'other-blood', up: 4, down: 3 }, 'male', 'blood relative'],
    ];
    for (const [kinship, sex, label] of cases) expect(kinshipLabel(kinship, sex)).toBe(label);
  });

  it('appends the side with an ASCII apostrophe (the contract\'s examples)', () => {
    expect(kinshipLabel({ key: 'grandparent', up: 3, down: 0, side: 'mother' }, 'female')).toBe(
      "great-grandmother (mother's side)",
    );
    expect(kinshipLabel({ key: 'aunt-uncle', up: 2, down: 1, side: 'father' }, 'male')).toBe("uncle (father's side)");
    expect(kinshipLabel({ key: 'cousin', up: 2, down: 2, side: 'father' }, 'unknown')).toBe("first cousin (father's side)");
    expect(kinshipLabel({ key: 'grandparent', up: 2, down: 0, side: 'mother' }, 'unknown')).toBe(
      "grandparent (mother's side)",
    );
  });

  it('never throws on odd input (design.md C20)', () => {
    expect(kinshipLabel({ key: 'grandparent', up: 1, down: 0 }, 'female')).toBe('grandmother');
    expect(kinshipLabel(undefined, undefined)).toBe('not a blood relative');
    expect(kinshipLabel({ key: 'nope' as KinshipKey, up: 0, down: 0 }, 'male')).toBe('not a blood relative');
  });
});

describe('familyRecordCopy', () => {
  it('contains the six required sentences word for word', () => {
    const strings = allStrings(familyRecordCopy).map(([, value]) => value);
    for (const sentence of [
      'This is not medical advice. Bring these questions to a doctor.',
      'Many people with a family history never get the disease, and screening can find problems early.',
      'This person is living. Ask their permission before you record their health information.',
      'This person is not connected to you yet, so they do not count in the questions for your doctor.',
      'Your family record is saved only in this browser. It is never uploaded.',
      'Delete your whole family record from this browser? This cannot be undone. Export it first if you want a copy.',
    ]) {
      expect(strings).toContain(sentence);
    }
    expect(familyRecordCopy.notAdvice).toBe('This is not medical advice. Bring these questions to a doctor.');
    expect(familyRecordCopy.deleteConfirm).toContain('This cannot be undone.');
  });

  it('has a plain-words message for every GraphErrorCode', () => {
    const codes: GraphErrorCode[] = [
      'unknown-person',
      'duplicate-id',
      'self-link',
      'duplicate-link',
      'too-many-parents',
      'cycle',
      'parent-not-older',
      'invalid-json',
      'invalid-schema',
    ];
    expect(Object.keys(familyRecordCopy.errors).sort()).toEqual([...codes].sort());
    for (const code of codes) {
      expect(familyRecordCopy.errors[code].length).toBeGreaterThan(10);
      expect(familyRecordCopy.errorFor(code)).toBe(familyRecordCopy.errors[code]);
      expect(familyRecordCopy.errors[code]).not.toContain(code);
    }
  });

  it('labels all 18 condition categories and the three certainty answers, as U6 says', () => {
    expect(Object.keys(familyRecordCopy.conditions.categories)).toEqual([...CONDITION_CATEGORIES]);
    expect(familyRecordCopy.conditions.notSure).toBe('Not sure');
    expect(familyRecordCopy.conditions.certaintyOptions).toEqual({
      confirmed: 'On a record (certificate or doctor’s letter)',
      probable: 'A doctor told the family',
      possible: 'Family memory',
    });
    expect(familyRecordCopy.glossary.unknown).toBe('Unknown term — please check');
    expect(familyRecordCopy.glossary.didYouMean('apoplexy')).toBe('Did you mean ‘apoplexy’? Please check.');
    expect(familyRecordCopy.glossary.useThis).toBe('Yes, use this');
    expect(familyRecordCopy.nav).toMatchObject({
      family: 'My family',
      reader: 'Read a certificate',
      questions: 'Questions for your doctor',
    });
    expect(familyRecordCopy.data.fileName('2026-11-23')).toBe('family-record-2026-11-23.json');
  });

  it('has the Step 12 W words', () => {
    const c = familyRecordCopy;
    expect(c.status.unavailable).toBe(
      'This browser cannot save here (for example, in a private window). You can still use this page, then save a backup file before you close it.',
    );
    expect([c.status.undo, c.status.redo, c.status.reload]).toEqual(['Undo', 'Redo', 'Reload']);
    // W's "Your family record is safe." breaks the banned-phrase rule (design.md, contract issue 2).
    expect(c.status.viewFailed).toBe('This page could not be opened. Your family record has not changed.');
    expect(c.broken.text).toBe(
      'The family record saved in this browser could not be opened. Nothing has been deleted. Download a copy first, then start over with an empty record.',
    );
    expect(c.errors['unknown-person']).toBe('That person is no longer in your family record. Please close this form and try again.');
    expect(c.errors['invalid-schema']).toBe('Some details are missing. Please check them and try again.');
    expect([c.personFields.life, c.personFields.living, c.personFields.died, c.personFields.lifeRequired]).toEqual([
      'Are they living?',
      'Living',
      'Has died',
      'Please choose: living, or has died.',
    ]);
    expect(c.personFields.yearInvalid).toBe('Please write the year in numbers, such as 1923.');
    expect(c.personFields.ageInvalid).toBe('Please write the age in numbers, such as 52.');
    expect(c.start.intro).toBe('Everything here is arranged around you. Start with your name. The rest is optional.');
    expect(c.start.openBackup).toBe('Open a saved backup');
    expect(c.add.relation).toBe('Who are they?');
    expect(c.add.words).toEqual({ mother: 'Mother', father: 'Father', sister: 'Sister', brother: 'Brother', daughter: 'Daughter', son: 'Son' });
    expect(c.add.siblingNote).toBe(
      'If their parents are not recorded yet, “Unknown father” and “Unknown mother” are added so the brothers and sisters stay together. You can fill in their names later.',
    );
    expect(c.people.deceased).toBe('has died');
    expect([c.people.readCertificate, c.people.connect, c.people.connectHeading('Ann')]).toEqual([
      'Read a certificate',
      'Connect to the family',
      'How is Ann related?',
    ]);
    expect(c.people.deletedLinks('Ann', ['Bo', 'Cy'])).toBe('Ann was deleted, with the links to Bo and Cy.');
    expect([c.conditions.textLabel, c.conditions.textHint, c.conditions.certainty]).toEqual([
      'Illness or cause of death',
      'Use the words of the record or of the family, such as “dropsy” or “sugar diabetes”.',
      'How do you know?',
    ]);
    expect([c.data.export, c.data.exportNote, c.data.savedFile, c.data.import, c.data.importInvalid, c.data.importTitle, c.data.importConfirm]).toEqual([
      'Save a backup file',
      'Saves one file to your device. You can open it again on this or another computer.',
      'Saved',
      'Open a saved backup',
      'This file is not a backup that this page can read. Nothing was changed.',
      'Replace your family record?',
      'Replace',
    ]);
    expect(c.common.keep).toBe('Keep');
    expect([
      c.review.whoDied,
      c.review.notConnectedOption,
      c.review.chooseWord,
      c.review.yourName,
      c.review.continue,
      c.review.addFather,
      c.review.addMother,
      c.review.backToAnswers,
    ]).toEqual([
      'Who is this certificate for?',
      'Not sure yet',
      'Choose how they are related',
      'First, your name. The family is arranged around you.',
      'Continue',
      'Add the father',
      'Add the mother',
      'Back to the details',
    ]);
    expect(c.review.intro).toBe(
      'Check who this certificate is about, and how they fit into your family. Only the details you checked are used. The image itself is not kept.',
    );
    expect([c.review.notOnCertificate, c.review.noCauses, c.review.ageAtDeathUnknown]).toEqual([
      'Not found on this certificate.',
      'No cause of death was found. You can add one later on “My family”.',
      'Age at death: not found',
    ]);
  });

  it('contains no banned phrase anywhere, including function results', () => {
    const found = allStrings(familyRecordCopy).flatMap(([path, value]) =>
      BANNED_PHRASES.filter((phrase) => value.toLowerCase().includes(phrase)).map((phrase) => `${path}: ${phrase}`),
    );
    expect(found).toEqual([]);
  });
});
