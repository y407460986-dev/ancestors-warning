// Turns a date or an age as written on a certificate into numbers, only when it is clear. Never guesses, never throws.

export interface CertificateDate {
  year?: number;
  month?: number;
  day?: number;
}

export interface CertificateAge {
  years?: number;
  months?: number;
  days?: number;
}

const MONTHS: ReadonlyMap<string, number> = new Map([
  ['jan', 1], ['january', 1],
  ['feb', 2], ['february', 2],
  ['mar', 3], ['march', 3],
  ['apr', 4], ['april', 4],
  ['may', 5],
  ['jun', 6], ['june', 6],
  ['jul', 7], ['july', 7],
  ['aug', 8], ['august', 8],
  ['sep', 9], ['sept', 9], ['september', 9],
  ['oct', 10], ['october', 10],
  ['nov', 11], ['november', 11],
  ['dec', 12], ['december', 12],
]);

const MIN_YEAR = 1700;
const MAX_YEAR = 2100;

function inRange(value: number, min: number, max: number): boolean {
  return Number.isInteger(value) && value >= min && value <= max;
}

function validYear(text: string): number | undefined {
  if (!/^\d{4}$/.test(text)) return undefined;
  const year = Number(text);
  return inRange(year, MIN_YEAR, MAX_YEAR) ? year : undefined;
}

/** A day written as 1–2 digits, optionally with st/nd/rd/th: "3", "03", "3rd". */
function validDay(token: string | undefined): number | undefined {
  if (token === undefined) return undefined;
  const match = /^(\d{1,2})(?:st|nd|rd|th)?$/i.exec(token);
  if (match === null) return undefined;
  const day = Number(match[1]);
  return inRange(day, 1, 31) ? day : undefined;
}

function compact(date: CertificateDate): CertificateDate {
  const result: CertificateDate = {};
  if (date.year !== undefined) result.year = date.year;
  if (date.month !== undefined) result.month = date.month;
  if (date.day !== undefined) result.day = date.day;
  return result;
}

/**
 * "Nov. 3, 1911", "November 3rd 1911", "3 Nov 1911", "11/3/1911", "11-3-1911" → { year: 1911, month: 11, day: 3 }.
 * Only a year → { year }. Nothing valid → {}. "l9l1" → {}; a 2-digit year is never a year.
 */
export function parseCertificateDate(text: string): CertificateDate {
  if (typeof text !== 'string') return {};
  const tokens = text
    .split(/[\s,]+/)
    .map((token) => token.replace(/^[(\[]+|[)\].;:]+$/g, ''))
    .filter((token) => token !== '');

  // US numeric date with a 4-digit year: M/D/YYYY or M-D-YYYY.
  for (const token of tokens) {
    const numeric = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(token);
    if (numeric === null) continue;
    const month = Number(numeric[1]);
    const day = Number(numeric[2]);
    const year = validYear(numeric[3] as string);
    // "13/3/1911" might be day/month: rather than guess, keep only the year.
    if (!inRange(month, 1, 12) || !inRange(day, 1, 31)) return compact({ year });
    return compact({ year, month, day });
  }

  const year = tokens.map(validYear).find((value) => value !== undefined);
  const monthAt = tokens.findIndex((token) => MONTHS.has(token.replace(/\.$/, '').toLowerCase()));
  if (monthAt < 0) return compact({ year });

  const month = MONTHS.get((tokens[monthAt] as string).replace(/\.$/, '').toLowerCase());
  const day = validDay(tokens[monthAt + 1]) ?? validDay(monthAt > 0 ? tokens[monthAt - 1] : undefined);
  return compact({ year, month, day });
}

const UNITS: ReadonlyMap<string, keyof CertificateAge> = new Map([
  ['y', 'years'], ['yr', 'years'], ['yrs', 'years'], ['year', 'years'], ['years', 'years'],
  ['m', 'months'], ['mo', 'months'], ['mos', 'months'], ['month', 'months'], ['months', 'months'],
  ['d', 'days'], ['ds', 'days'], ['da', 'days'], ['das', 'days'], ['day', 'days'], ['days', 'days'],
]);

const LIMITS: Record<keyof CertificateAge, number> = { years: 130, months: 12, days: 31 };

/** "64 yrs. 3 mos. 2 ds." → { years: 64, months: 3, days: 2 }. A first number without a unit means years. */
export function parseAge(text: string): CertificateAge {
  if (typeof text !== 'string') return {};
  const result: CertificateAge = {};
  const pattern = /(\d+)\s*([a-z]+)?/gi;
  let match: RegExpExecArray | null;
  let first = true;
  while ((match = pattern.exec(text)) !== null) {
    const value = Number(match[1]);
    const word = match[2]?.toLowerCase();
    const isFirst = first;
    first = false;
    let part: keyof CertificateAge | undefined;
    if (word === undefined) part = isFirst ? 'years' : undefined;
    else part = UNITS.get(word); // an unknown word ("hrs", "min") is an unknown unit: the number is not used
    if (part === undefined || result[part] !== undefined) continue;
    if (inRange(value, 0, LIMITS[part])) result[part] = value;
  }
  return result;
}
