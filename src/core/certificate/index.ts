// Maps OCR lines to death-certificate fields (printed-label anchors + geometry). Pure TypeScript: no React, DOM,
// network or OCR SDK imports, and no AI. Every word of every suggestion comes from the OCR lines.
// Spec: .kiro/specs/certificate-reader/

export type {
  Point,
  OcrLine,
  Box,
  FieldKey,
  FieldSource,
  FieldSuggestion,
  CertificateFields,
} from './types';

export {
  FIELD_KEYS,
  REVIEW_THRESHOLD,
  FIELD_LABELS,
  NUMBERED_NAME_LABEL,
  STOP_LABELS,
  PRINTED_FILLERS,
  RIGHT_COLUMN_MARKERS,
  DATE_AGE_WORDS,
  MULTILINE_FIELDS,
} from './phrases';

export { normalizeLabelToken } from './tokens';
export { polyToBox, orderLines, boxFromDrag, cropRect } from './geometry';
export { locateFields } from './locate';
export { applyBoxReading, applyTypedText } from './edit';
export { parseCertificateDate, parseAge } from './parse';

// Kept from the Step 01 scaffold; src/core/sanity.test.ts imports it.
export const MODULE_NAME = 'core/certificate';
