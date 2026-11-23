import { useCallback, useState } from 'react';
import type { FamilyRecord } from './core/record';
import { appShellCopy } from './content/app-shell';
import { familyRecordCopy as copy } from './content/family-record';
import { AddToFamily } from './ui/AddToFamily';
import { BrokenRecordPanel } from './ui/BrokenRecordPanel';
import { CertificateReader } from './ui/CertificateReader';
import { FamilyPage } from './ui/FamilyPage';
import { QuestionsPage } from './ui/QuestionsPage';
import { useFamilyRecord } from './ui/use-family-record';

type View = 'family' | 'reader' | 'questions';
const VIEWS: readonly View[] = ['family', 'reader', 'questions'];

const navButton =
  'inline-flex min-h-11 items-center justify-center rounded-md border-2 px-4 py-2 font-display text-base ' +
  'aria-[current=page]:border-ink aria-[current=page]:bg-ink aria-[current=page]:text-page ' +
  'border-rule bg-card text-ink hover:border-ink';

export default function App() {
  const store = useFamilyRecord();
  const [view, setView] = useState<View>('family');
  // The reader is mounted on its first visit and then only hidden, so a read survives a trip to the other views.
  const [readerMounted, setReaderMounted] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const go = useCallback((next: View) => {
    setView(next);
    setMessage(null);
    if (next === 'reader') setReaderMounted(true);
  }, []);

  const onCertificateSaved = useCallback(
    (record: FamilyRecord, name: string) => {
      store.commit(record);
      go('family');
      setMessage(copy.review.added(name));
      window.scrollTo({ top: 0 });
    },
    [go, store],
  );

  const statusText =
    store.load === 'loading'
      ? copy.status.loading
      : store.save === 'saving'
        ? copy.status.saving
        : store.save === 'saved'
          ? copy.status.saved
          : store.save === 'failed'
            ? copy.status.saveFailed
            : '';

  const recordViews = store.load === 'loading' || store.load === 'broken';

  return (
    <div className="min-h-screen bg-page px-4 py-10 text-ink sm:px-6 sm:py-16">
      <header className="text-center">
        <h1 className="font-display text-4xl">{appShellCopy.title}</h1>
        <p className="mt-4 font-display text-lg">{appShellCopy.tagline}</p>
        <nav aria-label={copy.nav.label} className="mt-6">
          <ul className="flex flex-wrap justify-center gap-2 sm:gap-3">
            {VIEWS.map((name) => (
              <li key={name}>
                <button
                  type="button"
                  className={navButton}
                  aria-current={view === name ? 'page' : undefined}
                  onClick={() => go(name)}
                >
                  {copy.nav[name]}
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <p role="status" aria-live="polite" className={'mt-3 min-h-6 text-sm ' + (store.save === 'failed' ? 'font-semibold text-warning' : 'text-ink-soft')}>
          {statusText}
        </p>
        {store.load === 'unavailable' && (
          <p role="alert" className="mx-auto mt-2 max-w-3xl rounded-lg border border-warning bg-warning-soft p-3 text-left text-warning">
            {copy.status.unavailable}
          </p>
        )}
      </header>

      <main>
        {view !== 'reader' && store.load === 'broken' && store.brokenJson !== null && (
          <BrokenRecordPanel json={store.brokenJson} onStartOver={store.startOver} />
        )}
        {view === 'family' && !recordViews && (
          <FamilyPage
            record={store.record}
            commit={store.commit}
            deleteEverything={store.deleteEverything}
            message={message}
            onMessage={setMessage}
          />
        )}
        {view === 'questions' && !recordViews && <QuestionsPage family={store.record.family} onGoToFamily={() => go('family')} />}
        {readerMounted && (
          <div hidden={view !== 'reader'}>
            <CertificateReader
              renderActions={(read) => (
                <AddToFamily read={read} record={store.record} onSaved={onCertificateSaved} onGoToFamily={() => go('family')} />
              )}
            />
          </div>
        )}
      </main>
    </div>
  );
}
