// Test-only helpers: OCR lines laid out like the real forms in eval/certificates/. Not exported from index.ts.
// Printed text is 20 px high, handwriting 30–40 px; every character is 10 px wide unless stated.
import { analyzeLabels, readingPositions } from './labels';
import type { LabelAnalysis } from './labels';
import { lineInfo } from './tokens';
import type { LineInfo } from './tokens';
import type { OcrLine } from './types';

/** The label analysis locateFields builds for these lines (sideways lines left out, as in rule 2). */
export function analyzePage(input: readonly OcrLine[]): LabelAnalysis & { lines: LineInfo[] } {
  const lines = input.map(lineInfo).filter((info) => !info.sideways);
  const analysis = analyzeLabels(lines, new Map(lines.map((info) => [info.index, info])), readingPositions(lines));
  return { ...analysis, lines };
}

/** "kind:PHRASE" of every accepted match, for compact assertions. */
export function matchedPhrases(input: readonly OcrLine[]): string[] {
  return analyzePage(input).matches.map((match) => `${match.def.kind}:${match.def.phrase}`);
}

export interface LineOptions {
  h?: number;
  w?: number;
  score?: number;
  /** Width of one character, used when `w` is not given. */
  cw?: number;
}

/** A rectangular OCR line whose top-left corner is (x, y). */
export function line(text: string, x: number, y: number, options: LineOptions = {}): OcrLine {
  const h = options.h ?? 20;
  const w = options.w ?? text.length * (options.cw ?? 10);
  return {
    poly: [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ],
    text,
    score: options.score ?? 0.95,
  };
}

/** Handwriting: taller line. */
export function hand(text: string, x: number, y: number, options: LineOptions = {}): OcrLine {
  return line(text, x, y, { h: 30, ...options });
}

/**
 * Pennsylvania 1911 (Zachariah Walker): values under or beside labels, "NAME OF / FATHER", "MAIDEN NAME / OF MOTHER"
 * and "BIRTHPLACE / OF MOTHER" printed on two lines, ditto marks for unknown parents, medical half from x = 1060.
 */
export function pennsylvania1911(): OcrLine[] {
  return [
    line('PLACE OF DEATH.', 340, 160),
    line('(If death occurs away from', 240, 490, { cw: 9 }),
    line('USUAL RESIDENCE', 300, 510),
    line('give facts called for under', 240, 530, { cw: 9 }),
    line('FULL NAME', 655, 530),
    hand('Jachonah Walker', 900, 515, { h: 40 }),
    line('PERSONAL AND STATISTICAL PARTICULARS', 320, 590, { cw: 9 }),
    line('MEDICAL CERTIFICATE OF DEATH', 1200, 590),
    line('SEX', 240, 645),
    line('COLOR', 628, 645),
    line('DATE OF DEATH', 1060, 640),
    hand('Male', 345, 668),
    hand('black', 760, 663),
    hand('Augt 13 1911', 1270, 670),
    line('(Month) (Day) (Year)', 1300, 700),
    line('DATE OF BIRTH', 240, 705),
    line('I HEREBY CERTIFY, That I attended deceased from', 1135, 740, { cw: 14 }),
    line('1', 850, 735),
    line('(Month) (Day) (Year)', 500, 760),
    line('......190.......to......190', 1060, 790),
    line('AGE', 240, 805),
    hand('28', 300, 800, { h: 40 }),
    line('years, months, days', 420, 845),
    line('SINGLE, MARRIED,', 240, 880),
    line('and that death occurred, on the date stated above, at', 1060, 885, { cw: 14 }),
    line('WIDOWED, OR DIVORCED', 240, 905),
    hand('Single', 650, 895, { h: 40 }),
    line('M. The CAUSE OF DEATH was as follows:', 1060, 930),
    line('BIRTHPLACE', 240, 965),
    hand('burnt to death in E Fallowfield Twp', 1065, 975, { h: 40, cw: 20 }),
    line('(State or country)', 240, 990),
    hand('Virginia', 565, 1005),
    line('NAME OF', 240, 1045),
    hand('by persons unknown to the', 1070, 1030, { h: 40, cw: 25 }),
    line('FATHER', 240, 1070),
    hand('Unknown', 480, 1060, { h: 40 }),
    hand('Jury of Inquisition', 1062, 1075, { h: 40, cw: 25 }),
    line('BIRTHPLACE OF FATHER', 240, 1125),
    hand('"', 680, 1130, { h: 20 }),
    hand('Sudden', 1340, 1125),
    line('(Duration)', 1500, 1130),
    line('Days', 1800, 1130),
    line('(State or country)', 240, 1150),
    line('Contributory', 1060, 1185),
    hand('450', 1250, 1170, { h: 60, w: 90, score: 0.6 }),
    line('MAIDEN NAME', 240, 1205),
    hand('"', 680, 1215, { h: 20 }),
    line('OF MOTHER', 240, 1230),
    line('(Duration)', 1500, 1245),
    line('BIRTHPLACE', 240, 1285),
    line('(Signed)', 1065, 1300),
    line('OF MOTHER', 240, 1310),
    hand('"', 680, 1320, { h: 20 }),
    line('(State or country)', 240, 1335),
    line('OCCUPATION', 240, 1370),
    hand('Trimmer', 500, 1385, { h: 40 }),
    line('THE ABOVE STATED PERSONAL PARTICULARS ARE', 240, 1445, { cw: 9 }),
  ];
}

/**
 * Pennsylvania 1947 (George Franklin Erich, 1939+ US standard form): numbered items, "12. Name" is the father's name
 * (FATHER / MOTHER are printed sideways), values beside labels, medical certification from x = 1310.
 * The real form prints "5. Color or / race" on two lines; here OCR read it as one line.
 */
export function pennsylvania1947(): OcrLine[] {
  return [
    line('3. (a) FULL NAME', 575, 550),
    hand('George F. Erich', 850, 535, { h: 40 }),
    line('MEDICAL CERTIFICATION', 1500, 590),
    line('20. Date of death: Month', 1310, 620),
    hand('Nov', 1600, 610),
    line('day', 1720, 620),
    hand('9th', 1800, 605),
    hand('1947', 1400, 645),
    hand('12', 1640, 645),
    hand('20 P.M.', 1800, 645),
    line('year', 1315, 655),
    line('hour', 1560, 655),
    line('minute', 1700, 655),
    line('6. (a) Single, widowed, mar-', 960, 680),
    line('21. I HEREBY CERTIFY, That an inquest was held upon the', 1310, 690, { cw: 13 }),
    line('4. Sex', 580, 720),
    hand('M.', 650, 715),
    line('5. Color or race', 785, 720, { cw: 8 }),
    hand('W', 920, 712),
    line('ried, divorced', 1000, 720, { cw: 9 }),
    hand('Married', 1140, 705, { h: 40, cw: 12 }),
    line('giving the cause of death as follows:', 1350, 770, { cw: 12 }),
    line('DURATION', 1930, 770),
    line('Immediate cause of death', 1315, 800),
    line('7. Birth date of deceased', 580, 805),
    hand('9', 920, 790),
    hand('28', 1000, 790),
    hand('1878', 1080, 790),
    line('(Month) (Day) (Year)', 920, 830),
    hand('Coronary Occlusion', 1375, 830, { h: 40, cw: 20 }),
    line('8. AGE: Years', 585, 865),
    line('Months', 800, 865),
    line('Days', 920, 865),
    line('If less than one day', 1010, 865),
    hand('Carotid Sinus Syndrome', 1420, 870, { h: 40, cw: 25 }),
    line('Due to', 1315, 885),
    hand('69', 640, 900),
    hand('1', 830, 900),
    hand('11', 935, 900),
    line('hr.', 1080, 905),
    line('min.', 1230, 905),
    hand('Coronary Artery Disease', 1420, 925, { h: 40, cw: 25 }),
    line('9. Birthplace', 580, 940),
    hand('Allentown, Pa', 760, 925, { h: 40 }),
    line('Due to', 1315, 940),
    line('(City, town, or county)', 780, 965),
    line('(State or foreign country)', 1000, 965, { cw: 8 }),
    line('Other conditions', 1340, 990),
    line('10. Usual occupation', 580, 1010),
    hand('Proprietor', 800, 995),
    line('(Include pregnancy within 3 months of death)', 1340, 1015, { cw: 9 }),
    line('12. Name', 620, 1075),
    hand('Henry K. Erich', 760, 1060, { h: 40 }),
    line('Major findings:', 1340, 1075),
    hand('Pa', 1180, 1095),
    line('13. Birthplace', 620, 1110),
    line('(City, town, or county)', 780, 1130),
    line('(State or foreign country)', 1000, 1130, { cw: 8 }),
    line('14. Maiden name', 620, 1165),
    hand('Eleanor (Kuder)', 790, 1150, { h: 40 }),
    hand('Pa.', 1180, 1190),
    line('15. Birthplace', 620, 1200),
    line('(City, town, or county)', 780, 1220),
    line('16. (a) Informant\'s own signature', 600, 1250),
  ];
}

/**
 * 1910s US Standard Certificate of Death (numbered items, e.g. Margaret W. Kane 1912): several OCR lines hold a
 * printed label and its handwritten value together ("7 AGE 64 If LESS than 1 day").
 */
export function usStandard1910s(): OcrLine[] {
  return [
    line('1 PLACE OF DEATH', 300, 60),
    line('2 FULL NAME Margaret W. Kane', 300, 120),
    line('PERSONAL AND STATISTICAL PARTICULARS', 300, 170, { cw: 9 }),
    line('MEDICAL CERTIFICATE OF DEATH', 1100, 170),
    line('16 DATE OF DEATH', 1100, 200),
    hand('May 2 1912', 1300, 195),
    line('3 SEX Female', 300, 230),
    line('4 COLOR OR RACE White', 600, 230),
    line('(Month) (Day) (Year)', 1300, 230),
    line('17 I HEREBY CERTIFY, that I attended deceased from', 1100, 260, { cw: 12 }),
    line('5 SINGLE, MARRIED, WIDOWED OR DIVORCED Widowed', 300, 290, { cw: 9 }),
    line('The CAUSE OF DEATH* was as follows:', 1100, 320),
    line('6 DATE OF BIRTH', 300, 350),
    hand('Lobar Pneumonia', 1150, 345),
    hand('March 15 1846', 560, 345),
    line('(Month) (Day) (Year)', 700, 380),
    line('(Duration) 5 days', 1400, 385),
    line('7 AGE 64 If LESS than 1 day', 300, 420),
    line('Contributory (Secondary)', 1100, 440),
    hand('Chronic Nephritis', 1350, 430),
    line('(Duration) 2 yrs', 1400, 480),
    line('8 OCCUPATION Housewife', 300, 490),
    line('9 BIRTHPLACE (State or country) Ireland', 300, 550),
    line('10 NAME OF FATHER Patrick Walsh', 300, 610),
    line('11 BIRTHPLACE OF FATHER (State or country) Ireland', 300, 670, { cw: 9 }),
    line('12 MAIDEN NAME OF MOTHER Mary Day', 300, 730),
    line('13 BIRTHPLACE OF MOTHER (State or country) Ireland', 300, 790, { cw: 9 }),
    line('14 THE ABOVE IS TRUE TO THE BEST OF MY KNOWLEDGE', 300, 850, { cw: 8 }),
  ];
}
