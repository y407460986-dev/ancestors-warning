import { useEffect, useMemo, useRef, useState } from 'react';
import type { Family, Person, PersonId } from '../core/graph';
import { layoutTree } from '../core/tree';
import { familyRecordCopy as copy } from '../content/family-record';
import { familyTreeCopy as treeCopy } from '../content/family-tree';
import { PersonDetails } from './PersonDetails';
import { TreePersonButton } from './TreePersonButton';
import { hasMe, kinshipLabelFor, yearsText } from './family-view';
import { treeGeometry } from './tree-geometry';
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
}

/** U2 and U3: the family tree drawn with HTML buttons over an SVG of connector lines. */
export function FamilyTreeView({ family, highlight, onStopHighlighting, onGoToFamily, onOpenRecord }: FamilyTreeViewProps) {
  const layout = useMemo(() => layoutTree(family), [family]);
  const geometry = useMemo(() => treeGeometry(layout), [layout]);
  const [selectedId, setSelectedId] = useState<PersonId | null>(null);
  const [focusDetails, setFocusDetails] = useState(0);
  const buttons = useRef(new Map<PersonId, HTMLButtonElement>());
  const detailsHeading = useRef<HTMLHeadingElement>(null);
  const banner = useRef<HTMLDivElement>(null);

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
          {layout.rows.flat().map((id) => {
            const box = geometry.boxes.get(id);
            if (box === undefined) return null;
            return (
              <TreePersonButton
                key={id}
                person={personOf(id)}
                label={kinshipLabelFor(family, meId, id)}
                box={box}
                isMe={id === meId}
                highlighted={marked.has(id)}
                selected={selectedId === id}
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
