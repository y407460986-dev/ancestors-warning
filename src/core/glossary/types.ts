// Public types of the archaic-terms glossary, exactly as fixed by the Step 04 contract.
import type { Heritability } from '../graph';
import type { ConditionCategory } from '../rules';

export interface GlossarySource {
  title: string;
  author: string;
  year: number;
  url: string;
}

export interface GlossaryEntry {
  term: string;
  variants: string[];
  modernMeaning: string[]; // plain words, at least one
  category: ConditionCategory;
  heritability: Heritability;
  source: GlossarySource;
  notes?: string;
}

export type LookupStatus = 'exact' | 'fuzzy' | 'unknown';

export interface LookupResult {
  status: LookupStatus;
  entry?: GlossaryEntry;
  matchedText?: string;
}
