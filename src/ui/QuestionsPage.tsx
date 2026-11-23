import { evaluateRules } from '../core/rules';
import type { Finding } from '../core/rules';
import type { Family } from '../core/graph';
import { familyRecordCopy as copy } from '../content/family-record';
import { familyTreeCopy as treeCopy } from '../content/family-tree';
import { hasMe, kinshipLabelFor } from './family-view';
import { cardClass, noticeClass, primaryButton, secondaryButton } from './ui-classes';

interface QuestionsPageProps {
  family: Family;
  onGoToFamily: () => void;
  /** Step 07 U3: opens the family tree with this finding's relatives highlighted. */
  onShowInTree: (finding: Finding) => void;
  /** Step 07 U4: opens the Family Record Page. */
  onOpenRecord: () => void;
}

function FindingCard({ family, finding, onShowInTree }: { family: Family; finding: Finding; onShowInTree?: (finding: Finding) => void }) {
  const { citation } = finding;
  const headingId = `finding-${finding.ruleId}`;
  return (
    <li className={cardClass}>
      <h3 id={headingId} className="font-display text-xl">
        {finding.question}
      </h3>
      <p className="mt-2">{finding.explanation}</p>

      <h4 className="mt-4 font-display text-base">{copy.questions.becauseOf}</h4>
      <ul className="mt-1 list-disc space-y-1 pl-6">
        {finding.relatives.map((relative) => {
          const person = family.people[relative.personId];
          const condition = person?.conditions.find((c) => c.id === relative.conditionId);
          return (
            <li key={`${relative.personId}-${relative.conditionId}`}>
              <span className="font-semibold">
                {copy.questions.relative(person?.name ?? '', kinshipLabelFor(family, family.meId, relative.personId))}
              </span>
              {condition !== undefined && (
                <>
                  {': '}
                  {condition.originalText}
                  {condition.modernTerm !== undefined && <span className="text-ink-soft"> ({condition.modernTerm})</span>}
                </>
              )}
            </li>
          );
        })}
      </ul>
      {onShowInTree !== undefined && (
        <button type="button" className={`mt-3 ${secondaryButton}`} aria-describedby={headingId} onClick={() => onShowInTree(finding)}>
          {treeCopy.questions.showInTree}
        </button>
      )}

      <p className="mt-4 font-semibold">{copy.questions.certainty(finding.certainty)}</p>
      <p className="text-sm text-ink-soft">{finding.certaintyReason}</p>

      <div className="mt-4 border-t border-rule pt-3 text-sm">
        <p className="font-display text-base">{copy.questions.citation}</p>
        <p className="mt-1 italic">{citation.title}</p>
        <p>{copy.questions.citationLine(citation.organization, citation.year)}</p>
        <p>{copy.questions.section(citation.section)}</p>
        <a
          href={citation.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={copy.questions.openGuidelineLabel(citation.title)}
          className="inline-flex min-h-11 items-center underline underline-offset-2"
        >
          {copy.questions.openGuideline}
        </a>
      </div>
    </li>
  );
}

/** U8: the not-advice line, the ask-doctor findings in rule order, the reassurance, then "Not a family risk". */
export function QuestionsPage({ family, onGoToFamily, onShowInTree, onOpenRecord }: QuestionsPageProps) {
  const findings = hasMe(family) ? evaluateRules(family) : [];
  const ask = findings.filter((finding) => finding.kind === 'ask-doctor');
  const notRisk = findings.filter((finding) => finding.kind === 'reassurance');

  return (
    <section aria-labelledby="questions-heading" className="mx-auto mt-8 max-w-4xl text-left">
      <p className={`font-semibold ${noticeClass}`}>{copy.notAdvice}</p>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-3">
        <h2 id="questions-heading" className="font-display text-2xl sm:text-3xl">
          {copy.questions.heading}
        </h2>
        {hasMe(family) && (
          <button type="button" className={secondaryButton} onClick={onOpenRecord}>
            {treeCopy.tree.openRecord}
          </button>
        )}
      </div>

      {!hasMe(family) ? (
        <div className="mt-4">
          <p>{copy.questions.noMe}</p>
          <button type="button" className={`mt-3 ${primaryButton}`} onClick={onGoToFamily}>
            {copy.questions.goToFamily}
          </button>
        </div>
      ) : findings.length === 0 ? (
        <p className="mt-4">{copy.questions.none}</p>
      ) : (
        <>
          <p className="mt-2 max-w-3xl text-ink-soft">{copy.questions.intro}</p>
          {ask.length > 0 && (
            <section aria-labelledby="ask-heading" className="mt-6">
              <h2 id="ask-heading" className="sr-only">
                {copy.questions.askHeading}
              </h2>
              <ul className="space-y-4">
                {ask.map((finding) => (
                  <FindingCard key={finding.ruleId} family={family} finding={finding} onShowInTree={onShowInTree} />
                ))}
              </ul>
              <p className={`mt-4 ${noticeClass}`}>{copy.reassurance}</p>
            </section>
          )}
          {notRisk.length > 0 && (
            <section aria-labelledby="not-risk-heading" className="mt-8">
              <h2 id="not-risk-heading" className="font-display text-2xl">
                {copy.questions.notRiskHeading}
              </h2>
              <ul className="mt-3 space-y-4">
                {notRisk.map((finding) => (
                  <FindingCard key={finding.ruleId} family={family} finding={finding} />
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </section>
  );
}
