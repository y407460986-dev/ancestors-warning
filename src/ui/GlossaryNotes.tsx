import { findTermsInText } from '../core/glossary';
import type { GlossaryEntry } from '../core/glossary';
import { certificateReaderCopy as copy } from '../content/certificate-reader';

/** Old disease names found in a cause field, explained from the glossary (exact matches only; never a guess). */
export function GlossaryNotes({ text }: { text: string }) {
  if (text.trim() === '') return null;

  const entries: GlossaryEntry[] = [];
  for (const result of findTermsInText(text)) {
    if (result.entry !== undefined && !entries.includes(result.entry)) entries.push(result.entry);
  }

  return (
    <div className="mt-3 rounded-md border border-rule bg-page p-3 text-sm">
      <p className="font-display text-base">{copy.glossary.heading}</p>
      {entries.length === 0 ? (
        <p className="mt-1 text-warning">{copy.glossary.unknown}</p>
      ) : (
        <ul className="mt-1 space-y-2">
          {entries.map((entry) => (
            <li key={entry.term}>
              <span className="sr-only">{copy.glossary.oldTerm}: </span>
              <span className="font-semibold">{entry.term}</span>
              {' — '}
              <span className="sr-only">{copy.glossary.meaning}: </span>
              {entry.modernMeaning[0]}
              <span className="block text-ink-soft">{copy.glossary.source(entry.source.title, entry.source.year)}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-ink-soft">{copy.glossary.notAdvice}</p>
    </div>
  );
}
