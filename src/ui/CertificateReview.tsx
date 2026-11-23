import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { FieldKey } from '../core/certificate';
import { applyCertificate, proposeFromCertificate } from '../core/record';
import type { FamilyRecord } from '../core/record';
import { familyRecordCopy as copy } from '../content/family-record';
import { CausesPart, DeceasedPart, ParentPart } from './ReviewParts';
import { initialReview, planFromReview } from './review-state';
import type { ReviewState } from './review-state';
import { alertClass, primaryButton, secondaryButton } from './ui-classes';

interface CertificateReviewProps {
  record: FamilyRecord;
  fields: Record<FieldKey, string>;
  fileName: string;
  onSaved: (record: FamilyRecord, name: string) => void;
  onCancel: () => void;
}

/** U7: who died, the father and mother, and the causes; saved all at once with applyCertificate. */
export function CertificateReview({ record, fields, fileName, onSaved, onCancel }: CertificateReviewProps) {
  const family = record.family;
  const proposal = useMemo(() => proposeFromCertificate(family, fields), [family, fields]);
  const [state, setState] = useState<ReviewState>(() => initialReview(family, proposal));
  const [problem, setProblem] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
    headingRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, []);

  function submit(event: FormEvent) {
    event.preventDefault();
    const built = planFromReview(family, state, fields, fileName, () => crypto.randomUUID());
    if (!built.ok) {
      setState(built.state);
      setProblem(null);
      return;
    }
    setState((current) => ({
      ...current,
      deceased: { ...current.deceased, errors: {} },
      father: { ...current.father, errors: {} },
      mother: { ...current.mother, errors: {} },
    }));
    const result = applyCertificate(record, built.plan);
    if (!result.ok) {
      setProblem(copy.errorFor(result.error.code));
      return;
    }
    setProblem(null);
    onSaved(result.value, built.name);
  }

  return (
    <section aria-labelledby="review-heading" className="rounded-lg border-2 border-ghost bg-card p-4">
      <h3 id="review-heading" ref={headingRef} tabIndex={-1} className="font-display text-2xl focus:outline-none">
        {copy.review.heading}
      </h3>
      <p className="mt-1 text-ink-soft">{copy.review.intro}</p>
      <form onSubmit={submit} noValidate className="mt-4 space-y-5">
        <DeceasedPart family={family} proposal={proposal} state={state.deceased} onChange={(deceased) => setState({ ...state, deceased })} />
        <div className="space-y-4">
          <h4 className="font-display text-xl">{copy.review.parentsHeading}</h4>
          <ParentPart
            role="father"
            family={family}
            matches={proposal.matches.father}
            proposed={proposal.father !== null}
            state={state.father}
            onChange={(father) => setState({ ...state, father })}
          />
          <ParentPart
            role="mother"
            family={family}
            matches={proposal.matches.mother}
            proposed={proposal.mother !== null}
            state={state.mother}
            onChange={(mother) => setState({ ...state, mother })}
          />
        </div>
        <CausesPart proposal={proposal} rows={state.causes} onChange={(causes) => setState({ ...state, causes })} />
        {problem !== null && (
          <p role="alert" className={alertClass}>
            {problem}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <button type="submit" className={primaryButton}>
            {copy.review.save}
          </button>
          <button type="button" className={secondaryButton} onClick={onCancel}>
            {copy.review.cancel}
          </button>
        </div>
      </form>
    </section>
  );
}
