import { useState } from 'react';
import type { FamilyRecord } from '../core/record';
import { familyRecordCopy as copy } from '../content/family-record';
import type { CertificateReaderRead as CertificateRead } from './CertificateReader';
import { CertificateReview } from './CertificateReview';
import { hasMe } from './family-view';
import { noticeClass, primaryButton, secondaryButton } from './ui-classes';

interface AddToFamilyProps {
  read: CertificateRead;
  record: FamilyRecord;
  onSaved: (record: FamilyRecord, name: string) => void;
  onGoToFamily: () => void;
}

/** U7: "Add to my family" under a finished read; opens the review with the field texts as they are now. */
export function AddToFamily({ read, record, onSaved, onGoToFamily }: AddToFamilyProps) {
  const [review, setReview] = useState<CertificateRead | null>(null);
  const [asked, setAsked] = useState(false);
  const [added, setAdded] = useState(false);

  if (review !== null) {
    return (
      <CertificateReview
        record={record}
        fields={review.fields}
        fileName={review.fileName}
        onCancel={() => setReview(null)}
        onSaved={(next, name) => {
          setReview(null);
          setAdded(true);
          onSaved(next, name);
        }}
      />
    );
  }

  return (
    <div className="rounded-lg border border-rule bg-card p-4">
      {added && <p className={`mb-3 ${noticeClass}`}>{copy.review.addedNote}</p>}
      <button
        type="button"
        className={primaryButton}
        onClick={() => {
          if (!hasMe(record.family)) {
            setAsked(true);
            return;
          }
          setReview({ fields: { ...read.fields }, fileName: read.fileName });
        }}
      >
        {copy.review.addButton}
      </button>
      {asked && !hasMe(record.family) && (
        <div className="mt-3">
          <p>{copy.review.noMe}</p>
          <button type="button" className={`mt-2 ${secondaryButton}`} onClick={onGoToFamily}>
            {copy.questions.goToFamily}
          </button>
        </div>
      )}
    </div>
  );
}
