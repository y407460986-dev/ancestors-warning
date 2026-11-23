import { useEffect, useMemo, useRef } from 'react';
import type { Condition, Family, Person } from '../core/graph';
import type { FamilyRecord } from '../core/record';
import { evaluateRules } from '../core/rules';
import type { Finding } from '../core/rules';
import { layoutTree, registerGenerations } from '../core/tree';
import { familyRecordCopy as copy } from '../content/family-record';
import { familyTreeCopy as treeCopy } from '../content/family-tree';
import { isFictionalFamily } from '../demo/fictional-family';
import { hasMe, kinshipLabelFor, yearsText } from './family-view';
import { primaryButton, secondaryButton } from './ui-classes';

interface FamilyRecordPageProps {
  record: FamilyRecord;
  onBack: () => void;
}

function conditionLine(condition: Condition): string {
  const parts = [condition.originalText];
  if (condition.modernTerm !== undefined) parts.push(copy.conditions.modern(condition.modernTerm));
  if (condition.ageAtDiagnosis !== undefined) parts.push(treeCopy.details.ageStarted(condition.ageAtDiagnosis));
  if (condition.ageAtDeath !== undefined) parts.push(treeCopy.details.ageAtDeath(condition.ageAtDeath));
  return parts.join(' · ');
}

function RegisterEntry({ family, person }: { family: Family; person: Person }) {
  return (
    <li className="register-entry">
      <p className="register-line font-display text-xl">{person.name}</p>
      <p className="register-line italic">{kinshipLabelFor(family, family.meId, person.id)}</p>
      <p className="register-line">{yearsText(person)}</p>
      {person.birthplace !== undefined && <p className="register-line">{treeCopy.details.birthplace(person.birthplace)}</p>}
      {person.conditions.map((condition) => (
        <p key={condition.id} className="register-line">
          {conditionLine(condition)}
        </p>
      ))}
    </li>
  );
}

function RegisterQuestion({ family, finding }: { family: Family; finding: Finding }) {
  const { citation } = finding;
  return (
    <li className="register-question">
      <p className="font-display text-lg leading-snug">{finding.question}</p>
      <p className="mt-2 text-sm font-semibold">{copy.questions.becauseOf}</p>
      <ul className="list-disc pl-6 text-sm">
        {finding.relatives.map((relative) => {
          const person = family.people[relative.personId];
          const condition = person?.conditions.find((c) => c.id === relative.conditionId);
          return (
            <li key={`${relative.personId}-${relative.conditionId}`}>
              {treeCopy.record.relative(
                person?.name ?? '',
                kinshipLabelFor(family, family.meId, relative.personId),
                condition?.originalText ?? '',
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-1 text-sm">
        {copy.questions.certainty(finding.certainty)}. <span className="text-ink-soft">{finding.certaintyReason}</span>
      </p>
      <p className="mt-1 text-sm">
        <span className="italic">{citation.title}</span>. {treeCopy.record.citationLine(citation.organization, citation.year)}.
      </p>
      <p className="text-sm break-all">
        <a href={citation.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
          {citation.url}
        </a>
      </p>
    </li>
  );
}

/** U4: the printable Family Record Page, styled like a 19th-century family register. */
export function FamilyRecordPage({ record, onBack }: FamilyRecordPageProps) {
  const family = record.family;
  const title = useRef<HTMLHeadingElement>(null);
  const generations = useMemo(() => registerGenerations(family, layoutTree(family)), [family]);
  const findings = useMemo(() => (hasMe(family) ? evaluateRules(family) : []), [family]);
  const ask = findings.filter((finding) => finding.kind === 'ask-doctor');
  const notRisk = findings.filter((finding) => finding.kind === 'reassurance');
  const me = family.meId !== null && Object.hasOwn(family.people, family.meId) ? family.people[family.meId] : undefined;

  useEffect(() => {
    title.current?.focus();
  }, []);

  return (
    <article aria-labelledby="record-title" className="mx-auto mt-8 max-w-4xl text-left">
      <div className="flex flex-wrap justify-between gap-3 print:hidden">
        <button type="button" className={secondaryButton} onClick={onBack}>
          {treeCopy.record.back}
        </button>
        <button type="button" className={primaryButton} onClick={() => window.print()}>
          {treeCopy.record.print}
        </button>
      </div>

      <div className="register mt-4">
        <div className="register-inner">
          {isFictionalFamily(record) && (
            <div className="register-fictional mx-auto mb-6 max-w-xl text-center">
              <p className="font-display text-sm font-bold tracking-[0.3em]">{treeCopy.example.mark}</p>
              <p className="mt-1 text-sm">{treeCopy.fictionalBanner}</p>
            </div>
          )}
          <h2 id="record-title" ref={title} tabIndex={-1} className="register-title text-center font-display text-4xl sm:text-5xl">
            {treeCopy.recordTitle}
          </h2>
          {me !== undefined && <p className="mt-2 text-center font-display text-xl italic">{me.name}</p>}
          <div className="register-rule" aria-hidden="true" />

          {me === undefined ? (
            <p className="text-center">{treeCopy.record.noMe}</p>
          ) : (
            generations.map((generation) => (
              <section key={generation.offset} aria-labelledby={`register-generation-${generation.offset}`} className="mt-8">
                <h3 id={`register-generation-${generation.offset}`} className="register-heading text-center font-display text-2xl">
                  {treeCopy.generationHeading(generation.offset)}
                </h3>
                <ul className="mt-3 grid gap-x-10 gap-y-6 sm:grid-cols-2 print:grid-cols-2">
                  {generation.ids.map((id) => (
                    <RegisterEntry key={id} family={family} person={family.people[id] as Person} />
                  ))}
                </ul>
              </section>
            ))
          )}

          <footer className="mt-12">
            <div className="register-rule" aria-hidden="true" />
            <h3 className="register-heading text-center font-display text-2xl">{treeCopy.doctorQuestionsHeading}</h3>
            {ask.length === 0 ? (
              <p className="mt-4">{copy.questions.none}</p>
            ) : (
              <>
                <ol className="mt-4 list-decimal space-y-6 pl-6">
                  {ask.map((finding) => (
                    <RegisterQuestion key={finding.ruleId} family={family} finding={finding} />
                  ))}
                </ol>
                <p className="register-question mt-6">{copy.reassurance}</p>
              </>
            )}
            {notRisk.length > 0 && (
              <section aria-labelledby="register-not-risk" className="mt-8">
                <h4 id="register-not-risk" className="register-heading font-display text-xl">
                  {copy.questions.notRiskHeading}
                </h4>
                <ul className="mt-3 space-y-6">
                  {notRisk.map((finding) => (
                    <RegisterQuestion key={finding.ruleId} family={family} finding={finding} />
                  ))}
                </ul>
              </section>
            )}
            <p className="register-question mt-8 font-semibold">{copy.notAdvice}</p>
          </footer>
        </div>
      </div>
    </article>
  );
}
