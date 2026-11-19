// Phrases that must never appear in generated text (medical-safety.md). Checked case-insensitively as substrings.
export const BANNED_PHRASES: readonly string[] = Object.freeze([
  'you have',
  'you will get',
  'you are at high risk',
  'diagnosis',
  '% chance',
  'guaranteed',
  'safe',
]);

/** The banned phrases contained in `text` (case-insensitive substring match). */
export function findBannedPhrases(text: string): string[] {
  const lower = text.toLowerCase();
  return BANNED_PHRASES.filter((phrase) => lower.includes(phrase));
}
