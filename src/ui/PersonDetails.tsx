import type { Ref } from 'react';
import type { Person } from '../core/graph';
import type { Finding } from '../core/rules';
import { familyInsightsCopy as insightsCopy } from '../content/family-insights';
import { familyRecordCopy as copy } from '../content/family-record';
import { familyTreeCopy as treeCopy } from '../content/family-tree';
import { hauntingCopy } from '../content/haunting';
import { IllnessSummary } from './IllnessSummary';
import { yearsText } from './family-view';
import { cardClass, primaryButton, secondaryButton } from './ui-classes';

interface PersonDetailsProps {
  person: Person;
  label: string;
  /** Step 11: the findings this person is behind; each opens Questions for your doctor at that finding. */
  findings?: readonly Finding[];
  onOpenFinding?: (ruleId: string) => void;
  /** Step 12 S3: opens My family with this person's edit form. */
  onEdit: () => void;
  headingRef: Ref<HTMLHeadingElement>;
  onClose: () => void;
}

/** U2: the details panel under the tree for the person the user chose; another choice fades its content in (D). */
export function PersonDetails({ person, label, findings = [], onOpenFinding, onEdit, headingRef, onClose }: PersonDetailsProps) {
  const placeholder = person.placeholder === true;
  const editButton = (
    <button type="button" className={`mt-4 ${placeholder ? primaryButton : secondaryButton}`} onClick={onEdit}>
      {treeCopy.tree.editHere(person.name)}
    </button>
  );
  return (
    <section aria-labelledby="tree-details-heading" className={`motion-swap mt-6 ${cardClass}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 id="tree-details-heading" ref={headingRef} tabIndex={-1} className="font-display text-2xl">
          {treeCopy.details.heading(person.name)}
        </h3>
        <p className="text-ink-soft">{label}</p>
      </div>
      <p className="mt-1 text-ink-soft">{yearsText(person)}</p>
      <p className="text-ink-soft">{treeCopy.details.birthplace(person.birthplace ?? '')}</p>
      {placeholder && (
        <>
          <p className="mt-2 text-sm italic text-ink-soft">{copy.people.placeholderNote}</p>
          {/* S3: for someone not recorded yet, writing them down is the main thing to do here. */}
          {editButton}
        </>
      )}

      <h4 className="mt-4 text-lg font-semibold">{copy.conditions.heading}</h4>
      {person.conditions.length === 0 ? (
        <p className="mt-1 text-ink-soft">{copy.conditions.none}</p>
      ) : (
        <ul className="mt-2 space-y-3">
          {person.conditions.map((condition) => (
            <li key={condition.id} className="border-l-4 border-rule pl-3">
              <IllnessSummary condition={condition} />
            </li>
          ))}
        </ul>
      )}

      {/* Step 11: why this face watches the candle, in words, and the way to the questions themselves. */}
      {findings.length > 0 && onOpenFinding !== undefined && (
        <section aria-labelledby="tree-details-findings" className="mt-4">
          <h4 id="tree-details-findings" className="text-lg font-semibold">
            {hauntingCopy.details.heading}
          </h4>
          <ul className="mt-2 space-y-3">
            {findings.map((finding) => {
              const titleId = `tree-details-finding-${finding.ruleId}`;
              const title = insightsCopy.timeline.title(finding.ruleId);
              return (
                <li key={finding.ruleId} className="border-l-4 border-ghost pl-3">
                  <p id={titleId}>{title === '' ? finding.question : title}</p>
                  <button type="button" className={`mt-2 ${secondaryButton}`} aria-describedby={titleId} onClick={() => onOpenFinding(finding.ruleId)}>
                    {hauntingCopy.details.open}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="flex flex-wrap gap-3">
        {!placeholder && editButton}
        <button type="button" className={`mt-4 ${secondaryButton}`} onClick={onClose}>
          {treeCopy.details.close}
        </button>
      </div>
    </section>
  );
}
