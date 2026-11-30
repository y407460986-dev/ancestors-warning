import { useMemo } from 'react';
import type { Family } from '../core/graph';
import { elderQuestions } from '../core/insights';
import { familyInsightsCopy as copy } from '../content/family-insights';
import { elderQuestionCard } from './elder-question-text';
import { hasMe } from './family-view';
import { elderAction } from './flow';
import type { ElderAction } from './flow';
import { Portrait } from './haunt';
import { cardClass, primaryButton, secondaryButton } from './ui-classes';

interface ElderQuestionsViewProps {
  family: Family;
  onGoToFamily: () => void;
  /** Step 12 S4: opens the form on My family where the answer is written down. */
  onWriteAnswer: (action: ElderAction) => void;
}

/**
 * U2 "Ask your elders": the gaps in the family record as questions for older relatives, printable as a sheet with
 * ruled lines for the answers (the lines are drawn by `.elder-question` in src/index.css).
 */
export function ElderQuestionsView({ family, onGoToFamily, onWriteAnswer }: ElderQuestionsViewProps) {
  const cards = useMemo(
    () =>
      elderQuestions(family).map((question, i) => ({
        ...elderQuestionCard(family, question, i),
        action: elderAction(question),
        person: Object.hasOwn(family.people, question.personId) ? family.people[question.personId] : undefined,
      })),
    [family],
  );

  if (!hasMe(family)) {
    return (
      <section aria-labelledby="elders-heading" className="mx-auto mt-8 max-w-4xl text-left">
        <h2 id="elders-heading" className="font-display text-2xl sm:text-3xl">
          {copy.elders.heading}
        </h2>
        <p className="mt-4">{copy.elders.noMe}</p>
        <button type="button" className={`mt-3 ${primaryButton}`} onClick={onGoToFamily}>
          {copy.elders.goToFamily}
        </button>
      </section>
    );
  }

  return (
    <section aria-labelledby="elders-heading" className="mx-auto mt-8 max-w-4xl text-left print:mt-0">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="elders-heading" className="font-display text-2xl sm:text-3xl">
          {copy.elders.heading}
        </h2>
        {/* H3: nothing to ask, nothing to print. */}
        {cards.length > 0 && (
          <button type="button" className={`${primaryButton} print:hidden`} onClick={() => window.print()}>
            {copy.elders.print}
          </button>
        )}
      </div>
      <p className="mt-2 max-w-3xl text-ink-soft">{copy.elders.intro}</p>

      {cards.length === 0 ? (
        <p className="mt-4">{copy.elders.none}</p>
      ) : (
        <ol className="mt-6 space-y-4 print:space-y-6">
          {cards.map((card) => (
            <li key={card.key} className={`elder-question ${cardClass}`}>
              {/* Step 11: the person's portrait beside the name, on screen only (never printed). */}
              <div className="flex items-center gap-3">
                {card.person !== undefined && <Portrait person={card.person} watching={false} size="list" />}
                <p className="text-lg">
                  <span className="font-display">{card.name}</span>
                  {card.label !== '' && <span className="italic text-ink-soft"> · {card.label}</span>}
                </p>
              </div>
              <p className="mt-2 text-lg leading-snug">{card.text}</p>
              <p className="mt-2 text-sm text-ink-soft">{card.why}</p>
              {card.note !== null && (
                <p className="mt-2 text-sm">
                  <span className="font-semibold">{copy.elders.notePrefix}</span> {card.note}
                </p>
              )}
              {/* S4: the answer is written down where it belongs, on My family. Not printed. */}
              <button type="button" className={`mt-3 ${secondaryButton} print:hidden`} onClick={() => onWriteAnswer(card.action)}>
                {copy.elders.writeAnswer}
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
