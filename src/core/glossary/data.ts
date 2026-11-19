// The glossary data (src/data/archaic-terms.json), deeply frozen so no caller can change an entry by accident.
// `npm run validate:glossary` and data.test.ts keep the file valid; this module trusts it.
import data from '../../data/archaic-terms.json';
import type { GlossaryEntry } from './types';

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

const GLOSSARY: readonly GlossaryEntry[] = deepFreeze(data as GlossaryEntry[]);

/** All glossary entries, in file order. */
export function getGlossary(): readonly GlossaryEntry[] {
  return GLOSSARY;
}
