import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { GraphError } from '../core/graph';
import type { FamilyRecord } from '../core/record';
import { certificateReaderCopy as readerCopy } from '../content/certificate-reader';
import { familyRecordCopy as copy } from '../content/family-record';
import type { CertificateReaderRead as CertificateRead, ReadFlow } from './CertificateReader';
import { CertificateReview } from './CertificateReview';
import type { RecordChange } from './changes';
import { FieldError } from './FieldError';
import { hasMe } from './family-view';
import { Chevron, Disclosure } from './motion';
import { alertClass, inputClass, labelClass, noticeClass, primaryButton } from './ui-classes';
import { useSubmitOnce } from './use-submit-once';

interface AddToFamilyProps {
  read: CertificateRead;
  record: FamilyRecord;
  /** False while the stored record is loading or could not be read: nothing may be saved over it. */
  canSave: boolean;
  flow: ReadFlow;
  /** G1: run on the latest record; `done` runs inside the app's view transition. */
  onSave: (change: RecordChange, name: string, done: () => void) => GraphError | null;
  /** D4: records "me" without leaving the reader. */
  onStartMe: (name: string) => GraphError | null;
}

/**
 * U7: "Add to my family" under a finished read. The button stays and the review expands under it (Step 10, D), with
 * the details as they are when it opens; while it is open they fold away (N4), so it never saves older details than
 * those on screen. Step 12 D4: with no "me" yet, one field asks for your name, in place. Once added, the read cannot
 * be added again (G2).
 */
export function AddToFamily({ read, record, canSave, flow, onSave, onStartMe }: AddToFamilyProps) {
  const [reviewKey, setReviewKey] = useState(0);
  const [review, setReview] = useState<CertificateRead | null>(null);
  const [askName, setAskName] = useState(false);
  const [openWhenReady, setOpenWhenReady] = useState(false);
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [problem, setProblem] = useState<string | null>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const submitOnce = useSubmitOnce();
  const reviewing = flow.reviewing && review !== null;

  function openReview() {
    setReview({ fields: { ...read.fields }, fileName: read.fileName });
    setReviewKey((key) => key + 1);
    flow.setReviewing(true);
  }

  function close() {
    toggle.current?.focus({ preventScroll: true });
    setAskName(false);
    flow.setReviewing(false);
  }

  // "Back to the details" closes the review from above.
  useEffect(() => {
    if (!flow.reviewing) setReview(null);
  }, [flow.reviewing]);

  // D4: once "me" is shown, the review opens.
  useEffect(() => {
    if (!openWhenReady || !hasMe(record.family)) return;
    setOpenWhenReady(false);
    setAskName(false);
    openReview();
  }, [openWhenReady, record]);

  function submitName(event: FormEvent) {
    event.preventDefault();
    submitOnce(() => {
      const trimmed = name.trim().replace(/\s+/g, ' ');
      if (trimmed === '') {
        setNameError(copy.personFields.nameRequired);
        return false;
      }
      const error = onStartMe(trimmed);
      if (error !== null) {
        setProblem(copy.errorFor(error.code));
        return false;
      }
      setOpenWhenReady(true);
      return true;
    });
  }

  if (flow.added) {
    return (
      <div className="rounded-lg border border-rule bg-card p-4">
        <p className={`mb-3 ${noticeClass}`}>{copy.review.addedNote}</p>
        <button type="button" className={primaryButton} onClick={flow.readAnother}>
          {readerCopy.picker.chooseAnother}
        </button>
      </div>
    );
  }

  const expanded = reviewing || askName;
  return (
    <div className="rounded-lg border border-rule bg-card p-4">
      <button
        ref={toggle}
        type="button"
        className={primaryButton}
        disabled={!canSave}
        aria-expanded={expanded}
        aria-controls="add-to-family-review"
        onClick={() => {
          if (expanded) {
            close();
            return;
          }
          setProblem(null);
          if (!hasMe(record.family)) setAskName(true);
          else openReview();
        }}
      >
        {copy.review.addButton}
        <Chevron />
      </button>
      {!canSave && <p className="mt-2 text-sm text-warning">{copy.broken.heading}</p>}
      <Disclosure open={askName && !reviewing} onEscape={close}>
        <form onSubmit={submitName} noValidate className="mt-3 max-w-xl">
          <label htmlFor="review-your-name" className={labelClass}>
            {copy.review.yourName}
          </label>
          <input
            id="review-your-name"
            type="text"
            autoComplete="off"
            className={inputClass + (nameError !== undefined ? ' border-warning' : '')}
            value={name}
            aria-invalid={nameError !== undefined}
            aria-describedby={nameError !== undefined ? 'review-your-name-error' : undefined}
            onChange={(event) => {
              setName(event.target.value);
              setNameError(undefined);
            }}
          />
          <FieldError id="review-your-name-error" text={nameError} />
          <button type="submit" className={`mt-3 ${primaryButton}`}>
            {copy.review.continue}
          </button>
        </form>
      </Disclosure>
      <Disclosure open={problem !== null}>
        {problem !== null && <p role="alert" className={`mt-3 ${alertClass}`}>{problem}</p>}
      </Disclosure>
      <Disclosure open={reviewing} id="add-to-family-review" onEscape={close}>
        {reviewing && (
          <div className="mt-4">
            <CertificateReview
              key={reviewKey}
              record={record}
              fields={review.fields}
              fileName={review.fileName}
              onCancel={close}
              onSave={(change, savedName) => onSave(change, savedName, () => flow.markAdded())}
            />
          </div>
        )}
      </Disclosure>
    </div>
  );
}
