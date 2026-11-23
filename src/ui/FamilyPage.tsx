import type { Family } from '../core/graph';
import type { FamilyRecord } from '../core/record';
import { familyRecordCopy as copy } from '../content/family-record';
import { AddRelativeForm } from './AddRelativeForm';
import { DataPanel } from './DataPanel';
import { PersonCard } from './PersonCard';
import { StartForm } from './StartForm';
import { hasMe, peopleInOrder } from './family-view';
import { noticeClass } from './ui-classes';

interface FamilyPageProps {
  record: FamilyRecord;
  commit: (record: FamilyRecord) => void;
  deleteEverything: () => Promise<void>;
  message: string | null;
  onMessage: (message: string) => void;
  /** Step 07 U5: stores the fictional example family (offered only while the record has no people). */
  onShowExample: () => void;
}

/** "My family": the start form, or the people list with "Add a relative" and "Your data". */
export function FamilyPage({ record, commit, deleteEverything, message, onMessage, onShowExample }: FamilyPageProps) {
  const family = record.family;
  const change = (next: Family, text: string) => {
    commit({ ...record, family: next });
    onMessage(text);
  };

  const dataPanel = (
    <DataPanel record={record} onImport={commit} onDeleteEverything={deleteEverything} onMessage={onMessage} />
  );

  return (
    <section aria-labelledby="family-heading" className="mx-auto mt-8 max-w-4xl text-left">
      <h2 id="family-heading" className="sr-only">
        {copy.nav.family}
      </h2>
      {message !== null && (
        <p role="status" className={`mb-4 ${noticeClass}`}>
          {message}
        </p>
      )}

      {!hasMe(family) || family.meId === null ? (
        <div className="space-y-6">
          <StartForm
            family={family}
            onStarted={(next, name) => change(next, copy.start.started(name))}
            onShowExample={Object.keys(family.people).length === 0 ? onShowExample : undefined}
          />
          {dataPanel}
        </div>
      ) : (
        <div className="space-y-6">
          {dataPanel}
          <AddRelativeForm family={family} meId={family.meId} onAdded={(next, name) => change(next, copy.add.added(name))} />
          <section aria-labelledby="people-heading">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="people-heading" className="font-display text-2xl">
                {copy.people.heading}
              </h2>
              <p className="text-ink-soft">{copy.people.count(Object.keys(family.people).length)}</p>
            </div>
            <ul className="mt-3 space-y-4">
              {peopleInOrder(family, family.meId).map((row) => (
                <PersonCard key={row.person.id} family={family} row={row} onChange={change} />
              ))}
            </ul>
          </section>
        </div>
      )}
    </section>
  );
}
