import { Suspense, lazy, useCallback, useState } from 'react';
import type { ConditionGroup } from './core/insights';
import type { FamilyRecord } from './core/record';
import type { Finding } from './core/rules';
import { appShellCopy } from './content/app-shell';
import { familyInsightsCopy as insightsCopy } from './content/family-insights';
import { familyRecordCopy as copy } from './content/family-record';
import { familyTreeCopy as treeCopy } from './content/family-tree';
import { createFictionalFamily, isFictionalFamily } from './demo/fictional-family';
import { BrokenRecordPanel } from './ui/BrokenRecordPanel';
import { FamilyPage } from './ui/FamilyPage';
import type { TreeHighlight } from './ui/FamilyTreeView';
import { FictionalBanner } from './ui/FictionalBanner';
import { QuestionsPage } from './ui/QuestionsPage';
import { useFamilyRecord } from './ui/use-family-record';

// Loaded on demand so the main bundle stays under 500 kB (Step 07 U7): the reader with the certificate review, the
// family tree and the Family Record Page.
const ReaderView = lazy(() => import('./ui/ReaderView'));
const FamilyTreeView = lazy(() => import('./ui/FamilyTreeView').then((module) => ({ default: module.FamilyTreeView })));
const FamilyRecordPage = lazy(() => import('./ui/FamilyRecordPage').then((module) => ({ default: module.FamilyRecordPage })));
// Step 08 U7: the two new views load on demand too.
const ElderQuestionsView = lazy(() =>
  import('./ui/ElderQuestionsView').then((module) => ({ default: module.ElderQuestionsView })),
);
const LettersView = lazy(() => import('./ui/LettersView').then((module) => ({ default: module.LettersView })));

type NavView = 'family' | 'tree' | 'reader' | 'questions' | 'elders';
/** The Family Record Page and the letters to relatives are views without a nav button. */
type View = NavView | 'record' | 'letters';

const NAV: ReadonlyArray<{ view: NavView; label: string }> = [
  { view: 'family', label: copy.nav.family },
  { view: 'tree', label: treeCopy.nav },
  { view: 'reader', label: copy.nav.reader },
  { view: 'questions', label: copy.nav.questions },
  { view: 'elders', label: insightsCopy.nav },
];

/** The short loading line shown while a view loaded on demand arrives. */
function ViewLoading({ text }: { text: string }) {
  return (
    <p role="status" className="mx-auto mt-10 max-w-6xl text-left text-ink-soft">
      {text}
    </p>
  );
}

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
  const [highlight, setHighlight] = useState<TreeHighlight | null>(null);
  const [recordReturn, setRecordReturn] = useState<NavView>('tree');
  const [treeGroup, setTreeGroup] = useState<ConditionGroup | null>(null);

  /** A view picked from the nav: clears the message, the highlight and the tree's colour group. */
  const go = useCallback((next: NavView) => {
    setView(next);
    setMessage(null);
    setHighlight(null);
    setTreeGroup(null);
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

  const showInTree = useCallback((finding: Finding) => {
    setHighlight({ question: finding.question, ids: [...new Set(finding.relatives.map((relative) => relative.personId))] });
    setMessage(null);
    setView('tree');
    window.scrollTo({ top: 0 });
  }, []);

  const openRecord = useCallback((from: NavView) => {
    setRecordReturn(from);
    setView('record');
    window.scrollTo({ top: 0 });
  }, []);

  const openLetters = useCallback(() => {
    setView('letters');
    window.scrollTo({ top: 0 });
  }, []);

  const showExample = useCallback(() => {
    store.commit(createFictionalFamily());
    setMessage(treeCopy.example.shown);
  }, [store]);

  const clearExample = useCallback(async () => {
    await store.deleteEverything();
    go('family');
    setMessage(copy.data.deleted);
    window.scrollTo({ top: 0 });
  }, [go, store]);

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
    <div className="min-h-screen bg-page px-4 py-10 text-ink sm:px-6 sm:py-16 print:min-h-0 print:p-0">
      <header className="text-center print:hidden">
        <h1 className="font-display text-4xl">{appShellCopy.title}</h1>
        <p className="mt-4 font-display text-lg">{appShellCopy.tagline}</p>
        <nav aria-label={copy.nav.label} className="mt-6">
          <ul className="flex flex-wrap justify-center gap-2 sm:gap-3">
            {NAV.map(({ view: name, label }) => (
              <li key={name}>
                <button
                  type="button"
                  className={navButton}
                  aria-current={view === name ? 'page' : undefined}
                  onClick={() => go(name)}
                >
                  {label}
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

      {isFictionalFamily(store.record) && <FictionalBanner onClear={clearExample} />}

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
            onShowExample={showExample}
          />
        )}
        {view === 'tree' && !recordViews && (
          <Suspense fallback={<ViewLoading text={treeCopy.viewLoading} />}>
            <FamilyTreeView
              family={store.record.family}
              highlight={highlight}
              onStopHighlighting={() => setHighlight(null)}
              onGoToFamily={() => go('family')}
              onOpenRecord={() => openRecord('tree')}
              group={treeGroup}
              onGroupChange={setTreeGroup}
            />
          </Suspense>
        )}
        {view === 'questions' && !recordViews && (
          <QuestionsPage
            family={store.record.family}
            onGoToFamily={() => go('family')}
            onShowInTree={showInTree}
            onOpenRecord={() => openRecord('questions')}
            onOpenLetters={openLetters}
          />
        )}
        {view === 'elders' && !recordViews && (
          <Suspense fallback={<ViewLoading text={treeCopy.viewLoading} />}>
            <ElderQuestionsView family={store.record.family} onGoToFamily={() => go('family')} />
          </Suspense>
        )}
        {view === 'letters' && !recordViews && (
          <Suspense fallback={<ViewLoading text={treeCopy.viewLoading} />}>
            <LettersView
              record={store.record}
              onBack={() => {
                setView('questions');
                window.scrollTo({ top: 0 });
              }}
            />
          </Suspense>
        )}
        {view === 'record' && !recordViews && (
          <Suspense fallback={<ViewLoading text={treeCopy.viewLoading} />}>
            <FamilyRecordPage record={store.record} onBack={() => setView(recordReturn)} />
          </Suspense>
        )}
        {readerMounted && (
          <div hidden={view !== 'reader'}>
            <Suspense fallback={<ViewLoading text={treeCopy.readerLoading} />}>
              <ReaderView record={store.record} onSaved={onCertificateSaved} onGoToFamily={() => go('family')} />
            </Suspense>
          </div>
        )}
      </main>
    </div>
  );
}
