import { describe, expect, it } from 'vitest';
import { parseAge, parseCertificateDate } from './index';

describe('parseCertificateDate', () => {
  it.each([
    ['Nov. 3, 1911', { year: 1911, month: 11, day: 3 }],
    ['Nov 3 1911', { year: 1911, month: 11, day: 3 }],
    ['November 3rd 1911', { year: 1911, month: 11, day: 3 }],
    ['3 Nov 1911', { year: 1911, month: 11, day: 3 }],
    ['3 Nov. 1911', { year: 1911, month: 11, day: 3 }],
    ['Sept. 21, 1918', { year: 1918, month: 9, day: 21 }],
    ['sept 21 1918', { year: 1918, month: 9, day: 21 }],
    ['Sep 21 1918', { year: 1918, month: 9, day: 21 }],
    ['AUGUST 1st, 1880', { year: 1880, month: 8, day: 1 }],
    ['May 2 1912', { year: 1912, month: 5, day: 2 }],
    ['Jan 31 1700', { year: 1700, month: 1, day: 31 }],
    ['Dec 1 2100', { year: 2100, month: 12, day: 1 }],
    ['Nov 9th 1947 12 20 P.M', { year: 1947, month: 11, day: 9 }],
    ['11/3/1911', { year: 1911, month: 11, day: 3 }],
    ['11-3-1911', { year: 1911, month: 11, day: 3 }],
    ['8/18/1911.', { year: 1911, month: 8, day: 18 }],
  ])('%j → %j', (text, expected) => {
    expect(parseCertificateDate(text)).toEqual(expected);
  });

  it('returns only the year when that is all that is clear', () => {
    expect(parseCertificateDate('1911')).toEqual({ year: 1911 });
    expect(parseCertificateDate('Augt 13 1911')).toEqual({ year: 1911 }); // "Augt" is not a month name
    expect(parseCertificateDate('9 28 1878')).toEqual({ year: 1878 }); // no month name: no day is guessed
    expect(parseCertificateDate('13/3/1911')).toEqual({ year: 1911 }); // day/month order unclear
  });

  it('returns a month and day without a year when the year is not 4 digits', () => {
    expect(parseCertificateDate('Nov 3 11')).toEqual({ month: 11, day: 3 });
    expect(parseCertificateDate('Nov 1911')).toEqual({ year: 1911, month: 11 });
  });

  it('never guesses', () => {
    expect(parseCertificateDate('l9l1')).toEqual({});
    expect(parseCertificateDate('11/3/11')).toEqual({});
    expect(parseCertificateDate('Nov 32 1911')).toEqual({ year: 1911, month: 11 });
    expect(parseCertificateDate('1699')).toEqual({});
    expect(parseCertificateDate('2101')).toEqual({});
    expect(parseCertificateDate('19111')).toEqual({});
    expect(parseCertificateDate('')).toEqual({});
    expect(parseCertificateDate('unknown')).toEqual({});
  });
});

describe('parseAge', () => {
  it.each([
    ['64 yrs. 3 mos. 2 ds.', { years: 64, months: 3, days: 2 }],
    ['64 years 3 months 2 days', { years: 64, months: 3, days: 2 }],
    ['64Y 3M 2D', { years: 64, months: 3, days: 2 }],
    ['64 yr 3 mo 2 da', { years: 64, months: 3, days: 2 }],
    ['2 das', { days: 2 }],
    ['64', { years: 64 }],
    ['28', { years: 28 }],
    ['66 yrs. 3 mos. 12 ds', { years: 66, months: 3, days: 12 }],
    ['3 mos.', { months: 3 }],
    ['1 day', { days: 1 }],
    ['69 1 11', { years: 69 }],
  ])('%j → %j', (text, expected) => {
    expect(parseAge(text)).toEqual(expected);
  });

  it('keeps only parts inside their ranges', () => {
    expect(parseAge('131 years')).toEqual({});
    expect(parseAge('130 years 13 months 32 days')).toEqual({ years: 130 });
    expect(parseAge('0 yrs 12 mos 31 ds')).toEqual({ years: 0, months: 12, days: 31 });
  });

  it('does not read a number with an unknown unit as years', () => {
    expect(parseAge('2 hrs')).toEqual({});
    expect(parseAge('30 min')).toEqual({});
  });

  it('returns {} when nothing is found', () => {
    expect(parseAge('')).toEqual({});
    expect(parseAge('unknown')).toEqual({});
  });
});
