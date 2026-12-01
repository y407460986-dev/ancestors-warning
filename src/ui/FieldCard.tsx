import { useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { FieldKey, FieldSuggestion } from '../core/certificate';
import { certificateReaderCopy as copy } from '../content/certificate-reader';
import { GlossaryNotes } from './GlossaryNotes';
import { Disclosure, Fade, flashElement } from './motion';
import { mayShowUnknown, useSettledText } from './use-typing-pause';

interface FieldCardProps {
  field: FieldSuggestion;
  /** The card's place in the field order: a new read brings the cards in one after another (Step 10, J). */
  index: number;
  selected: boolean;
  drawing: boolean;
  /** This field's box is being re-read. */
  busy: boolean;
  /** Another task is running: drawing is not possible now. */
  disabled: boolean;
  rereadFailed: boolean;
  /** Step 12 B5: this detail needs checking and was not confirmed yet. */
  toCheck: boolean;
  /** Step 13 W3: its word is still flying from the certificate; the text shows when it lands. */
  awaiting?: boolean;
  /** Step 13 W4: the glossary's modern words for this cause are written in, starting after this many ms. */
  penAt?: number | null;
  onSelect: (key: FieldKey) => void;
  onType: (key: FieldKey, text: string) => void;
  onToggleDraw: (key: FieldKey) => void;
  /** Step 12 B5: confirms the detail as it is. */
  onLooksRight: (key: FieldKey) => void;
  cardRef?: (element: HTMLLIElement | null) => void;
}

const CAUSE_FIELDS: readonly FieldKey[] = ['causeOfDeath', 'contributoryCause'];

const smallButton =
  'inline-flex min-h-11 items-center rounded-md border px-4 py-2 border-rule bg-page text-ink hover:border-ink disabled:cursor-not-allowed disabled:opacity-50';

export function FieldCard(props: FieldCardProps) {
  const { field, index, selected, drawing, busy, disabled, rereadFailed, toCheck, awaiting = false, penAt = null, onSelect, onType, onToggleDraw, onLooksRight, cardRef } = props;
  const id = useId();
  const key = field.key;
  const title = copy.fields.titles[key];
  const hint = (copy.fields.hints as Partial<Record<FieldKey, string>>)[key];
  const isCause = CAUSE_FIELDS.includes(key);
  const input = useRef<HTMLInputElement & HTMLTextAreaElement>(null);

  // The text box keeps what the user types (spaces included); the field holds the trimmed value.
  const [draft, setDraft] = useState(field.text);
  useEffect(() => {
    if (field.source !== 'typed') setDraft(field.text);
  }, [field.text, field.source]);
  // N5: "We don't know this term" waits until typing pauses or the box loses the focus.
  const { settled, settle } = useSettledText(draft);

  // H: a value the machine replaced (a box was re-read) flashes, so the eye sees what changed. G4: cancelled on unmount.
  const seen = useRef(field);
  useEffect(() => {
    if (seen.current === field) return;
    seen.current = field;
    if (field.source === 'user-box') return flashElement(input.current);
  }, [field]);

  const describedBy = [hint !== undefined ? `${id}-hint` : null, `${id}-source`].filter(Boolean).join(' ');
  const inputClass =
    'motion-flash-target word-target mt-2 block min-h-11 w-full rounded-md border bg-page px-3 py-2 text-base text-ink ' +
    (toCheck ? 'border-warning' : 'border-rule') +
    (awaiting ? ' word-awaiting' : '');
  // H4: "Draw a box" only on the selected card and on details that need checking.
  const showDraw = selected || field.needsReview || drawing;
  const change = (text: string) => {
    setDraft(text);
    onType(key, text);
  };

  return (
    <li
      ref={cardRef}
      className={'motion-stagger motion-colors scroll-mt-4 rounded-lg border bg-card p-4 ' + (selected ? 'border-ghost ring-2 ring-ghost' : 'border-rule')}
      style={{ '--motion-i': index } as CSSProperties}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <label htmlFor={`${id}-input`} className="text-lg">
          {title}
        </label>
        {/* M7: "Please check" fades out once the detail is checked. */}
        <Fade show={toCheck} className="rounded-full bg-warning-soft px-3 py-1 text-sm font-semibold text-warning">
          {copy.fields.pleaseCheck}
        </Fade>
      </div>
      {hint !== undefined && (
        <p id={`${id}-hint`} className="text-sm text-ink-soft">
          {hint}
        </p>
      )}

      {isCause ? (
        <textarea
          ref={input}
          id={`${id}-input`}
          className={inputClass}
          rows={3}
          value={draft}
          aria-describedby={describedBy}
          onFocus={() => onSelect(key)}
          onBlur={settle}
          onChange={(event) => change(event.target.value)}
        />
      ) : (
        <input
          ref={input}
          id={`${id}-input`}
          type="text"
          className={inputClass}
          value={draft}
          aria-describedby={describedBy}
          onFocus={() => onSelect(key)}
          onBlur={settle}
          onChange={(event) => change(event.target.value)}
        />
      )}

      <p id={`${id}-source`} className="mt-1 text-sm text-ink-soft">
        {field.text === '' && field.source === 'auto' ? copy.fields.notFound : copy.fields.source[field.source]}
      </p>
      <Disclosure open={rereadFailed}>
        <p className="mt-1 text-sm text-warning">{copy.fields.rereadFailed}</p>
      </Disclosure>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        {/* B5: confirms a detail that needs checking, as it is. */}
        {toCheck && field.text !== '' && (
          <button type="button" className={smallButton} aria-label={copy.fields.looksRightLabel(title)} disabled={disabled} onClick={() => onLooksRight(key)}>
            {copy.fields.looksRight}
          </button>
        )}
        {showDraw && (
          <button
            type="button"
            aria-label={drawing ? copy.fields.cancelDrawingLabel(title) : copy.fields.drawBoxLabel(title)}
            aria-pressed={drawing}
            disabled={disabled && !drawing}
            onClick={() => onToggleDraw(key)}
            className={
              'inline-flex min-h-11 items-center rounded-md border px-4 py-2 ' +
              (drawing ? 'border-ghost bg-ghost text-page' : 'border-rule bg-page text-ink hover:border-ink') +
              ' disabled:cursor-not-allowed disabled:opacity-50'
            }
          >
            {drawing ? copy.fields.cancelDrawing : copy.fields.drawBox}
          </button>
        )}
        {busy && (
          <span role="status" className="motion-appear text-sm text-ink-soft">
            {copy.progress.rereading}
          </span>
        )}
      </div>

      {/* The same wrapper with or without the pen, so the notes are not opened again when the pen is put away. */}
      {isCause && (
        <div
          className={penAt === null ? undefined : 'pen-write'}
          style={penAt === null ? undefined : ({ '--pen-at': `${Math.round(penAt)}ms` } as CSSProperties)}
        >
          <GlossaryNotes text={field.text} unknownReady={mayShowUnknown(draft, settled)} />
        </div>
      )}
    </li>
  );
}
