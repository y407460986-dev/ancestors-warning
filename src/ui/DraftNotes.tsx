import type { GlossaryEntry } from '../core/glossary';
import type { ConditionDraft } from '../core/record';
import { familyRecordCopy as copy } from '../content/family-record';
import { entryFor } from './condition-form';
import { Disclosure } from './motion';

interface DraftNotesProps {
  drafts: readonly ConditionDraft[];
  /** The exact term the user chose, or the fuzzy term they accepted. */
  chosenTerm: string | null;
  onChoose: (entry: GlossaryEntry) => void;
  /** Read by screen readers as the notes change. */
  live?: boolean;
  /** Step 12 N5: false while the person is still typing, so "Unknown term" waits; matches show at once. */
  unknownReady?: boolean;
}

function EntryNote({ entry }: { entry: GlossaryEntry }) {
  return (
    <>
      <span className="font-semibold">{copy.glossary.meaning(entry.term, entry.modernMeaning[0] ?? '')}</span>
      <span className="block">{copy.glossary.heritability[entry.heritability]}</span>
      <span className="block text-ink-soft">{copy.glossary.source(entry.source.title, entry.source.year)}</span>
    </>
  );
}

/** What the glossary says about the text: exact matches, a fuzzy "Did you mean …?", or "Unknown term — please check". */
export function DraftNotes({ drafts, chosenTerm, onChoose, live = false, unknownReady = true }: DraftNotesProps) {
  const shown = unknownReady ? drafts : drafts.filter((draft) => draft.status !== 'unknown' && draft.entry !== undefined);
  return <Disclosure open={shown.length > 0}>{shown.length > 0 && <Notes drafts={shown} chosenTerm={chosenTerm} onChoose={onChoose} live={live} />}</Disclosure>;
}

/** The notes themselves; they expand in under the text as you type (Step 10, C). */
function Notes({ drafts, chosenTerm, onChoose, live = false }: DraftNotesProps) {
  const used = entryFor(drafts, chosenTerm);
  const exact = drafts.filter((draft) => draft.status === 'exact');

  return (
    <div className="mt-3 rounded-md border border-rule bg-page p-3 text-sm" aria-live={live ? 'polite' : undefined}>
      <p className="text-base font-semibold">{copy.glossary.heading}</p>
      <ul className="mt-1 space-y-3">
        {drafts.map((draft, index) => {
          const entry = draft.entry;
          if (draft.status === 'unknown' || entry === undefined) {
            return (
              <li key={`unknown-${index}`} className="font-semibold text-warning">
                {copy.glossary.unknown}
              </li>
            );
          }
          if (draft.status === 'fuzzy' && used !== entry) {
            return (
              <li key={`fuzzy-${entry.term}`}>
                <span className="block font-semibold text-warning">{copy.glossary.didYouMean(entry.term)}</span>
                <button
                  type="button"
                  aria-label={copy.glossary.useThisLabel(entry.term)}
                  className="mt-2 inline-flex min-h-11 items-center rounded-md border border-ghost bg-ghost-soft px-4 py-2 text-ink hover:border-ink"
                  onClick={() => onChoose(entry)}
                >
                  {copy.glossary.useThis}
                </button>
              </li>
            );
          }
          return (
            <li key={`entry-${entry.term}`}>
              <EntryNote entry={entry} />
              {used === entry && (exact.length > 1 || draft.status === 'fuzzy') && (
                <span className="mt-1 block font-semibold">{copy.glossary.using(entry.term)}</span>
              )}
              {used !== entry && (
                <button
                  type="button"
                  aria-label={copy.glossary.chooseThisLabel(entry.term)}
                  className="mt-2 inline-flex min-h-11 items-center rounded-md border border-rule bg-card px-4 py-2 text-ink hover:border-ink"
                  onClick={() => onChoose(entry)}
                >
                  {copy.glossary.chooseThis}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
