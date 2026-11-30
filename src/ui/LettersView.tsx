import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { PersonId } from '../core/graph';
import { familyLetters } from '../core/insights';
import type { FamilyRecord } from '../core/record';
import { familyInsightsCopy as copy } from '../content/family-insights';
import { familyRecordCopy as recordCopy } from '../content/family-record';
import { isFictionalFamily } from '../demo/fictional-family';
import { letterParts, letterPlainText } from './letter-text';
import { AnswerButton } from './AnswerButton';
import { Disclosure } from './motion';
import type { LetterFinding, LetterParts } from './letter-text';
import { alertClass, noticeClass, primaryButton, secondaryButton } from './ui-classes';

interface LettersViewProps {
  record: FamilyRecord;
  onBack: () => void;
}

/** What the next print shows: one letter, every letter (one a page), or – with no button pressed – every letter. */
type PrintTarget = PersonId | 'all' | null;

interface CopyResult {
  id: PersonId;
  ok: boolean;
  /** Counts the copies, so a second copy fades its confirmation in again. */
  count: number;
}

function FindingInLetter({ finding }: { finding: LetterFinding }) {
  return (
    <>
      <p className="text-lg leading-snug font-semibold">{finding.question}</p>
      <p className="mt-2 text-sm font-semibold">{recordCopy.questions.becauseOf}</p>
      <ul className="list-disc pl-6 text-sm">
        {finding.relatives.map((relative) => (
          <li key={relative.key}>{relative.text}</li>
        ))}
      </ul>
      <p className="mt-2 text-sm">
        <span className="italic">{finding.citationTitle}</span>. {finding.citationLine}.
      </p>
      <p className="text-sm">
        <a
          href={finding.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center break-all underline underline-offset-2 print:min-h-0"
        >
          {finding.url}
        </a>
      </p>
    </>
  );
}

function Letter({
  parts,
  className,
  copyResult,
  onPrint,
  onCopy,
}: {
  parts: LetterParts;
  className: string;
  copyResult: CopyResult | null;
  onPrint: () => void;
  onCopy: () => Promise<boolean>;
}) {
  const name = parts.recipientName;
  return (
    <article aria-label={copy.letters.letterLabel(name)} className={`letter-paper ${className}`}>
      {parts.fictional !== null && (
        <div className="register-fictional mx-auto mb-6 max-w-xl text-center">
          <p className="text-sm font-bold tracking-[0.3em]">{parts.fictional.mark}</p>
          <p className="mt-1 text-sm">{parts.fictional.sentence}</p>
        </div>
      )}
      <p className="text-xl">{parts.salutation}</p>
      <p className="mt-4">{parts.opening}</p>

      <ol aria-label={copy.letters.questionsLabel} className="mt-6 list-decimal space-y-5 pl-6">
        {parts.questions.map((finding) => (
          <li key={finding.ruleId} className="letter-item">
            <FindingInLetter finding={finding} />
          </li>
        ))}
      </ol>
      <p className="letter-item mt-6">{parts.reassurance}</p>

      {parts.notRisk.length > 0 && (
        <section aria-label={parts.notRiskHeading} className="mt-6">
          <h3 className="font-display text-lg">{parts.notRiskHeading}</h3>
          <ul className="mt-2 space-y-4">
            {parts.notRisk.map((finding) => (
              <li key={finding.ruleId} className="letter-item">
                <FindingInLetter finding={finding} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="letter-item mt-6 font-semibold">{parts.notAdvice}</p>
      <div className="letter-item mt-8">
        <p>{parts.closing}</p>
        <p className="font-display text-xl italic">{parts.signature}</p>
      </div>

      <div className="mt-6 flex flex-wrap gap-3 border-t border-rule pt-4 print:hidden">
        <button type="button" className={secondaryButton} aria-label={copy.letters.printLabel(name)} onClick={onPrint}>
          {copy.letters.print}
        </button>
        {/* Step 12 B6: the button itself says "Copied" for two seconds; a failure expands in below (K). */}
        <AnswerButton className={secondaryButton} ariaLabel={copy.letters.copyLabel(name)} label={copy.letters.copy} done={copy.letters.copied} onPress={onCopy} />
      </div>
      <div className="print:hidden">
        <Disclosure open={copyResult?.ok === false}>
          <p role="alert" className={`mt-2 ${alertClass}`}>
            {copy.letters.copyFailed}
          </p>
        </Disclosure>
      </div>
    </article>
  );
}

/** U3: one printable, copyable letter to each living blood relative with questions of their own. */
export function LettersView({ record, onBack }: LettersViewProps) {
  const family = record.family;
  const fictional = isFictionalFamily(record);
  const letters = useMemo(
    () => familyLetters(family).map((letter) => letterParts(family, letter, fictional)),
    [family, fictional],
  );
  const [printTarget, setPrintTarget] = useState<PrintTarget>(null);
  const [copyResult, setCopyResult] = useState<CopyResult | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus();
  }, []);

  // After the print dialog closes, a later print (for example from the browser menu) shows every letter again.
  useEffect(() => {
    const clear = () => setPrintTarget(null);
    window.addEventListener('afterprint', clear);
    return () => window.removeEventListener('afterprint', clear);
  }, []);

  function print(target: PersonId | 'all') {
    flushSync(() => setPrintTarget(target));
    window.print();
  }

  async function copyLetter(parts: LetterParts): Promise<boolean> {
    try {
      if (typeof navigator.clipboard?.writeText !== 'function') throw new Error('The clipboard is not available.');
      await navigator.clipboard.writeText(letterPlainText(parts));
      setCopyResult((current) => ({ id: parts.recipientId, ok: true, count: (current?.count ?? 0) + 1 }));
      return true;
    } catch {
      // Nothing is logged: the letter holds health information.
      setCopyResult((current) => ({ id: parts.recipientId, ok: false, count: (current?.count ?? 0) + 1 }));
      return false;
    }
  }

  const single = printTarget !== null && printTarget !== 'all';

  return (
    <section aria-labelledby="letters-heading" className="mx-auto mt-8 max-w-3xl text-left print:mt-0">
      <div className="print:hidden">
        <div className="flex flex-wrap justify-between gap-3">
          <button type="button" className={secondaryButton} onClick={onBack}>
            {copy.letters.back}
          </button>
          {/* H3: with one letter, its own print button is enough. */}
          {letters.length > 1 && (
            <button type="button" className={primaryButton} onClick={() => print('all')}>
              {copy.letters.printAll}
            </button>
          )}
        </div>
        <h2 id="letters-heading" ref={heading} tabIndex={-1} className="mt-6 font-display text-2xl sm:text-3xl">
          {copy.letters.heading}
        </h2>
        <p className={`mt-3 ${noticeClass}`}>{copy.letters.privacy}</p>
        <p className="mt-2 text-sm text-ink-soft">{copy.letters.neverSent}</p>
        {letters.length === 0 && <p className="mt-4">{copy.letters.none}</p>}
      </div>

      {letters.map((parts, index) => {
        const hidden = single && printTarget !== parts.recipientId;
        const pageBreak = !single && index > 0;
        return (
          <Letter
            key={parts.recipientId}
            parts={parts}
            className={'mt-8 print:mt-0 ' + (hidden ? 'print:hidden ' : '') + (pageBreak ? 'letter-page-break' : '')}
            copyResult={copyResult?.id === parts.recipientId ? copyResult : null}
            onPrint={() => print(parts.recipientId)}
            onCopy={() => copyLetter(parts)}
          />
        );
      })}
    </section>
  );
}
