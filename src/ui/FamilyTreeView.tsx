import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { Family, Person, PersonId } from '../core/graph';
import { CONDITION_GROUPS, personGroups } from '../core/insights';
import type { ConditionGroup } from '../core/insights';
import { evaluateRules } from '../core/rules';
import { layoutTree } from '../core/tree';
import type { TreeLayout } from '../core/tree';
import { familyInsightsCopy as insightsCopy } from '../content/family-insights';
import { familyRecordCopy as copy } from '../content/family-record';
import { familyTreeCopy as treeCopy } from '../content/family-tree';
import { hauntingCopy } from '../content/haunting';
import type { ApplyChange } from './changes';
import { ConnectForm } from './ConnectForm';
import { GroupMark } from './GroupChip';
import { PersonDetails } from './PersonDetails';
import { TreePersonButton } from './TreePersonButton';
import type { GroupState } from './TreePersonButton';
import { hasMe, kinshipLabelFor, yearsText } from './family-view';
import type { TreeHighlight } from './highlight';
import { canBlackout, useBlackout, watchersOf } from './haunt';
import { ChangingText, Chevron, Disclosure, Fade, MOTION, scrollBehavior } from './motion';
import type { FreshMap } from './motion';
import { CARD, treeGeometry } from './tree-geometry';
import { groupSendsThread, sendsThread, threadRoutes } from './reading-room';
import { TreeThreads } from './reading-room/TreeThreads';
import { noticeClass, primaryButton, secondaryButton } from './ui-classes';

// Step 12b R2: the highlight is rebuilt from the shown family (src/ui/highlight.ts).
export type { TreeHighlight };

interface FamilyTreeViewProps {
  family: Family;
  highlight: TreeHighlight | null;
  /** Step 10 U2: a status line above the tree, such as "… was added to your family". */
  message: string | null;
  /** Step 10 U1: the people the latest commit added or changed; their cards develop once, in place. */
  fresh: FreshMap;
  /** Step 11: the dead people a saved certificate just recorded; the blackout reveals their faces once. */
  reveal: ReadonlySet<PersonId>;
  onStopHighlighting: () => void;
  /** Step 12 S3: the highlight banner's way back. */
  onBackToQuestions: () => void;
  onGoToFamily: () => void;
  onOpenRecord: () => void;
  /** Step 11: opens Questions for your doctor at one finding. */
  onOpenFinding: (ruleId: string) => void;
  /** Step 08 U5: the chosen colour group (kept in App, so that a nav pick clears it). */
  group: ConditionGroup | null;
  onGroupChange: (group: ConditionGroup | null) => void;
  /** Step 12 S3: My family opens with this person's edit form. */
  onEditInFamily: (personId: PersonId) => void;
  /** Step 12 S5: connecting someone who is not connected yet. */
  onApply: ApplyChange;
}

/** What the card height was measured for; a new layout, family or highlight measures again. */
interface Measured {
  layout: TreeLayout;
  family: Family;
  highlight: TreeHighlight | null;
  height: number;
}

const NO_IDS: ReadonlySet<PersonId> = new Set();

const toggleButton =
  'inline-flex min-h-11 items-center gap-2 rounded-md border-2 border-rule bg-card px-3 py-2 text-left text-ink ' +
  'hover:border-ink aria-[pressed=true]:border-ink aria-[pressed=true]:bg-ink aria-[pressed=true]:text-page';

/** U2, U3 and U5: the family tree drawn with HTML buttons over an SVG of connector lines, coloured by illness group. */
export function FamilyTreeView({
  family,
  highlight,
  message,
  fresh,
  reveal,
  onStopHighlighting,
  onBackToQuestions,
  onGoToFamily,
  onOpenRecord,
  onOpenFinding,
  group,
  onGroupChange,
  onEditInFamily,
  onApply,
}: FamilyTreeViewProps) {
  const layout = useMemo(() => layoutTree(family), [family]);
  const treeIds = useMemo(() => layout.rows.flat(), [layout]);
  const groupsOf = useMemo(() => {
    const map = new Map<PersonId, ConditionGroup[]>();
    for (const id of treeIds) map.set(id, personGroups(family.people[id] as Person));
    return map;
  }, [family, treeIds]);
  // Step 11: the faces that watch the candle are the relatives behind the questions (or the highlighted ones).
  const findings = useMemo(() => evaluateRules(family), [family]);
  const watchers = useMemo(() => watchersOf(findings, highlight?.ids ?? null), [findings, highlight]);
  // The blackout plays once for the people a certificate just recorded, at night, with motion and WebGL; otherwise
  // their cards simply develop (Step 10 U1). Decided once per reveal, so nothing replays.
  const blackoutIds = useMemo(
    () => (reveal.size > 0 && canBlackout() ? new Set([...reveal].filter((id) => Object.hasOwn(layout.position, id))) : NO_IDS),
    // decided when the reveal arrives, not again on later layouts
    [reveal],
  );
  useBlackout(blackoutIds.size > 0);
  const available = useMemo(
    () => CONDITION_GROUPS.filter((g) => treeIds.some((id) => groupsOf.get(id)?.includes(g) === true)),
    [groupsOf, treeIds],
  );

  // D3: cards grow to fit. A new layout, family or highlight renders the cards at their natural height first (in a
  // layout effect, before the browser paints), then every card gets the tallest height and the connectors follow.
  const [measured, setMeasured] = useState<Measured | null>(null);
  const cardHeight =
    measured !== null && measured.layout === layout && measured.family === family && measured.highlight === highlight
      ? measured.height
      : null;
  const geometry = useMemo(() => treeGeometry(layout, cardHeight ?? CARD.height), [layout, cardHeight]);

  const [selectedId, setSelectedId] = useState<PersonId | null>(null);
  const [focusDetails, setFocusDetails] = useState(0);
  const [connecting, setConnecting] = useState<{ id: PersonId; key: number } | null>(null);
  const [overflowing, setOverflowing] = useState(false);
  const buttons = useRef(new Map<PersonId, HTMLButtonElement>());
  const connectButtons = useRef(new Map<PersonId, HTMLButtonElement>());
  /** G2: only grows, so a connect form opened again (also while it closes) is always a new form. */
  const connectKey = useRef(0);
  const detailsHeading = useRef<HTMLHeadingElement>(null);
  const detailsPanel = useRef<HTMLDivElement>(null);
  const detailsWereOpen = useRef(false);
  const banner = useRef<HTMLDivElement>(null);
  const wall = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (cardHeight !== null) return;
    let tallest: number = CARD.height;
    for (const element of buttons.current.values()) tallest = Math.max(tallest, Math.ceil(element.offsetHeight));
    setMeasured({ layout, family, highlight, height: tallest });
  }, [cardHeight, layout, family, highlight]);

  // H5: the scroll hint only when the tree is wider than its window.
  useLayoutEffect(() => {
    const element = wall.current;
    if (element !== null) setOverflowing(element.scrollWidth > element.clientWidth + 1);
  }, [geometry]);

  // Text can wrap differently after the window or the text size changes, so measure again then: at most once per
  // frame (L). Cards and lines never animate their positions on a resize.
  useEffect(() => {
    let frame = 0;
    const again = () => {
      if (frame !== 0) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        setMeasured(null);
        const element = wall.current;
        if (element !== null) setOverflowing(element.scrollWidth > element.clientWidth + 1);
      });
    };
    window.addEventListener('resize', again);
    return () => {
      window.removeEventListener('resize', again);
      window.cancelAnimationFrame(frame);
    };
  }, []);

  // The details expand under the tree (D). Focus moves to their heading without a jump; the panel then scrolls into
  // view (M), after it has expanded the first time. A repeat cancels the pending scroll (G4).
  useEffect(() => {
    if (focusDetails === 0) return;
    detailsHeading.current?.focus({ preventScroll: true });
    const scroll = () => detailsPanel.current?.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() });
    if (detailsWereOpen.current) {
      scroll();
      return;
    }
    detailsWereOpen.current = true;
    const timer = window.setTimeout(scroll, MOTION.base);
    return () => window.clearTimeout(timer);
  }, [focusDetails]);

  // Arriving from "Show these relatives in the tree": the banner says what is marked.
  useEffect(() => {
    if (highlight !== null) banner.current?.focus({ preventScroll: true });
  }, [highlight]);

  // U2, Step 12 M6: the first fresh card is scrolled into place before its entrance starts: at once, inside the
  // update of the view transition (after the cards have their final height), so it develops where it is seen.
  const scrolledFor = useRef<FreshMap | null>(null);
  useLayoutEffect(() => {
    if (cardHeight === null || scrolledFor.current === fresh) return;
    scrolledFor.current = fresh;
    const first = [...fresh.keys()].find((id) => buttons.current.has(id));
    if (first !== undefined) buttons.current.get(first)?.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
  }, [fresh, cardHeight]);

  const messageLine = (
    <Disclosure open={message !== null}>
      {message !== null && (
        <p role="status" className={`mt-4 ${noticeClass}`}>
          <span key={message} className="motion-fade block">
            {message}
          </span>
        </p>
      )}
    </Disclosure>
  );

  if (!hasMe(family) || family.meId === null) {
    return (
      <section aria-labelledby="tree-heading" className="mx-auto mt-8 max-w-4xl text-left">
        <h2 id="tree-heading" className="font-display text-2xl sm:text-3xl">
          {treeCopy.tree.heading}
        </h2>
        {messageLine}
        <p className="mt-4">{treeCopy.tree.noMe}</p>
        <button type="button" className={`mt-3 ${primaryButton}`} onClick={onGoToFamily}>
          {treeCopy.tree.goToFamily}
        </button>
      </section>
    );
  }

  const meId = family.meId;
  const marked = new Set(highlight?.ids ?? []);
  const personOf = (id: PersonId) => family.people[id] as Person;
  const selected = selectedId !== null && Object.hasOwn(layout.position, selectedId) ? personOf(selectedId) : null;
  const chosen = group !== null && available.includes(group) ? group : null;
  const chosenCount = chosen === null ? 0 : treeIds.filter((id) => groupsOf.get(id)?.includes(chosen) === true).length;
  // Step 13 T: threads to me from the relatives of a chosen group that can come down a family (T5), or from the
  // relatives behind a highlighted question (none for R0: reassurance does not stare, Step 12 P5).
  const threadGroup = chosen !== null && groupSendsThread(chosen) ? chosen : null;
  // Review fix: only for an illness in the group that is not marked "not a family risk" (T5).
  const threadFrom: PersonId[] =
    highlight !== null
      ? highlight.ruleId === 'R0'
        ? []
        : highlight.ids
      : threadGroup !== null
        ? treeIds.filter((id) => sendsThread(personOf(id), threadGroup))
        : [];
  // The threads that reach me; my ring is lit only when one does (T2).
  const routes = threadFrom.length === 0 ? [] : threadRoutes(geometry, threadFrom, meId);
  const threadColour = highlight !== null ? 'var(--ghost)' : threadGroup !== null ? `var(--group-${threadGroup})` : 'transparent';
  const threadKey = highlight !== null ? `q-${highlight.ruleId}` : threadGroup !== null ? `g-${threadGroup}` : 'none';
  const groupStateOf = (id: PersonId): GroupState =>
    chosen === null ? { kind: 'none' } : groupsOf.get(id)?.includes(chosen) === true ? { kind: 'chosen', group: chosen } : { kind: 'faded' };

  function closeDetails() {
    if (selected === null) return;
    const id = selected.id;
    detailsWereOpen.current = false;
    setSelectedId(null);
    buttons.current.get(id)?.focus();
  }

  function closeConnect() {
    if (connecting === null) return;
    connectButtons.current.get(connecting.id)?.focus({ preventScroll: true });
    setConnecting(null);
  }

  return (
    <section aria-labelledby="tree-heading" className="mx-auto mt-8 max-w-6xl text-left">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="tree-heading" className="font-display text-2xl sm:text-3xl">
            {treeCopy.tree.heading}
          </h2>
          <p className="mt-2 max-w-3xl text-ink-soft">{treeCopy.tree.intro}</p>
        </div>
        <button type="button" className={secondaryButton} onClick={onOpenRecord}>
          {treeCopy.tree.openRecord}
        </button>
      </div>

      {messageLine}

      <Disclosure open={highlight !== null}>
        {highlight !== null && (
          <div ref={banner} tabIndex={-1} className="mt-4 rounded-lg border-2 border-warning bg-card p-4">
            <p className="font-semibold text-warning">{treeCopy.tree.highlightIntro}</p>
            <p className="mt-1 text-lg font-semibold">{highlight.question}</p>
            <p className="mt-2 text-sm">{copy.notAdvice}</p>
            <p className="text-sm text-ink-soft">{copy.reassurance}</p>
            <div className="mt-3 flex flex-wrap gap-3">
              <button type="button" className={secondaryButton} onClick={onBackToQuestions}>
                {treeCopy.tree.backToQuestions}
              </button>
              <button type="button" className={secondaryButton} onClick={onStopHighlighting}>
                {treeCopy.tree.stopHighlighting}
              </button>
            </div>
          </div>
        )}
      </Disclosure>

      {available.length > 0 && (
        <section aria-labelledby="tree-groups-heading" className="mt-4">
          <h3 id="tree-groups-heading" className="font-display text-xl">
            {insightsCopy.groups.heading}
          </h3>
          <p id="tree-groups-hint" className="mt-1 text-sm text-ink-soft">
            {insightsCopy.groups.legendLabel}
          </p>
          <div role="group" aria-labelledby="tree-groups-heading" aria-describedby="tree-groups-hint" className="mt-2 flex flex-wrap gap-2">
            {/* B4: the first chip shows everyone, and is pressed while no group is chosen. */}
            <button type="button" className={toggleButton} aria-pressed={chosen === null} onClick={() => onGroupChange(null)}>
              {insightsCopy.groups.showEveryone}
            </button>
            {available.map((g) => (
              <button
                key={g}
                type="button"
                className={toggleButton}
                aria-pressed={chosen === g}
                onClick={() => onGroupChange(chosen === g ? null : g)}
              >
                <GroupMark group={g} />
                {insightsCopy.groups.label(g)}
              </button>
            ))}
          </div>
          <p role="status" aria-live="polite" className="mt-2 min-h-6 text-sm font-semibold">
            {/* M7: the status fades out instead of vanishing when the filter is cleared. */}
            <Fade show={chosen !== null}>
              <ChangingText text={chosen === null ? '' : insightsCopy.groups.status(chosenCount, chosen)} value={chosen === null ? undefined : chosenCount} />
            </Fade>
          </p>
        </section>
      )}

      {/* Step 11, Step 13 X1: each card says in words what its face says (E6); the drawings are named here. */}
      <p className="haunt mt-4 text-sm text-ink-soft">{hauntingCopy.tree.drawn}</p>

      {/* H5: only when the tree is wider than its window. */}
      {overflowing && <p className="motion-appear mt-4 text-sm text-ink-soft">{treeCopy.tree.regionHint}</p>}
      <div
        ref={wall}
        role="region"
        aria-label={treeCopy.tree.regionLabel}
        tabIndex={0}
        className="tree-wall mt-2 max-w-full overflow-x-auto rounded-lg border border-rule"
        data-threads={routes.length > 0 ? threadKey : undefined}
        style={{ '--thread': threadColour } as CSSProperties}
      >
        <div className="relative mx-auto" style={{ width: geometry.width, height: geometry.height }}>
          <svg
            aria-hidden="true"
            focusable="false"
            className="tree-lines absolute inset-0 z-0 text-ink-soft"
            width={geometry.width}
            height={geometry.height}
            viewBox={`0 0 ${geometry.width} ${geometry.height}`}
          >
            {geometry.segments.map((s, i) => (
              <line key={i} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke="currentColor" strokeWidth={2} strokeLinecap="square" />
            ))}
            {/* A new choice draws its threads again (a new key); a change of the family only moves them: they stay mounted
                while the cards are measured again (review fix: unmounted for that render, they started over). */}
            <TreeThreads key={threadKey} geometry={geometry} routes={routes} colour={threadColour} />
          </svg>
          {treeIds.map((id) => {
            const box = geometry.boxes.get(id);
            if (box === undefined) return null;
            return (
              <TreePersonButton
                key={id}
                person={personOf(id)}
                label={kinshipLabelFor(family, meId, id)}
                box={box}
                height={cardHeight}
                isMe={id === meId}
                highlighted={marked.has(id)}
                selected={selectedId === id}
                watching={watchers.has(id)}
                reveal={blackoutIds.has(id)}
                fresh={blackoutIds.has(id) ? undefined : fresh.get(id)}
                groups={groupsOf.get(id) ?? []}
                groupState={groupStateOf(id)}
                buttonRef={(element) => {
                  if (element === null) buttons.current.delete(id);
                  else buttons.current.set(id, element);
                }}
                onSelect={() => {
                  // B4: pressing the selected card again closes its details.
                  if (selectedId === id) {
                    detailsWereOpen.current = false;
                    setSelectedId(null);
                    return;
                  }
                  setSelectedId(id);
                  setFocusDetails((count) => count + 1);
                }}
              />
            );
          })}
        </div>
      </div>

      <Disclosure open={selected !== null} onEscape={closeDetails}>
        {selected !== null && (
          <div ref={detailsPanel} className="scroll-mb-4">
            <PersonDetails
              key={selected.id}
              person={selected}
              label={kinshipLabelFor(family, meId, selected.id)}
              findings={findings.filter((finding) => finding.relatives.some((relative) => relative.personId === selected.id))}
              onOpenFinding={onOpenFinding}
              onEdit={() => onEditInFamily(selected.id)}
              headingRef={detailsHeading}
              onClose={closeDetails}
            />
          </div>
        )}
      </Disclosure>

      {layout.others.length > 0 && (
        <section aria-labelledby="tree-others-heading" className="mt-8">
          <h3 id="tree-others-heading" className="font-display text-xl">
            {treeCopy.tree.othersHeading}
          </h3>
          <p className="mt-1 text-ink-soft">{copy.notConnected}</p>
          <ul className="mt-2 space-y-3">
            {layout.others.map((id) => {
              const open = connecting?.id === id;
              const panelId = `tree-connect-${id.replace(/[^\w-]/g, '_')}`;
              return (
                <li key={id}>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-display text-lg">{personOf(id).name}</span>
                    <span className="text-ink-soft">{yearsText(personOf(id))}</span>
                    {/* S5: connect them here. */}
                    <button
                      ref={(element) => {
                        if (element === null) connectButtons.current.delete(id);
                        else connectButtons.current.set(id, element);
                      }}
                      type="button"
                      className={secondaryButton}
                      aria-expanded={open}
                      aria-controls={panelId}
                      onClick={() => (open ? closeConnect() : setConnecting({ id, key: ++connectKey.current }))}
                    >
                      {copy.people.connect}
                      <Chevron />
                    </button>
                  </div>
                  <Disclosure open={open} id={panelId} onEscape={closeConnect}>
                    {open && connecting !== null && (
                      <ConnectForm
                        key={connecting.key}
                        idPrefix={panelId}
                        family={family}
                        person={personOf(id)}
                        onApply={onApply}
                        onDone={closeConnect}
                      />
                    )}
                  </Disclosure>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </section>
  );
}
