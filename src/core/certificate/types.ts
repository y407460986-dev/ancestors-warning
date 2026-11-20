// Public types of the certificate reader's field locator, exactly as fixed by the Step 05 contract.

export type Point = readonly [number, number];

/** One line of OCR output, in image pixels. */
export interface OcrLine {
  poly: readonly Point[];
  text: string;
  score: number;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type FieldKey =
  | 'fullName'
  | 'sex'
  | 'dateOfBirth'
  | 'age'
  | 'birthplace'
  | 'fatherName'
  | 'fatherBirthplace'
  | 'motherMaidenName'
  | 'motherBirthplace'
  | 'dateOfDeath'
  | 'causeOfDeath'
  | 'contributoryCause';

export type FieldSource = 'auto' | 'user-box' | 'typed';

export interface FieldSuggestion {
  key: FieldKey;
  text: string; // '' when nothing was found
  score: number; // lowest OCR score of the lines used; 0 when text is ''
  box?: Box; // union of the boxes of the words used
  labelBox?: Box; // where the printed label was found
  lineIndexes: number[]; // input lines that gave at least one word, ascending
  needsReview: boolean;
  source: FieldSource;
}

export type CertificateFields = Record<FieldKey, FieldSuggestion>;
