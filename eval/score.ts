// How a read detail is scored against what a person reads on the page (eval/truth.json). Pure.
//
// - An answer is a truth value that is not blank ('') and not a ditto mark ('"'): 225 on the 20 certificates.
// - found: the reader's text is at least half the same as the answer (similarity ≥ 0.5, as in Step 05b's contract);
//   close: at least 0.9 the same.
// - wrong: the reader put text there that is less than half the same.
// - missed: the reader left it empty.
// - filled a blank: the form is blank there, but the reader put text in it.
// Similarity is 1 − edit distance ÷ the longer length, after lower-casing and keeping only letters and digits
// (single spaces between words).

export type Outcome = 'found' | 'wrong' | 'missed';

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min((previous[j] as number) + 1, (current[j - 1] as number) + 1, (previous[j - 1] as number) + cost);
    }
    previous = current;
  }
  return previous[b.length] as number;
}

/** 1 for the same text, 0 for nothing in common (after `normalize`). */
export function similarity(read: string, truth: string): number {
  const a = normalize(read);
  const b = normalize(truth);
  if (a === '' && b === '') return 1;
  const longer = Math.max(a.length, b.length);
  return 1 - editDistance(a, b) / longer;
}

export const isAnswer = (truth: string): boolean => truth.trim() !== '' && truth.trim() !== '"';

/** The outcome for one answer (`isAnswer(truth)`). */
export function outcome(read: string, truth: string): Outcome {
  if (normalize(read) === '') return 'missed';
  return similarity(read, truth) >= 0.5 ? 'found' : 'wrong';
}
