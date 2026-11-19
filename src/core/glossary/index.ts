// Archaic-terms glossary: old cause-of-death words → plain modern meaning, condition category, heritability, source.
// Pure TypeScript over src/data/archaic-terms.json: no React or browser APIs, no AI, never guesses.
// Spec: .kiro/specs/archaic-glossary/

export type { GlossarySource, GlossaryEntry, LookupStatus, LookupResult } from './types';

export { ALLOWED_SOURCE_URLS } from './sources';
export { getGlossary } from './data';
export { normalizeTerm } from './normalize';
export { lookupTerm, findTermsInText } from './lookup';
export { validateGlossary } from './validate';

// Kept from the Step 01 scaffold; src/core/sanity.test.ts imports it.
export const MODULE_NAME = 'core/glossary';
