import { useEffect, useId, useState } from 'react';
import type { FieldKey, FieldSuggestion } from '../core/certificate';
import { certificateReaderCopy as copy } from '../content/certificate-reader';
import { GlossaryNotes } from './GlossaryNotes';

interface FieldCardProps {
  field: FieldSuggestion;
  selected: boolean;
  drawing: boolean;
  /** This field's box is being re-read. */
  busy: boolean;
  /** Another task is running: drawing is not possible now. */
  disabled: boolean;
  rereadFailed: boolean;
  onSelect: (key: FieldKey) => void;
  onType: (key: FieldKey, text: string) => void;
  onToggleDraw: (key: FieldKey) => void;
}

const CAUSE_FIELDS: readonly FieldKey[] = ['causeOfDeath', 'contributoryCause'];

export function FieldCard({ field, selected, drawing, busy, disabled, rereadFailed, onSelect, onType, onToggleDraw }: FieldCardProps) {
  const id = useId();
  const key = field.key;
  const title = copy.fields.titles[key];
  const hint = (copy.fields.hints as Partial<Record<FieldKey, string>>)[key];
  const isCause = CAUSE_FIELDS.includes(key);

  // The text box keeps what the user types (spaces included); the field holds the trimmed value.
  const [draft, setDraft] = useState(field.text);
  useEffect(() => {
    if (field.source !== 'typed') setDraft(field.text);
  }, [field.text, field.source]);

  const describedBy = [hint !== undefined ? `${id}-hint` : null, `${id}-source`].filter(Boolean).join(' ');
  const inputClass =
    'mt-2 block min-h-11 w-full rounded-md border bg-page px-3 py-2 text-base text-ink ' +
    (field.needsReview ? 'border-warning' : 'border-rule');

  return (
    <li
      className={
        'rounded-lg border bg-card p-4 ' + (selected ? 'border-ghost ring-2 ring-ghost' : 'border-rule')
      }
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <label htmlFor={`${id}-input`} className="font-display text-lg">
          {title}
        </label>
        {field.needsReview && (
          <span className="rounded-full bg-warning-soft px-3 py-1 text-sm font-semibold text-warning">
            {copy.fields.pleaseCheck}
          </span>
        )}
      </div>
      {hint !== undefined && (
        <p id={`${id}-hint`} className="text-sm text-ink-soft">
          {hint}
        </p>
      )}

      {isCause ? (
        <textarea
          id={`${id}-input`}
          className={inputClass}
          rows={3}
          value={draft}
          aria-describedby={describedBy}
          onFocus={() => onSelect(key)}
          onChange={(event) => {
            setDraft(event.target.value);
            onType(key, event.target.value);
          }}
        />
      ) : (
        <input
          id={`${id}-input`}
          type="text"
          className={inputClass}
          value={draft}
          aria-describedby={describedBy}
          onFocus={() => onSelect(key)}
          onChange={(event) => {
            setDraft(event.target.value);
            onType(key, event.target.value);
          }}
        />
      )}

      <p id={`${id}-source`} className="mt-1 text-sm text-ink-soft">
        {field.text === '' && field.source === 'auto' ? copy.fields.notFound : copy.fields.source[field.source]}
      </p>
      {rereadFailed && <p className="mt-1 text-sm text-warning">{copy.fields.rereadFailed}</p>}

      <div className="mt-3 flex flex-wrap items-center gap-3">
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
        {busy && (
          <span role="status" className="text-sm text-ink-soft">
            {copy.progress.rereading}
          </span>
        )}
      </div>

      {isCause && <GlossaryNotes text={field.text} />}
    </li>
  );
}
