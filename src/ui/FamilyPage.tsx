import { useMemo } from 'react';
import type { FamilyRecord } from '../core/record';
import { layoutTree } from '../core/tree';
import { familyRecordCopy as copy } from '../content/family-record';
import { AddRelativeForm } from './AddRelativeForm';
import type { ApplyChange, PanelRequest } from './changes';
import { PersonCard } from './PersonCard';
import { StartForm } from './StartForm';
import { hasMe, peopleInOrder } from './family-view';
import { ChangingText, Disclosure } from './motion';
import type { FreshMap } from './motion';
import { noticeClass, secondaryButton } from './ui-classes';

interface FamilyPageProps {
  record: FamilyRecord;
  /** The people the latest commit added or changed (Step 10 U1). */
  fresh: FreshMap;
  message: string | null;
  /** G1: runs a change on the latest record; the error, if any, is shown by the form that sent it. */
  onApply: ApplyChange;
  /** Step 07 U5: stores the fictional example family (offered only while the record has no people). */
  onShowExample: () => void;
  /** S1: the second way in, to the reader. */
  onReadCertificate: () => void;
  /** S3, S4: a form another view asked for. */
  request: PanelRequest | null;
}

/** "My family": the start form, or "Add a relative" and "Read a certificate", then the people (Step 12 S1, S2). */
export function FamilyPage({ record, fresh, message, onApply, onShowExample, onReadCertificate, request }: FamilyPageProps) {
  const family = record.family;
  const peopleCount = Object.keys(family.people).length;
  const unconnected = useMemo(() => new Set(layoutTree(family).others), [family]);
  const parentRequest =
    request !== null && request.action.panel === 'add-parent' ? { anchorId: request.action.personId, nonce: request.nonce } : null;

  return (
    <section aria-labelledby="family-heading" className="mx-auto mt-8 max-w-4xl text-left">
      <h2 id="family-heading" className="sr-only">
        {copy.nav.family}
      </h2>
      <Disclosure open={message !== null}>
        {message !== null && (
          <p role="status" className={`mb-4 ${noticeClass}`}>
            <span key={message} className="motion-fade block">
              {message}
            </span>
          </p>
        )}
      </Disclosure>

      {!hasMe(family) || family.meId === null ? (
        <StartForm onApply={onApply} onShowExample={peopleCount === 0 ? onShowExample : undefined} />
      ) : (
        <div className="space-y-6">
          <AddRelativeForm
            family={family}
            meId={family.meId}
            onApply={onApply}
            request={parentRequest}
            beside={
              <button type="button" className={secondaryButton} onClick={onReadCertificate}>
                {copy.people.readCertificate}
              </button>
            }
          />
          <section aria-labelledby="people-heading">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="people-heading" className="font-display text-2xl">
                {copy.people.heading}
              </h2>
              <p className="text-ink-soft">
                <ChangingText text={copy.people.count(peopleCount)} value={peopleCount} />
              </p>
            </div>
            <ul className="mt-3 space-y-4">
              {peopleInOrder(family, family.meId).map((row) => (
                <PersonCard
                  key={row.person.id}
                  family={family}
                  row={row}
                  fresh={fresh.get(row.person.id)}
                  onApply={onApply}
                  unconnected={unconnected.has(row.person.id)}
                  request={request !== null && request.action.personId === row.person.id && request.action.panel !== 'add-parent' ? request : null}
                />
              ))}
            </ul>
          </section>
        </div>
      )}
    </section>
  );
}
