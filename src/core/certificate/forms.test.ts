// Whole-form layouts copied from the real certificates in eval/certificates/ (synthetic lines; the real OCR output is
// tested in real-forms.test.ts).
import { describe, expect, it } from 'vitest';
import { FIELD_KEYS, locateFields, parseAge, parseCertificateDate } from './index';
import type { CertificateFields, FieldKey } from './index';
import { pennsylvania1911, pennsylvania1947, usStandard1910s } from './test-fixtures';

function texts(fields: CertificateFields): Record<FieldKey, string> {
  return Object.fromEntries(FIELD_KEYS.map((key) => [key, fields[key].text])) as Record<FieldKey, string>;
}

describe('Pennsylvania 1911 form (values under labels, two-line labels)', () => {
  const fields = locateFields(pennsylvania1911());

  it('finds every field the rules allow', () => {
    expect(texts(fields)).toEqual({
      fullName: 'Jachonah Walker',
      sex: 'Male',
      dateOfBirth: '', // the "1" in its row is a lone item number beside "I HEREBY CERTIFY" (rule 8)
      age: '28',
      birthplace: 'Virginia',
      fatherName: 'Unknown',
      fatherBirthplace: '',
      motherMaidenName: '',
      motherBirthplace: '',
      dateOfDeath: 'Augt 13 1911',
      causeOfDeath: 'burnt to death in E Fallowfield Twp by persons unknown to the Jury of Inquisition Sudden',
      contributoryCause: '450',
    });
  });

  it('flags blank fields (ditto marks) and low scores for review', () => {
    expect(fields.fatherBirthplace.needsReview).toBe(true);
    expect(fields.fatherBirthplace.labelBox).toBeDefined();
    expect(fields.fatherBirthplace.box).toBeUndefined();
    expect(fields.contributoryCause.needsReview).toBe(true); // the blue registrar stamp was read at 0.6
    expect(fields.fullName.needsReview).toBe(false);
  });

  it('reads a two-line label across both lines', () => {
    expect(fields.fatherName.labelBox).toEqual({ x: 240, y: 1045, w: 70, h: 45 });
    expect(fields.motherMaidenName.labelBox).toEqual({ x: 240, y: 1205, w: 110, h: 45 });
    expect(fields.motherBirthplace.labelBox).toEqual({ x: 240, y: 1285, w: 100, h: 45 });
  });

  it('gives a date the parser can read only as far as it is clear ("Augt" is not a month name)', () => {
    expect(parseCertificateDate(fields.dateOfDeath.text)).toEqual({ year: 1911 });
    expect(parseAge(fields.age.text)).toEqual({ years: 28 });
  });
});

describe('Pennsylvania 1947 form (numbered items, "12. Name" is the father)', () => {
  const fields = locateFields(pennsylvania1947());

  it('finds every field the rules allow', () => {
    expect(texts(fields)).toEqual({
      fullName: 'George F. Erich',
      sex: 'M',
      dateOfBirth: '9 28 1878',
      age: '69 1 11',
      birthplace: 'Allentown, Pa',
      fatherName: 'Henry K. Erich',
      fatherBirthplace: '',
      motherMaidenName: 'Eleanor (Kuder',
      motherBirthplace: '',
      // "9th" is 170 px (8.5h) after "Nov": more than the 4h gap allowed between beside words (rule 13).
      dateOfDeath: 'Nov 1947 12 20 P. M',
      causeOfDeath: 'Coronary Occlusion Due to Carotid Sinus Syndrome Due to Coronary Artery Disease',
      contributoryCause: '',
    });
  });

  it('gives "13. Birthplace" and "15. Birthplace" to the parents named above them (rule 9)', () => {
    expect(fields.fatherBirthplace.labelBox).toEqual({ x: 660, y: 1110, w: 100, h: 20 });
    expect(fields.motherBirthplace.labelBox).toEqual({ x: 660, y: 1200, w: 100, h: 20 });
    expect(fields.birthplace.labelBox).toEqual({ x: 610, y: 940, w: 100, h: 20 });
  });

  it('chooses the longest cause label ("Immediate cause of death" over "cause of death")', () => {
    expect(fields.causeOfDeath.labelBox).toEqual({ x: 1315, y: 800, w: 240, h: 20 });
  });

  it('does not put the item number in the label box', () => {
    // "4. Sex" (60 px wide, 6 characters): the label box starts at "Sex" (character 3), not at "4.".
    expect(fields.sex.labelBox).toEqual({ x: 610, y: 720, w: 30, h: 20 });
  });

  it('gives dates and ages the parser can read', () => {
    expect(parseCertificateDate(fields.dateOfBirth.text)).toEqual({ year: 1878 }); // "9 28": no month name, no guess
    expect(parseCertificateDate(fields.dateOfDeath.text)).toEqual({ year: 1947, month: 11 });
    expect(parseAge(fields.age.text)).toEqual({ years: 69 });
  });
});

describe('1910s US standard form (label and value on one OCR line)', () => {
  const fields = locateFields(usStandard1910s());

  it('finds every field the rules allow', () => {
    expect(texts(fields)).toEqual({
      fullName: 'Margaret W. Kane',
      sex: 'Female',
      dateOfBirth: 'March 15 1846',
      age: '64',
      birthplace: 'Ireland',
      fatherName: 'Patrick Walsh',
      fatherBirthplace: 'Ireland',
      motherMaidenName: 'Mary Day',
      motherBirthplace: 'Ireland',
      dateOfDeath: 'May 2 1912',
      causeOfDeath: 'Lobar Pneumonia',
      contributoryCause: 'Chronic Nephritis',
    });
  });

  it('keeps a surname "Day" outside date, age and cause fields', () => {
    expect(fields.motherMaidenName.text).toBe('Mary Day');
  });

  it('parses the dates', () => {
    expect(parseCertificateDate(fields.dateOfBirth.text)).toEqual({ year: 1846, month: 3, day: 15 });
    expect(parseCertificateDate(fields.dateOfDeath.text)).toEqual({ year: 1912, month: 5, day: 2 });
  });
});
