import type { Ref } from 'react';
import type { Person } from '../core/graph';
import { familyRecordCopy as copy } from '../content/family-record';
import { familyTreeCopy as treeCopy } from '../content/family-tree';
import { yearsText } from './family-view';
import { cardClass, secondaryButton } from './ui-classes';

interface PersonDetailsProps {
  person: Person;
  label: string;
  headingRef: Ref<HTMLHeadingElement>;
  onClose: () => void;
}

/** U2: the details panel under the tree for the person the user chose. */
export function PersonDetails({ person, label, headingRef, onClose }: PersonDetailsProps) {
  return (
    <section aria-labelledby="tree-details-heading" className={`mt-6 ${cardClass}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 id="tree-details-heading" ref={headingRef} tabIndex={-1} className="font-display text-2xl">
          {treeCopy.details.heading(person.name)}
        </h3>
        <p className="font-display text-ink-soft">{label}</p>
      </div>
      <p className="mt-1 text-ink-soft">{yearsText(person)}</p>
      <p className="text-ink-soft">{treeCopy.details.birthplace(person.birthplace ?? '')}</p>
      {person.placeholder === true && <p className="mt-2 text-sm italic text-ink-soft">{copy.people.placeholderNote}</p>}

      <h4 className="mt-4 font-display text-lg">{copy.conditions.heading}</h4>
      {person.conditions.length === 0 ? (
        <p className="mt-1 text-ink-soft">{copy.conditions.none}</p>
      ) : (
        <ul className="mt-2 space-y-3">
          {person.conditions.map((condition) => (
            <li key={condition.id} className="border-l-4 border-rule pl-3">
              <p className="font-semibold">{condition.originalText}</p>
              {condition.modernTerm !== undefined && <p>{copy.conditions.modern(condition.modernTerm)}</p>}
              {condition.ageAtDiagnosis !== undefined && (
                <p className="text-sm">{treeCopy.details.ageStarted(condition.ageAtDiagnosis)}</p>
              )}
              {condition.ageAtDeath !== undefined && <p className="text-sm">{treeCopy.details.ageAtDeath(condition.ageAtDeath)}</p>}
              <p className="text-sm text-ink-soft">
                {treeCopy.details.certainty(copy.conditions.certaintyOptions[condition.certainty])}
              </p>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className={`mt-4 ${secondaryButton}`} onClick={onClose}>
        {treeCopy.details.close}
      </button>
    </section>
  );
}
