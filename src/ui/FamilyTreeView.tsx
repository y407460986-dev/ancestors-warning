import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Family, Person, PersonId } from '../core/graph';
import { CONDITION_GROUPS, personGroups } from '../core/insights';
import type { ConditionGroup } from '../core/insights';
import { layoutTree } from '../core/tree';
import type { TreeLayout } from '../core/tree';
import { familyInsightsCopy as insightsCopy } from '../content/family-insights';
import { familyRecordCopy as copy } from '../content/family-record';
import { familyTreeCopy as treeCopy } from '../content/family-tree';
import { GroupMark } from './GroupChip';
import { PersonDetails } from './PersonDetails';
import { TreePersonButton } from './TreePersonButton';
import type { GroupState } from './TreePersonButton';
import { hasMe, kinshipLabelFor, yearsText } from './family-view';
import { CARD, treeGeometry } from './tree-geometry';
import { primaryButton, secondaryButton } from './ui-classes';

/** The relatives behind one question, marked in the tree (U3). */
export interface TreeHighlight {
  question: string;
  ids: PersonId[];
}

interface FamilyTreeViewProps {
  family: Family;
  highlight: TreeHighlight | null;
  onStopHighlighting: () => void;
  onGoToFamily: () => void;
  onOpenRecord: () => void;
  /** Step 08 U5: the chosen colour group (kept in App, so that a nav pick clears it). */
  group: ConditionGroup | null;
  onGroupChange: (group: ConditionGroup | null) => void;
}

/** What the card height was measured for; a new layout, family or highlight measures again. */
interface Measured {
  layout: TreeLayout;
  family: Family;
  highlight: TreeHighlight | null;
  height: number;
}

const toggleButton =
  'inline-flex min-h-11 items-center gap-2 rounded-md border-2 border-rule bg-card px-3 py-2 text-left text-ink ' +
  'hover:border-ink aria-[pressed=true]:border-ink aria-[pressed=true]:bg-ink aria-[pressed=true]:text-page';

/** U2, U3 and U5: the family tree drawn with HTML buttons over an SVG of connector lines, coloured by illness group. */
export function FamilyTreeView({
  family,
  highlight,
  onStopHighlighting,
  onGoToFamily,
  onOpenRecord,
  group,
  onGroupChange,
}: FamilyTreeViewProps) {
  const layout = useMemo(() => layoutTree(family), [family]);
  const treeIds = useMemo(() => layout.rows.flat(), [layout]);
  const groupsOf = useMemo(() => {
    const map = new Map<PersonId, ConditionGroup[]>();
    for (const id of treeIds) map.set(id, personGroups(family.people[id] as Person));
    return map;
  }, [family, treeIds]);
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
  const buttons = useRef(new Map<PersonId, HTMLButtonElement>());
  const detailsHeading = useRef<HTMLHeadingElement>(null);
  const banner = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (cardHeight !== null) return;
    let tallest: number = CARD.height;
    for (const element of buttons.current.values()) tallest = Math.max(tallest, Math.ceil(element.offsetHeight));
    setMeasured({ layout, family, highlight, height: tallest });
  }, [cardHeight, layout, family, highlight]);

  // Text can wrap differently after the window or the text size changes, so measure again then.
  useEffect(() => {
    const again = () => setMeasured(null);
    window.addEventListener('resize', again);
    return () => window.removeEventListener('resize', again);
  }, []);

  useEffect(() => {
    if (focusDetails > 0) detailsHeading.current?.focus();
  }, [focusDetails]);

  // Arriving from "Show these relatives in the tree": the banner says what is marked.
  useEffect(() => {
    if (highlight !== null) banner.current?.focus();
  }, [highlight]);

  if (!hasMe(family) || family.meId === null) {
    return (
      <section aria-labelledby="tree-heading" className="mx-auto mt-8 max-w-4xl text-left">
        <h2 id="tree-heading" className="font-display text-2xl sm:text-3xl">
          {treeCopy.tree.heading}
        </h2>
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
  const groupStateOf = (id: PersonId): GroupState =>
    chosen === null ? { kind: 'none' } : groupsOf.get(id)?.includes(chosen) === true ? { kind: 'chosen', group: chosen } : { kind: 'faded' };

  return (
    <section aria-labelledby="tree-heading" className="mx-auto mt-8 max-w-5xl text-left">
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

      {highlight !== null && (
        <div ref={banner} tabIndex={-1} className="mt-4 rounded-lg border-2 border-warning bg-card p-4">
          <p className="font-semibold text-warning">{treeCopy.tree.highlightIntro}</p>
          <p className="mt-1 font-display text-lg">{highlight.question}</p>
          <p className="mt-2 text-sm">{copy.notAdvice}</p>
          <p className="text-sm text-ink-soft">{copy.reassurance}</p>
          <button type="button" className={`mt-3 ${secondaryButton}`} onClick={onStopHighlighting}>
            {treeCopy.tree.stopHighlighting}
          </button>
        </div>
      )}

      {available.length > 0 && (
        <section aria-labelledby="tree-groups-heading" className="mt-4">
          <h3 id="tree-groups-heading" className="font-display text-xl">
            {insightsCopy.groups.heading}
          </h3>
          <p id="tree-groups-hint" className="mt-1 text-sm text-ink-soft">
            {insightsCopy.groups.legendLabel}
          </p>
          <div role="group" aria-labelledby="tree-groups-heading" aria-describedby="tree-groups-hint" className="mt-2 flex flex-wrap gap-2">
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
            <button type="button" className={secondaryButton} onClick={() => onGroupChange(null)}>
              {insightsCopy.groups.showEveryone}
            </button>
          </div>
          <p role="status" aria-live="polite" className="mt-2 min-h-6 text-sm font-semibold">
            {chosen === null ? '' : insightsCopy.groups.status(chosenCount, chosen)}
          </p>
        </section>
      )}

      <p className="mt-4 text-sm text-ink-soft sm:hidden">{treeCopy.tree.regionHint}</p>
      <div
        role="region"
        aria-label={treeCopy.tree.regionLabel}
        tabIndex={0}
        className="mt-2 max-w-full overflow-x-auto rounded-lg border border-rule bg-page"
      >
        <div className="relative mx-auto" style={{ width: geometry.width, height: geometry.height }}>
          <svg
            aria-hidden="true"
            focusable="false"
            className="absolute inset-0 z-0 text-ink-soft"
            width={geometry.width}
            height={geometry.height}
            viewBox={`0 0 ${geometry.width} ${geometry.height}`}
          >
            {geometry.segments.map((s, i) => (
              <line key={i} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke="currentColor" strokeWidth={2} strokeLinecap="square" />
            ))}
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
                groups={groupsOf.get(id) ?? []}
                groupState={groupStateOf(id)}
                buttonRef={(element) => {
                  if (element === null) buttons.current.delete(id);
                  else buttons.current.set(id, element);
                }}
                onSelect={() => {
                  setSelectedId(id);
                  setFocusDetails((count) => count + 1);
                }}
              />
            );
          })}
        </div>
      </div>

      {selected !== null && (
        <PersonDetails
          person={selected}
          label={kinshipLabelFor(family, meId, selected.id)}
          headingRef={detailsHeading}
          onClose={() => {
            const id = selected.id;
            setSelectedId(null);
            buttons.current.get(id)?.focus();
          }}
        />
      )}

      {layout.others.length > 0 && (
        <section aria-labelledby="tree-others-heading" className="mt-8">
          <h3 id="tree-others-heading" className="font-display text-xl">
            {treeCopy.tree.othersHeading}
          </h3>
          <p className="mt-1 text-ink-soft">{copy.notConnected}</p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            {layout.others.map((id) => (
              <li key={id}>
                <span className="font-semibold">{personOf(id).name}</span>
                <span className="text-ink-soft"> · {yearsText(personOf(id))}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}
