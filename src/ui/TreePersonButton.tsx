import type { CSSProperties } from 'react';
import type { Person } from '../core/graph';
import type { ConditionGroup } from '../core/insights';
import { familyTreeCopy as treeCopy } from '../content/family-tree';
import { hauntingCopy } from '../content/haunting';
import { GROUP_MARK, GroupChip } from './GroupChip';
import { yearsText } from './family-view';
import { Portrait } from './haunt';
import { transitionName } from './motion';
import type { FreshKind } from './motion';
import { CARD } from './tree-geometry';
import type { TreeBox } from './tree-geometry';

/** Step 08 U5: how a card looks while a colour group is chosen. */
export type GroupState = { kind: 'none' } | { kind: 'chosen'; group: ConditionGroup } | { kind: 'faded' };

interface TreePersonButtonProps {
  person: Person;
  label: string;
  box: TreeBox;
  /** One height for every card of the tree, or null while the tree measures how tall its cards need to be. */
  height: number | null;
  isMe: boolean;
  highlighted: boolean;
  selected: boolean;
  /** Step 11: this person's record is part of a question for the doctor, so the face watches the candle. */
  watching: boolean;
  /** Step 11: the blackout turns this new portrait from a cloth into the face (and the card does not develop). */
  reveal?: boolean;
  /** Step 10 U1: set when the latest commit added or changed this person; the card plays it once, on mount. */
  fresh?: FreshKind;
  /** The person's illness groups (`personGroups`), one chip each. */
  groups: readonly ConditionGroup[];
  groupState: GroupState;
  onSelect: (button: HTMLButtonElement) => void;
  buttonRef: (element: HTMLButtonElement | null) => void;
}

/**
 * One person in the tree (U2): a portrait on the left and the text on the right, straight on the dark wall
 * (Step 11). The visible text is the accessible name, so it holds the name and the kinship label (and the illness
 * groups, "Behind this question" when highlighted, and "Part of a question for your doctor" for a watching face that
 * is not highlighted): everything the face says is also said in text (E6). Every card of a tree has the same size so
 * the connectors meet them (Step 07 D4), and that size grows to fit the chips (Step 08 D3).
 */
export function TreePersonButton({
  person,
  label,
  box,
  height,
  isMe,
  highlighted,
  selected,
  watching,
  reveal = false,
  fresh,
  groups,
  groupState,
  onSelect,
  buttonRef,
}: TreePersonButtonProps) {
  const shown = person.conditions.slice(0, 2);
  const more = person.conditions.length - shown.length;
  const faded = groupState.kind === 'faded';
  const bandGroup = groupState.kind === 'chosen' ? groupState.group : groups[0];
  const soft = faded ? '' : 'text-ink-soft';
  const className =
    'tree-card absolute z-10 flex items-start gap-3 rounded-lg p-2 text-left ' +
    // Faded cards use the soft ink (still about 7:1) and a dimmed portrait, never opacity on text (Step 08 D5).
    (faded ? 'text-ink-soft ' : 'text-ink ') +
    (highlighted ? 'ring-4 ring-warning ring-offset-2 ring-offset-page ' : '');

  return (
    <button
      ref={buttonRef}
      type="button"
      className={className}
      style={{
        left: box.left,
        top: box.top,
        width: CARD.width,
        ...(height === null ? { minHeight: CARD.height } : { height }),
        // Step 10 E: the card's own view-transition name, used only while a list change animates.
        ...({ '--vt-name': transitionName('tree', person.id) } as CSSProperties),
      }}
      data-fresh={fresh}
      data-highlighted={highlighted ? '' : undefined}
      data-me={isMe ? '' : undefined}
      aria-pressed={selected}
      onClick={(event) => onSelect(event.currentTarget)}
    >
      {/* A band in the chosen group's colour along the top edge: an overlay, so the card keeps its size. It grows
          from the left when the group is chosen and shrinks back when it is not (N). */}
      <span
        aria-hidden="true"
        data-on={groupState.kind === 'chosen' ? '' : undefined}
        className={`tree-band pointer-events-none absolute inset-x-0 top-0 h-1.5 ${bandGroup === undefined ? '' : GROUP_MARK[bandGroup]}`}
      />
      <Portrait person={person} watching={watching} size="tree" dimmed={faded} reveal={reveal} />
      <span className={'flex min-w-0 flex-1 flex-col items-start gap-0.5 self-stretch rounded-md px-1.5 py-1 ' + (selected ? 'bg-ghost-soft' : '')}>
        <span className="w-full font-display text-lg leading-snug break-words line-clamp-3">{person.name}</span>{' '}
        <span className={'w-full text-sm leading-5 italic line-clamp-2 ' + soft}>{label}</span>{' '}
        <span className={'block w-full text-sm leading-5 ' + soft}>{yearsText(person)}</span>
        {shown.map((condition) => (
          <span key={condition.id} className="block w-full truncate text-sm leading-5">
            {' '}
            {condition.originalText}
          </span>
        ))}
        {more > 0 && (
          <span className={'block text-sm leading-5 ' + soft}>
            {' '}
            {treeCopy.tree.moreConditions(more)}
          </span>
        )}
        {groups.length > 0 && (
          <span className="mt-1 flex w-full flex-col gap-1">
            {groups.map((group) => (
              <span key={group} className="flex w-full">
                {' '}
                <GroupChip group={group} muted={faded} />
              </span>
            ))}
          </span>
        )}
        {person.placeholder === true && (
          <span className={'mt-auto block text-sm leading-5 italic ' + soft}>
            {' '}
            {treeCopy.tree.notRecorded}
          </span>
        )}
        {highlighted ? (
          <span className={(person.placeholder === true ? '' : 'mt-auto ') + 'block text-sm leading-5 font-semibold text-warning'}>
            {' '}
            {treeCopy.tree.behind}
          </span>
        ) : (
          watching && (
            <span className={(person.placeholder === true ? '' : 'mt-auto ') + 'block text-sm leading-5 italic text-ghost'}>
              {' '}
              {hauntingCopy.card.watching}
            </span>
          )
        )}
      </span>
    </button>
  );
}
