// Step 12b R4: a filled "Add a relative" form never changes its word by itself. Pure; no React.
import type { RelationWord } from './flow';

/**
 * The word the form shows as chosen. `chosen` is the form's word (the default when it opened, or the person's pick);
 * `touched` is true once the person typed in the form or chose a word. A word that is no longer offered is replaced
 * by the default (`fallback`) only while the form is untouched, as if it had just opened; once touched, nothing is
 * chosen and the person is asked for a word.
 */
export function wordShown(
  chosen: RelationWord | null,
  choices: readonly RelationWord[],
  touched: boolean,
  fallback: () => RelationWord,
): RelationWord | null {
  if (chosen !== null && choices.includes(chosen)) return chosen;
  if (touched) return null;
  const word = fallback();
  return choices.includes(word) ? word : null;
}
