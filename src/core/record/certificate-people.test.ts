import { describe, expect, it } from 'vitest';
import { getGlossary } from '../glossary';
import { certificatePeople, parseSex, proposeFromCertificate } from './index';
import { KANE_OCR_FIELDS, familyOf, fieldsWith } from './test-fixtures';

describe('R8 parseSex', () => {
  it('reads the female words, ignoring case and anything that is not a–z', () => {
    for (const text of ['female', 'Female', ' FEMALE. ', 'F', 'f.', 'Fem', 'woman', 'Wo-man', '(f)']) {
      expect(parseSex(text), text).toBe('female');
    }
  });

  it('reads the male words', () => {
    for (const text of ['male', 'Male', 'M', 'm.', 'MAN', ' Man ', 'M 1']) expect(parseSex(text), text).toBe('male');
  });

  it('accepts a word of 5+ letters within one edit of "female"', () => {
    for (const text of ['Femal', 'Fenale', 'Femaile', 'emale', 'Fe-male']) expect(parseSex(text), text).toBe('female');
  });

  it('returns unknown for everything else, never guessing male', () => {
    for (const text of ['', 'Fernale', 'mail', 'males', 'Femme', 'Mle', 'a', 'Mann', 'féminin', '—', 'Famle']) {
      expect(parseSex(text), text).toBe('unknown');
    }
  });

  it('applies the fuzzy rule only from 5 letters', () => {
    expect(parseSex('fmal')).toBe('unknown'); // 4 letters, though within 2 edits
    expect(parseSex('femle')).toBe('female'); // 5 letters, 1 edit
  });
});

describe('R9 certificatePeople', () => {
  it('reads the Kane 1912 fields exactly as written', () => {
    expect(certificatePeople(KANE_OCR_FIELDS)).toStrictEqual({
      deceased: {
        name: 'Koargane Buske',
        sex: 'female',
        birthYear: 1832,
        deathYear: 1912,
        birthplace: 'Forland',
        living: false,
      },
      father: { name: 'John Kant', sex: 'male', birthplace: 'Jraland', living: false },
      mother: { name: 'Not Knoon', sex: 'female', birthplace: 'Jrrland', living: false },
      ageAtDeath: 80,
    });
  });

  it('cleans whitespace and leaves out unknown years, an empty birthplace and an unknown age', () => {
    const people = certificatePeople(
      fieldsWith({ fullName: '  Mary \n  Ann   Doe ', sex: 'x', dateOfBirth: 'l9l1', birthplace: '   ', age: 'about' }),
    );
    expect(people).toStrictEqual({
      deceased: { name: 'Mary Ann Doe', sex: 'unknown', living: false },
      father: null,
      mother: null,
    });
    expect(Object.hasOwn(people, 'ageAtDeath')).toBe(false);
  });

  it('makes a parent null when the name is empty after cleaning, and leaves out an empty birthplace', () => {
    const people = certificatePeople(fieldsWith({ fatherName: ' \t ', fatherBirthplace: 'Ohio', motherMaidenName: 'Ann  Lee' }));
    expect(people.father).toBeNull();
    expect(people.mother).toStrictEqual({ name: 'Ann Lee', sex: 'female', living: false });
  });

  it('makes a parent null when the certificate says nobody knew the name ("Unknown", "Not Known", as on 4 of 40)', () => {
    for (const written of ['Unknown', 'Not Known', 'not known.', "Don't know", 'Do not know', 'Not stated', 'N/K', 'UNK']) {
      const people = certificatePeople(fieldsWith({ fatherName: written, fatherBirthplace: 'Ohio', motherMaidenName: written }));
      expect(people.father, written).toBeNull();
      expect(people.mother, written).toBeNull();
    }
    // A name that only contains such a word is still a name.
    expect(certificatePeople(fieldsWith({ fatherName: 'Unknown father' })).father?.name).toBe('Unknown father');
    expect(certificatePeople(fieldsWith({ motherMaidenName: 'Not Knoon' })).mother?.name).toBe('Not Knoon');
  });

  it('estimates nothing: no birth year from the age, no title-casing, no guessed sex', () => {
    const people = certificatePeople(fieldsWith({ fullName: 'jOHN smith', age: '64 yrs', dateOfDeath: 'Nov. 3, 1911' }));
    expect(people.deceased).toStrictEqual({ name: 'jOHN smith', sex: 'unknown', deathYear: 1911, living: false });
    expect(people.ageAtDeath).toBe(64);
  });
});

describe('R10 proposeFromCertificate', () => {
  const dropsy = getGlossary().find((e) => e.term === 'dropsy')!;
  const apoplexy = getGlossary().find((e) => e.term === 'apoplexy')!;

  it('returns the people plus one condition per draft, cause of death first', () => {
    const fields = fieldsWith({ fullName: 'A B', age: '70', causeOfDeath: 'Apoplexy', contributoryCause: 'dropsy; apoplexy' });
    const proposal = proposeFromCertificate(familyOf({}), fields);
    expect(proposal.deceased).toStrictEqual({ name: 'A B', sex: 'unknown', living: false });
    expect(proposal.ageAtDeath).toBe(70);
    expect(proposal.conditions.map((c) => [c.field, c.draft.entry?.term])).toEqual([
      ['causeOfDeath', 'apoplexy'],
      ['contributoryCause', 'dropsy'],
      ['contributoryCause', 'apoplexy'],
    ]);
    expect(proposal.conditions[1]!.condition).toStrictEqual({
      originalText: 'dropsy; apoplexy',
      certainty: 'confirmed',
      ageAtDeath: 70,
      modernTerm: dropsy.modernMeaning[0],
      category: dropsy.category,
      heritability: dropsy.heritability,
    });
    expect(proposal.conditions[0]!.condition.modernTerm).toBe(apoplexy.modernMeaning[0]);
  });

  it('keeps unknown and fuzzy causes without glossary data, and leaves out an unknown age at death', () => {
    const proposal = proposeFromCertificate(familyOf({}), KANE_OCR_FIELDS);
    expect(proposal.conditions).toStrictEqual([
      {
        field: 'causeOfDeath',
        draft: { originalText: 'Canli Candiae dilitatin 2ds', status: 'unknown' },
        condition: { originalText: 'Canli Candiae dilitatin 2ds', certainty: 'confirmed', ageAtDeath: 80 },
      },
    ]);
    const noAge = proposeFromCertificate(familyOf({}), fieldsWith({ causeOfDeath: 'apoplexi' }));
    expect(noAge.conditions[0]!.condition).toStrictEqual({ originalText: 'apoplexi', certainty: 'confirmed' });
    expect(noAge.conditions[0]!.draft.status).toBe('fuzzy');
  });

  it('matches non-placeholder people by normalized name, sorted by id', () => {
    const family = familyOf({
      z: { name: 'John  Kant' },
      a: { name: 'john kant.' },
      B: { name: 'Jöhn-Kant' },
      ph: { name: 'John Kant', placeholder: true },
      former: { name: 'JOHN KANT', placeholder: false },
      other: { name: 'John Kane' },
      m: { name: 'Not Knoon' },
      k: { name: 'Koargane Buske' },
    });
    const proposal = proposeFromCertificate(family, KANE_OCR_FIELDS);
    // "Jöhn-Kant" normalizes to "johnkant", which is not "john kant".
    expect(proposal.matches).toStrictEqual({ deceased: ['k'], father: ['a', 'former', 'z'], mother: ['m'] });
  });

  it('gives empty matches for a missing parent and never matches an empty name', () => {
    const family = familyOf({ dots: { name: '...' }, dash: { name: '-' } });
    const proposal = proposeFromCertificate(family, fieldsWith({ fullName: '..', motherMaidenName: '' }));
    expect(proposal.matches).toStrictEqual({ deceased: [], father: [], mother: [] });
    expect(proposal.mother).toBeNull();
  });
});
