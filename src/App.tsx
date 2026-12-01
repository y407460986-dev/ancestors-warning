import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { addPerson, setMe } from './core/graph';
import type { PersonId } from './core/graph';
import { elderQuestions } from './core/insights';
import type { ConditionGroup } from './core/insights';
import { createRecord } from './core/record';
import type { FamilyRecord } from './core/record';
import { evaluateRules } from './core/rules';
import type { Finding } from './core/rules';
import { appShellCopy } from './content/app-shell';
import { certificateReaderCopy as readerCopy } from './content/certificate-reader';
import { familyInsightsCopy as insightsCopy } from './content/family-insights';
import { familyRecordCopy as copy } from './content/family-record';
import { familyTreeCopy as treeCopy } from './content/family-tree';
import { hauntingCopy } from './content/haunting';
import { createFictionalFamily, isFictionalFamily } from './demo/fictional-family';
import { BrokenRecordPanel } from './ui/BrokenRecordPanel';
import { DataPanel } from './ui/DataPanel';
import { FamilyPage } from './ui/FamilyPage';
import { FictionalBanner } from './ui/FictionalBanner';
import { QuestionsPage } from './ui/QuestionsPage';
import type { ReaderActivity } from './ui/ReaderView';
import { ViewBoundary } from './ui/ViewBoundary';
import { NOT_READY } from './ui/changes';
import type { ApplyChange, PanelRequest, RecordChange } from './ui/changes';
import { createAddressBook, readAddress } from './ui/address';
import type { AddressState } from './ui/address';
import { addedToExample } from './ui/example';
import { browserHintStorage, readHeaderHint, writeHeaderHint } from './ui/header-hint';
import { hasMe, newlyRecordedDead } from './ui/family-view';
import { afterCommit, hashOfView, navViews, pressUndo, reachable, viewOfHash } from './ui/flow';
import type { ElderAction, NavView, UndoEntry, View } from './ui/flow';
import { CoveredFace, HauntLayer, LampSwitch, useLamp } from './ui/haunt';
import { ReadingDesk } from './ui/reading-room/ReadingDesk';
import { highlightFor } from './ui/highlight';
import type { TreeHighlight } from './ui/highlight';
import { lazyView } from './ui/lazy-view';
import {
  CheckMark,
  Disclosure,
  MOTION,
  NO_FRESH,
  afterViewTransition,
  createPrefetcher,
  flashElement,
  freshPeople,
  runViewTransition,
  scrollBehavior,
  toFreshMap,
} from './ui/motion';
import type { FreshMap, ViewTransitionKind } from './ui/motion';
import { primaryButton } from './ui/ui-classes';
import { hasUnsaved } from './ui/unsaved';
import { useFamilyRecord } from './ui/use-family-record';

// Loaded on demand so the main bundle stays under 500 kB (Step 07 U7, Step 08 U7), and prefetched so that switching
// to them is instant (Step 10 U3): the reader with the certificate review, the tree, the Family Record Page, the
// elder questions and the letters. Step 12 G3: a chunk that did not arrive is tried again on the next visit.
const readerView = lazyView(() => import('./ui/ReaderView').then((module) => module.default));
const treeView = lazyView(() => import('./ui/FamilyTreeView').then((module) => module.FamilyTreeView));
const recordView = lazyView(() => import('./ui/FamilyRecordPage').then((module) => module.FamilyRecordPage));
const eldersView = lazyView(() => import('./ui/ElderQuestionsView').then((module) => module.ElderQuestionsView));
const lettersView = lazyView(() => import('./ui/LettersView').then((module) => module.LettersView));
const ReaderView = readerView.View;
const FamilyTreeView = treeView.View;
const FamilyRecordPage = recordView.View;
const ElderQuestionsView = eldersView.View;
const LettersView = lettersView.View;

type PrefetchKey = 'tree' | 'record' | 'elders' | 'letters' | 'reader';
const prefetch = createPrefetcher<PrefetchKey>({
  tree: treeView.load,
  record: recordView.load,
  elders: eldersView.load,
  letters: lettersView.load,
  reader: readerView.load,
});

/** Step 11 E4: the medical pages carry no portraits or scenes, so the header's covered face is left out there. */
const PLAIN_VIEWS: ReadonlySet<View> = new Set<View>(['questions', 'record', 'letters']);

const NO_REVEAL: ReadonlySet<PersonId> = new Set();

const NAV_LABELS: Readonly<Record<NavView, string>> = {
  family: copy.nav.family,
  tree: treeCopy.nav,
  reader: copy.nav.reader,
  questions: copy.nav.questions,
  elders: insightsCopy.nav,
};

const NAV_PREFETCH: Partial<Record<NavView, PrefetchKey>> = { tree: 'tree', reader: 'reader', elders: 'elders' };

/** Deeper pages: a way in is a `push`, a way out a `pop` (Step 10 F, Step 12 N1). */
const DEEPER: ReadonlySet<View> = new Set<View>(['record', 'letters']);

/** How long the scroll must rest before it is written into the current history entry (N1). */
const SCROLL_SAVE_MS = 300;

/** A field where Ctrl/⌘+Z belongs to the text, not to the family record. */
function isTextField(element: Element | null): boolean {
  if (element === null) return false;
  if (element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement) return true;
  if (element instanceof HTMLInputElement) {
    return !['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range', 'color', 'image'].includes(element.type);
  }
  return element instanceof HTMLElement && element.isContentEditable;
}

/**
 * The short loading line shown while a view loaded on demand arrives; it fades in only after --motion-delay (U5).
 * Step 12b Q3: it starts where the view will start (`mt-8`, the reader `mt-10`), so nothing below moves when the view
 * replaces it.
 */
function ViewLoading({ text, reader = false }: { text: string; reader?: boolean }) {
  return (
    <p role="status" className={`motion-fade mx-auto ${reader ? 'mt-10' : 'mt-8'} max-w-6xl text-left text-ink-soft`} data-delayed="">
      {text}
    </p>
  );
}

const navButton =
  'site-nav-button relative inline-flex min-h-11 items-center justify-center rounded-md border-2 px-4 py-2 text-base ' +
  'aria-[current=page]:border-ink aria-[current=page]:text-page border-rule bg-card text-ink hover:border-ink';

/** After the first paint: the tree on idle, then the other views (U3). */
function whenIdle(callback: () => void): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(callback);
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(callback, MOTION.delay);
  return () => window.clearTimeout(id);
}

type StatusKey = 'loading' | 'idle' | 'saving' | 'saved' | 'failed';

/**
 * Step 12 M4: the save status never goes blank during a quick save. "Saving…" (and "Loading…") wait for
 * --motion-delay before they replace what is shown; a save that finishes sooner never changes the line at all.
 */
function useHeldStatus(key: StatusKey): StatusKey {
  const [shown, setShown] = useState<StatusKey>(key);
  useEffect(() => {
    if (key === shown) return;
    if (key !== 'saving' && key !== 'loading') {
      setShown(key);
      return;
    }
    const timer = window.setTimeout(() => setShown(key), MOTION.delay);
    return () => window.clearTimeout(timer);
  }, [key, shown]);
  return shown;
}

interface CommitOptions {
  message: string | null;
  kind: ViewTransitionKind;
  /** More of this view's state, changed inside the same transition. */
  also?: () => void;
  /** The dead people a saved certificate newly recorded (the blackout reveals them). */
  reveal?: ReadonlySet<PersonId>;
}

export default function App() {
  const store = useFamilyRecord();
  const { ledger, persist, show } = store;
  const [view, setView] = useState<View>('family');
  // The reader is mounted on its first visit and then only hidden, so a read survives a trip to the other views.
  const [readerMounted, setReaderMounted] = useState(false);
  const [readerKey, setReaderKey] = useState(0);
  const readerFailed = useRef(false);
  const [readerActivity, setReaderActivity] = useState<ReaderActivity>('idle');
  // Step 13 review fix: the reader holds work that is not saved; the desk's "Read this certificate" waits for none.
  const [readerUnsaved, setReaderUnsaved] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // Step 12b R2: only the rule id of "Show these relatives in the tree"; the highlight itself is rebuilt below.
  const [highlightRule, setHighlightRule] = useState<string | null>(null);
  const [recordReturn, setRecordReturn] = useState<NavView>('tree');
  const [treeGroup, setTreeGroup] = useState<ConditionGroup | null>(null);
  // U1: the people the latest commit added or changed; kept until the next commit or nav pick.
  const [fresh, setFresh] = useState<FreshMap>(NO_FRESH);
  // Step 11: the dead people a saved certificate just recorded (the blackout reveals them); cleared like `fresh`.
  const [reveal, setReveal] = useState<ReadonlySet<PersonId>>(NO_REVEAL);
  // B1: one step of undo (or redo), until the next change; and how the record changed (for its transition).
  const [undo, setUndo] = useState<UndoEntry | null>(null);
  const undoKind = useRef<ViewTransitionKind>('change');
  // S3, S4: a form on My family that another view asked to open.
  const [panelRequest, setPanelRequest] = useState<PanelRequest | null>(null);
  const lamp = useLamp();
  // Step 13 A6: a sample the reader is asked to read when it opens (each press a new `n`).
  const [deskSample, setDeskSample] = useState<{ id: string; n: number } | null>(null);
  // N1, Step 12b Q2: the history entries of this visit, and which one is shown.
  const [book] = useState(() =>
    createAddressBook({ history: () => window.history, hash: () => window.location.hash, scrollY: () => window.scrollY }),
  );

  const family = store.record.family;
  const meShown = hasMe(family);
  const ready = store.load === 'ready' || store.load === 'unavailable';

  // Step 12b Q3: whether people were recorded last time (a yes/no, read once), so a first visit's header need not
  // wait for the record. It is written from the record shown, and never decides what is loaded or saved.
  const [mayHavePeople] = useState(() => readHeaderHint(browserHintStorage));
  const hasPeople = Object.keys(family.people).length > 0;
  useEffect(() => {
    if (ready) writeHeaderHint(browserHintStorage, hasPeople);
  }, [ready, hasPeople]);

  // Step 12b R2: the highlighted question is rebuilt from the shown family after every change (a form, a
  // certificate, Undo, Redo, a backup, the example), so it never describes a family that is gone. The same object is
  // kept while nothing differs (the tree focuses its banner only for a new highlight).
  const shownHighlight = useRef<TreeHighlight | null>(null);
  const highlight = useMemo(() => highlightFor(family, highlightRule, shownHighlight.current), [family, highlightRule]);
  shownHighlight.current = highlight;
  // When that rule no longer applies, the highlight goes, and its rule id with it.
  useEffect(() => {
    if (highlightRule !== null && highlight === null) setHighlightRule(null);
  }, [highlightRule, highlight]);

  // The values the window listeners read (they are added once).
  const latest = useRef({ view, undo, ready, save: store.save, pressUndo: () => {} });
  latest.current.view = view;
  latest.current.undo = undo;
  latest.current.ready = ready;
  latest.current.save = store.save;

  useEffect(() => {
    let cancelRest = () => {};
    const cancelTree = whenIdle(() => {
      prefetch('tree');
      cancelRest = whenIdle(() => {
        for (const key of ['record', 'reader', 'elders', 'letters'] as const) prefetch(key);
      });
    });
    return () => {
      cancelTree();
      cancelRest();
    };
  }, []);

  // ---------- Changes of the record (G1, B1, M2) ----------

  /** A change is in the ledger: save it now, offer undo, and show it in one transition. */
  function committed(before: FamilyRecord, after: FamilyRecord, options: CommitOptions) {
    persist(after);
    setUndo(afterCommit(before));
    undoKind.current = options.kind;
    runViewTransition(() => {
      setFresh(toFreshMap(freshPeople(before.family, after.family)));
      setReveal(options.reveal ?? NO_REVEAL);
      show(ledger.current());
      setMessage(options.message);
      options.also?.();
    }, options.kind);
  }

  /** G1, Step 12b R6: a change runs only once the record has loaded, and never while Delete everything runs. */
  function canChange(): boolean {
    return latest.current.ready && !store.deleting();
  }

  /** G1: a form's change, run on the latest family. The error goes back to the form; nothing else happens then. */
  const apply: ApplyChange = (change, text) => {
    if (!canChange()) return NOT_READY;
    const result = ledger.apply(change);
    if (!result.ok) return result.error;
    committed(result.before, result.after, { message: text, kind: 'change' });
    return null;
  };

  /** A whole new record (open a backup, show or clear the example): a `tab` change (M2), with undo. */
  function replaceRecord(next: FamilyRecord, text: string | null, also?: () => void) {
    if (!canChange()) return;
    const before = ledger.current();
    ledger.replace(next);
    committed(before, next, { message: text, kind: 'tab', also });
  }

  /** U2: a saved certificate lands in the family tree, where its people develop in their places (Step 11: the dead
   * people it newly recorded are revealed there by the blackout). Run on the latest record (G1). */
  function saveCertificate(change: RecordChange, name: string, done: () => void) {
    if (!canChange()) return NOT_READY;
    const before = ledger.current();
    const result = change(before);
    if (!result.ok) return result.error;
    ledger.replace(result.value);
    const recorded = newlyRecordedDead(before.family, result.value.family);
    // Q2: through the address book, so the entry shown is the tree's (Back then shows the reader under its address).
    address('push', { view: 'tree' });
    committed(before, result.value, {
      message: copy.review.added(name),
      kind: 'tab',
      reveal: recorded.length === 0 ? NO_REVEAL : new Set(recorded),
      also: () => {
        done();
        setView('tree');
        setHighlightRule(null);
        setTreeGroup(null);
        setReaderActivity('idle');
        window.scrollTo({ top: 0 });
      },
    });
    return null;
  }

  /** D4: "me", added from the reader without leaving it. */
  function startWithMe(name: string) {
    const id = crypto.randomUUID();
    return apply((current) => {
      const added = addPerson(current, id, { name, sex: 'unknown', living: true });
      return added.ok ? setMe(added.value, id) : added;
    }, copy.start.started(name));
  }

  /** B1: Undo, then Redo, of the last change. */
  function pressUndoNow() {
    const entry = latest.current.undo;
    if (entry === null || !canChange()) return;
    const current = ledger.current();
    const { commit, next } = pressUndo(entry, current);
    ledger.replace(commit);
    persist(commit);
    setUndo(next);
    runViewTransition(() => {
      setFresh(toFreshMap(freshPeople(current.family, commit.family)));
      setReveal(NO_REVEAL);
      show(ledger.current());
      setMessage(null);
    }, undoKind.current);
  }
  latest.current.pressUndo = pressUndoNow;

  // B1: Ctrl/⌘+Z does what the button does, unless a text field has the focus or a dialog is open.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'z' || !(event.ctrlKey || event.metaKey) || event.altKey || event.defaultPrevented) return;
      if (latest.current.undo === null || isTextField(document.activeElement) || document.querySelector('dialog[open]') !== null) return;
      event.preventDefault();
      latest.current.pressUndo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // N3: leaving the page with unsaved work, or while a save is still being written, asks the browser's question.
  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!hasUnsaved() && latest.current.save !== 'saving') return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  // ---------- Addresses and views (N1) ----------

  /**
   * Step 12b Q2: every history entry goes through the address book, which also records it as the entry shown, so the
   * scroll handler and `popstate` never mistake one entry for another (src/ui/address.ts).
   */
  function address(how: 'push' | 'replace', state: AddressState, hash?: string | null) {
    book.write(how, state, hash);
  }

  /** What belongs to one visit of a view. */
  function freshVisit() {
    setMessage(null);
    setHighlightRule(null);
    setTreeGroup(null);
    setFresh(NO_FRESH);
    setReveal(NO_REVEAL);
  }

  /** Shows a view; the reader is mounted on its first visit (and mounted again after its chunk failed, G3). */
  function enter(next: View) {
    setView(next);
    if (next !== 'reader') return;
    setReaderMounted(true);
    setReaderActivity((activity) => (activity === 'ready' ? 'idle' : activity));
    if (readerFailed.current) {
      readerFailed.current = false;
      setReaderKey((key) => key + 1);
    }
  }

  /** Step 13 A6: the desk's button opens the reader and reads the same certificate (the sample `kane-1912`). */
  function readDeskCertificate() {
    setDeskSample((current) => ({ id: 'kane-1912', n: (current?.n ?? 0) + 1 }));
    go('reader');
  }

  /** A view picked from the nav (F tab): a new history entry and a fresh visit. */
  function go(next: NavView) {
    address(latest.current.view === next ? 'replace' : 'push', { view: next });
    runViewTransition(() => {
      freshVisit();
      enter(next);
    }, 'tab');
  }

  /** S3, S4: My family opens with the form that answers it (the card comes into view there). */
  function openInFamily(action: ElderAction) {
    address('push', { view: 'family' });
    runViewTransition(() => {
      freshVisit();
      setPanelRequest((current) => ({ action, nonce: (current?.nonce ?? 0) + 1 }));
      enter('family');
    }, 'tab');
  }

  /** Step 11 S: Questions for your doctor opens at one finding, which is scrolled to, focused and flashed. */
  function openFinding(ruleId: string) {
    address('push', { view: 'questions' }, `#finding-${ruleId}`);
    runViewTransition(() => {
      freshVisit();
      enter('questions');
    }, 'tab');
    afterViewTransition(() => {
      const heading = document.getElementById(`finding-${ruleId}`);
      if (heading === null) return;
      heading.scrollIntoView({ block: 'start', behavior: scrollBehavior() });
      heading.focus({ preventScroll: true });
      flashElement(heading.closest('li'));
    });
  }

  function showInTree(finding: Finding) {
    address('push', { view: 'tree', from: 'questions', ruleId: finding.ruleId });
    runViewTransition(() => {
      setHighlightRule(finding.ruleId);
      setTreeGroup(null);
      setMessage(null);
      setReveal(NO_REVEAL);
      enter('tree');
      window.scrollTo({ top: 0 });
    }, 'push');
  }

  function openRecord(from: NavView) {
    address('push', { view: 'record', from });
    runViewTransition(() => {
      setRecordReturn(from);
      setReveal(NO_REVEAL);
      enter('record');
      window.scrollTo({ top: 0 });
    }, 'push');
  }

  function openLetters() {
    address('push', { view: 'letters', from: 'questions' });
    runViewTransition(() => {
      setReveal(NO_REVEAL);
      enter('letters');
      window.scrollTo({ top: 0 });
    }, 'push');
  }

  /** A way back that names its place: back in history when this app put the entry there, else to that place. */
  function back(to: NavView) {
    if (book.here()?.from === to) {
      window.history.back();
      return;
    }
    address('replace', { view: to });
    runViewTransition(() => {
      freshVisit();
      enter(to);
      window.scrollTo({ top: 0 });
    }, 'pop');
  }

  /** The tree without its highlight (the entry keeps where it came from). */
  function clearHighlight() {
    address('replace', { view: 'tree', from: book.here()?.from });
    setHighlightRule(null);
  }

  // N1: Back and Forward show their entry's view with the same transitions, and restore its scroll position.
  useEffect(() => {
    const depth = (state: AddressState | null) => (state === null ? 0 : DEEPER.has(state.view) ? 2 : state.from !== undefined ? 1 : 0);
    const onPop = (event: PopStateEvent) => {
      if (!latest.current.ready) return;
      const state = readAddress(event.state);
      const requested = state?.view ?? viewOfHash(window.location.hash) ?? 'family';
      const record = ledger.current();
      const target = reachable(requested, hasMe(record.family));
      const arriving: AddressState = target === requested && state !== null ? state : { view: target };
      const leaving = book.here();
      // Q2: the entry the browser moved to is now the one shown (written again only when it cannot be shown).
      if (target !== requested) book.write('replace', arriving);
      else book.arrived(arriving);
      const kind: ViewTransitionKind = depth(arriving) > depth(leaving) ? 'push' : depth(arriving) < depth(leaving) ? 'pop' : 'tab';
      // R2: the entry keeps only the rule id; the highlight is rebuilt from the latest family (or goes).
      const ruleId = target === 'tree' ? (arriving.ruleId ?? null) : null;
      const y = arriving.scrollY ?? 0;
      runViewTransition(() => {
        freshVisit();
        setHighlightRule(ruleId);
        if (target === 'record' && arriving.from !== undefined) setRecordReturn(arriving.from);
        enter(target);
        window.scrollTo({ top: y });
      }, kind);
      afterViewTransition(() => {
        if (Math.abs(window.scrollY - y) > 1) window.scrollTo({ top: y });
      });
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
    // The handlers only use state setters and refs, so they are added once per ledger.
  }, [ledger]);

  // N1: the scroll position of the entry shown now, written once the scroll rests (Back and Forward restore it).
  useEffect(() => {
    let timer = 0;
    const onScroll = () => {
      window.clearTimeout(timer);
      // Q2: written only into an entry whose view is the view of its address.
      timer = window.setTimeout(() => book.rememberScroll(), SCROLL_SAVE_MS);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.clearTimeout(timer);
    };
  }, []);

  // N1: once the record has loaded, the address decides the view (a reload stays on its page); an address that
  // cannot be shown yet opens My family.
  const started = useRef(false);
  useEffect(() => {
    if (store.load === 'loading' || started.current) return;
    started.current = true;
    try {
      window.history.scrollRestoration = 'manual';
    } catch {
      // older browsers keep their own scroll restoration
    }
    const hash = window.location.hash;
    const state = readAddress(window.history.state);
    const requested = viewOfHash(hash) ?? state?.view ?? 'family';
    const record = ledger.current();
    const target = reachable(requested, hasMe(record.family));
    const arriving: AddressState = state !== null && state.view === target ? state : { view: target };
    address('replace', arriving, target === requested && hash !== '' ? hash : hashOfView(target));
    if (target !== 'family') {
      if (target === 'tree' && arriving.ruleId !== undefined) setHighlightRule(arriving.ruleId); // R2: rebuilt, or gone
      if (target === 'record') setRecordReturn(arriving.from ?? 'tree');
      enter(target);
    }
    const ruleId = hash.startsWith('#finding-') ? hash.slice('#finding-'.length) : null;
    const y = arriving.scrollY ?? 0;
    afterViewTransition(() => {
      const heading = ruleId === null ? null : document.getElementById(`finding-${ruleId}`);
      if (heading !== null && y === 0) {
        heading.scrollIntoView({ block: 'start' });
        heading.focus({ preventScroll: true });
      } else if (y > 0) {
        window.scrollTo({ top: y });
      }
    });
  }, [store.load, ledger]);

  // An address that can no longer be shown (no "me" any more) opens My family.
  useEffect(() => {
    if (!ready) return;
    const target = reachable(view, meShown);
    if (target === view) return;
    address('replace', { view: target });
    setView(target);
  }, [ready, view, meShown]);

  // ---------- The record as a whole (B2, M2, S6) ----------

  /** S6: the fictional example family opens in the Family tree. */
  function showExample() {
    if (!canChange()) return;
    address('push', { view: 'tree' });
    // Step 13 X2: the fictional banner says it, with its own Clear button; no second line under it.
    replaceRecord(createFictionalFamily(), null, () => {
      setHighlightRule(null);
      setTreeGroup(null);
      enter('tree');
      window.scrollTo({ top: 0 });
    });
  }

  /** B2: clearing the example happens at once, with Undo (an empty record is saved; nothing is deleted). */
  function clearExample() {
    if (!canChange()) return;
    address('replace', { view: 'family' });
    replaceRecord(createRecord(), null, () => {
      setHighlightRule(null);
      setTreeGroup(null);
      enter('family');
      window.scrollTo({ top: 0 });
    });
  }

  /** B1: Delete everything offers no undo; the emptied view arrives as one `tab` transition (M2). */
  const deleteAll = () =>
    store.deleteEverything(
      (update) =>
        new Promise<void>((resolve) => {
          address('replace', { view: 'family' });
          runViewTransition(() => {
            update();
            setUndo(null);
            freshVisit();
            setMessage(copy.data.deleted);
            enter('family');
            resolve();
          }, 'tab');
        }),
    );

  function startOverNow() {
    runViewTransition(() => {
      setFresh(NO_FRESH);
      setUndo(null);
      store.startOver();
    }, 'tab');
  }

  // H1: the numbers in the nav.
  const askCount = useMemo(() => (meShown ? evaluateRules(family).filter((finding) => finding.kind === 'ask-doctor').length : 0), [family, meShown]);
  const elderCount = useMemo(() => (meShown ? elderQuestions(family).length : 0), [family, meShown]);

  const statusKey: StatusKey = store.load === 'loading' ? 'loading' : store.save;
  const shownStatus = useHeldStatus(statusKey);
  const statusText =
    shownStatus === 'loading'
      ? copy.status.loading
      : shownStatus === 'saving'
        ? copy.status.saving
        : shownStatus === 'saved'
          ? copy.status.saved
          : shownStatus === 'failed'
            ? copy.status.saveFailed
            : '';

  const recordViews = store.load === 'loading' || store.load === 'broken';
  const fictional = isFictionalFamily(store.record);
  const readerReady = readerActivity === 'ready' && view !== 'reader';
  // Step 11: the covered face behind the header, at night and not on the medical pages; tall while nobody is recorded.
  // While the record loads the header is tall too (a first visit then never jumps). Step 12b Q3: it waits unseen (for
  // at most --motion-delay) only when the header hint says people may be recorded, because only then do its height
  // and the nav change once the record is known; a first visit shows it at once.
  const haunted = lamp === 'night' && !PLAIN_VIEWS.has(view);
  const tall = haunted && Object.keys(family.people).length === 0;
  // Step 13 A1: a first visit (nobody recorded, the record known) lands on My family with the reading desk in place
  // of the tall cloth; the other views keep their header, so the reader's certificate is in view when it rises.
  const desk = view === 'family' && Object.keys(family.people).length === 0 && store.load !== 'broken' && !(store.load === 'loading' && mayHavePeople);
  const headerWaits = store.load === 'loading' && mayHavePeople;

  return (
    <div className="min-h-screen bg-page px-4 py-10 text-ink sm:px-6 sm:py-16 print:min-h-0 print:p-0">
      <HauntLayer />
      {/* `haunt-wait`: while a record with people loads (at most --motion-delay), the header waits unseen, so it first
          appears at its final height and with its final nav (no layout shift). */}
      <header
        className="site-header haunt-wait relative text-center print:hidden"
        data-haunted={haunted ? '' : undefined}
        data-tall={tall && !desk ? '' : undefined}
        data-desk={desk ? '' : undefined}
        data-loading={headerWaits ? '' : undefined}
      >
        {haunted && !desk && <CoveredFace tall={tall} />}
        <div className="haunt-header-content">
          <h1 className="font-display text-4xl">{appShellCopy.title}</h1>
          <p className="mt-4 font-display text-lg">{appShellCopy.tagline}</p>
          {desk && (
            <>
              <p className="desk-lede mt-3 text-ink-soft">{hauntingCopy.arrival.lede}</p>
              {/* Step 13 A6: reads the desk's certificate, the public-domain sample `kane-1912`, at once. Not while the
                  reader holds a read going on or one not added (review fix: it would push that read out). */}
              {!readerUnsaved && (
                <button type="button" className={`desk-read mt-4 ${primaryButton}`} onClick={readDeskCertificate}>
                  {hauntingCopy.arrival.read}
                </button>
              )}
            </>
          )}
          <nav aria-label={copy.nav.label} className="site-nav mt-6">
            <ul className="flex flex-wrap justify-center gap-2 sm:gap-3">
              {navViews(meShown && !recordViews).map((name) => {
                const key = NAV_PREFETCH[name];
                const count = name === 'questions' ? askCount : name === 'elders' ? elderCount : 0;
                const current = view === name;
                return (
                  <li key={name}>
                    <button
                      type="button"
                      className={navButton}
                      aria-current={current ? 'page' : undefined}
                      onPointerEnter={key === undefined ? undefined : () => prefetch(key)}
                      onFocus={key === undefined ? undefined : () => prefetch(key)}
                      onClick={() => go(name)}
                    >
                      {/* M1: the current pill is an empty background behind the text, so letters never stretch. */}
                      {current && <span aria-hidden="true" className="nav-pill" />}
                      <span className="relative inline-flex items-center gap-2">
                        {NAV_LABELS[name]}
                        {count > 0 && (
                          <>
                            {' '}
                            <span className="nav-count">{count}</span>
                          </>
                        )}
                        {name === 'reader' && readerActivity === 'reading' && <span aria-hidden="true" className="nav-working" />}
                        {name === 'reader' && readerReady && <span aria-hidden="true" className="nav-dot" />}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className="header-status mt-3 flex min-h-11 flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm">
            <p role="status" aria-live="polite" className={'min-h-6 ' + (shownStatus === 'failed' ? 'font-semibold text-warning' : 'text-ink-soft')}>
              {statusText !== '' && (
                <span key={shownStatus} className="motion-fade inline-flex items-center gap-1.5" data-delayed={shownStatus === 'loading' ? '' : undefined}>
                  {shownStatus === 'saved' && <CheckMark />}
                  {statusText}
                </span>
              )}
            </p>
            {undo !== null && (
              <button type="button" className="undo-button" onClick={pressUndoNow}>
                {undo.kind === 'undo' ? copy.status.undo : copy.status.redo}
              </button>
            )}
          </div>
          {/* N2: a read that finished while another view was open. */}
          <p role="status" aria-live="polite" className="sr-only">
            {readerReady ? readerCopy.progress.ready : ''}
          </p>
          <Disclosure open={readerReady}>
            <p aria-hidden="true" className="text-sm text-ghost">
              {readerCopy.progress.ready}
            </p>
          </Disclosure>
          <Disclosure open={store.load === 'unavailable'}>
            <p role="alert" className="mx-auto mt-2 max-w-3xl rounded-lg border border-warning bg-warning-soft p-3 text-left text-warning">
              {copy.status.unavailable}
            </p>
          </Disclosure>
        </div>
        {/* Step 11: the lamp switch, in the header's top corner on wide screens, under the status line otherwise. */}
        <div className="relative z-[2] mt-2 flex justify-center lg:absolute lg:right-0 lg:top-0 lg:mt-0">
          <LampSwitch />
        </div>
        {desk && <ReadingDesk lamp={lamp} />}
      </header>

      {/* Step 12b Q3: mounted once the record has loaded; a banner that is already there then (a returning visit with
          the example) is simply shown, without the entrance that would push the page down. Showing or clearing the
          example later still animates. */}
      {store.load !== 'loading' && (
        <Disclosure open={fictional} appear={false}>
          {fictional && <FictionalBanner onClear={clearExample} added={() => addedToExample(ledger.current()).map((person) => person.name)} />}
        </Disclosure>
      )}

      <main>
        <Disclosure open={view !== 'reader' && store.load === 'broken' && store.brokenJson !== null}>
          {store.brokenJson !== null && <BrokenRecordPanel json={store.brokenJson} onStartOver={startOverNow} />}
        </Disclosure>
        {/* N3: My family stays mounted while another view is shown, so a half-filled form survives. Your data has its
            own boundary (G3): saving a backup keeps working even if the view above it fails. */}
        {!recordViews && (
          <div hidden={view !== 'family'}>
            <ViewBoundary>
              <FamilyPage
                record={store.record}
                fresh={fresh}
                message={message}
                onApply={apply}
                onShowExample={showExample}
                onReadCertificate={() => go('reader')}
                request={panelRequest}
              />
            </ViewBoundary>
            <ViewBoundary>
              <DataPanel
                record={store.record}
                latest={() => ledger.current()}
                onImport={(imported) => replaceRecord(imported, copy.data.imported)}
                onDeleteEverything={deleteAll}
              />
            </ViewBoundary>
          </div>
        )}
        {view === 'tree' && !recordViews && (
          <ViewBoundary key="tree" onError={treeView.retry}>
            <Suspense fallback={<ViewLoading text={treeCopy.viewLoading} />}>
              <FamilyTreeView
                family={family}
                highlight={highlight}
                message={message}
                fresh={fresh}
                reveal={reveal}
                onStopHighlighting={clearHighlight}
                onBackToQuestions={() => back('questions')}
                onGoToFamily={() => go('family')}
                onOpenRecord={() => openRecord('tree')}
                onOpenFinding={openFinding}
                group={treeGroup}
                onGroupChange={(group) => {
                  // S3: a colour clears the highlight (and a highlight clears the colour, in showInTree).
                  if (group !== null && highlight !== null) clearHighlight();
                  setTreeGroup(group);
                }}
                onEditInFamily={(personId) => openInFamily({ panel: 'edit-person', personId })}
                onApply={apply}
              />
            </Suspense>
          </ViewBoundary>
        )}
        {view === 'questions' && !recordViews && (
          <ViewBoundary key="questions">
            <QuestionsPage
              family={family}
              onGoToFamily={() => go('family')}
              onShowInTree={showInTree}
              onOpenRecord={() => openRecord('questions')}
              onOpenLetters={openLetters}
              onFindingAddress={(ruleId) => {
                // A "When to ask" link: its own entry, written like every other (Q2).
                if (window.location.hash !== `#finding-${ruleId}`) address('push', { view: 'questions' }, `#finding-${ruleId}`);
              }}
            />
          </ViewBoundary>
        )}
        {view === 'elders' && !recordViews && (
          <ViewBoundary key="elders" onError={eldersView.retry}>
            <Suspense fallback={<ViewLoading text={treeCopy.viewLoading} />}>
              <ElderQuestionsView family={family} onGoToFamily={() => go('family')} onWriteAnswer={openInFamily} />
            </Suspense>
          </ViewBoundary>
        )}
        {view === 'letters' && !recordViews && (
          <ViewBoundary key="letters" onError={lettersView.retry}>
            <Suspense fallback={<ViewLoading text={treeCopy.viewLoading} />}>
              <LettersView record={store.record} onBack={() => back('questions')} />
            </Suspense>
          </ViewBoundary>
        )}
        {view === 'record' && !recordViews && (
          <ViewBoundary key="record" onError={recordView.retry}>
            <Suspense fallback={<ViewLoading text={treeCopy.viewLoading} />}>
              <FamilyRecordPage
                record={store.record}
                onBack={() => back(recordReturn)}
                backLabel={recordReturn === 'questions' ? treeCopy.tree.backToQuestions : treeCopy.record.back}
              />
            </Suspense>
          </ViewBoundary>
        )}
        {readerMounted && (
          <div hidden={view !== 'reader'}>
            <ViewBoundary
              key={readerKey}
              onError={() => {
                readerFailed.current = true;
                readerView.retry();
              }}
            >
              <Suspense fallback={<ViewLoading text={treeCopy.readerLoading} reader />}>
                <ReaderView
                  sample={deskSample}
                  record={store.record}
                  canSave={ready}
                  onSave={saveCertificate}
                  onStartMe={startWithMe}
                  onActivity={(activity) => setReaderActivity(activity === 'ready' && latest.current.view === 'reader' ? 'idle' : activity)}
                  onUnsaved={setReaderUnsaved}
                  shown={view === 'reader'}
                />
              </Suspense>
            </ViewBoundary>
          </div>
        )}
      </main>
    </div>
  );
}
