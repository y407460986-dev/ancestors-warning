import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { FieldKey } from '../core/certificate';
import type { GraphError } from '../core/graph';
import { applyCertificate, proposeFromCertificate } from '../core/record';
import type { FamilyRecord } from '../core/record';
import { familyRecordCopy as copy } from '../content/family-record';
import type { RecordChange } from './changes';
import { focusFirstInvalid } from './focus-invalid';
import { CausesPart, DeceasedPart, ParentPart } from './ReviewParts';
import { Disclosure, scrollBehavior } from './motion';
import { initialReview, parentLife, planFromReview } from './review-state';
import type { ReviewState } from './review-state';
import { alertClass, primaryButton, secondaryButton } from './ui-classes';
import { thisYear, useSubmitOnce } from './use-submit-once';

interface CertificateReviewProps {
  record: FamilyRecord;
  fields: Record<FieldKey, string>;
  fileName: string;
  /** G1: the certificate is applied to the latest record; the error, if any, is shown here. */
  onSave: (change: RecordChange, name: string) => GraphError | null;
  onCancel: () => void;
}

/** U7: who died, the father and mother, and the causes; saved all at once with applyCertificate. */
export function CertificateReview({ record, fields, fileName, onSave, onCancel }: CertificateReviewProps) {
  const family = record.family;
  const [nowYear] = useState(thisYear);
  const proposal = useMemo(() => proposeFromCertificate(family, fields), [family, fields]);
  const [state, setState] = useState<ReviewState>(() => initialReview(family, proposal));
  const [problem, setProblem] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const submitOnce = useSubmitOnce();

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
    headingRef.current?.scrollIntoView({ block: 'start', behavior: scrollBehavior() }); // M
  }, []);

  function submit(event: FormEvent) {
    event.preventDefault();
    submitOnce(() => {
      const built = planFromReview(family, state, fields, fileName, () => crypto.randomUUID(), nowYear);
      if (!built.ok) {
        setState(built.state);
        setProblem(null);
        requestAnimationFrame(() => focusFirstInvalid(formRef.current));
        return false;
      }
      const { plan, name } = built;
      const error = onSave((latest) => applyCertificate(latest, plan), name);
      if (error !== null) {
        setProblem(copy.errorFor(error.code));
        return false;
      }
      setProblem(null);
      return true;
    });
  }

  const parentRule = { nowYear, fallback: parentLife(state.deceased.form, nowYear) };

  return (
    <section aria-labelledby="review-heading" className="rounded-lg border-2 border-ghost bg-card p-4">
      <h3 id="review-heading" ref={headingRef} tabIndex={-1} className="font-display text-2xl focus:outline-none">
        {copy.review.heading}
      </h3>
      <p className="mt-1 text-ink-soft">{copy.review.intro}</p>
      <form ref={formRef} onSubmit={submit} noValidate className="mt-4 space-y-5">
        <DeceasedPart family={family} proposal={proposal} state={state.deceased} nowYear={nowYear} onChange={(deceased) => setState((s) => ({ ...s, deceased }))} />
        <div className="space-y-4">
          <h4 className="text-xl font-semibold">{copy.review.parentsHeading}</h4>
          <ParentPart
            role="father"
            family={family}
            matches={proposal.matches.father}
            proposed={proposal.father !== null}
            state={state.father}
            life={parentRule}
            onChange={(father) => setState((s) => ({ ...s, father }))}
          />
          <ParentPart
            role="mother"
            family={family}
            matches={proposal.matches.mother}
            proposed={proposal.mother !== null}
            state={state.mother}
            life={parentRule}
            onChange={(mother) => setState((s) => ({ ...s, mother }))}
          />
        </div>
        <CausesPart proposal={proposal} rows={state.causes} onChange={(causes) => setState((s) => ({ ...s, causes }))} />
        <Disclosure open={problem !== null}>
          {problem !== null && (
            <p role="alert" className={alertClass}>
              {problem}
            </p>
          )}
        </Disclosure>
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
