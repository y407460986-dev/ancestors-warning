import { findTermsInText } from '../core/glossary';
import type { GlossaryEntry } from '../core/glossary';
import { certificateReaderCopy as copy } from '../content/certificate-reader';
import { Disclosure } from './motion';

/** The glossary entries found in a cause field (exact matches only; never a guess). */
function entriesIn(text: string): GlossaryEntry[] {
  const entries: GlossaryEntry[] = [];
  for (const result of findTermsInText(text)) {
    if (result.entry !== undefined && !entries.includes(result.entry)) entries.push(result.entry);
  }
  return entries;
}

/**
 * Old disease names found in a cause field, explained from the glossary (exact matches only; never a guess).
 * Step 12 N5: while the person is still typing (`unknownReady` false), "We don't know this term" waits; a match shows
 * at once.
 */
export function GlossaryNotes({ text, unknownReady = true }: { text: string; unknownReady?: boolean }) {
  const entries = text.trim() === '' ? [] : entriesIn(text);
  const shown = entries.length > 0 || (text.trim() !== '' && unknownReady);
  return <Disclosure open={shown}>{shown && <Notes entries={entries} />}</Disclosure>;
}

/** The notes for a non-empty cause; they expand in when the field gets text (Step 10, C). */
function Notes({ entries }: { entries: readonly GlossaryEntry[] }) {
  return (
    <div className="mt-3 rounded-md border border-rule bg-page p-3 text-sm">
      <p className="text-base font-semibold">{copy.glossary.heading}</p>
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
