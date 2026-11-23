import type { Person } from '../core/graph';
import type { ConditionGroup } from '../core/insights';
import { familyTreeCopy as treeCopy } from '../content/family-tree';
import { GROUP_MARK, GroupChip } from './GroupChip';
import { yearsText } from './family-view';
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
  /** The person's illness groups (`personGroups`), one chip each. */
  groups: readonly ConditionGroup[];
  groupState: GroupState;
  onSelect: (button: HTMLButtonElement) => void;
  buttonRef: (element: HTMLButtonElement | null) => void;
}

/**
 * One person in the tree (U2). The visible text is the accessible name, so it holds the name and the kinship label
 * (and the illness groups, and "Behind this question" when highlighted). Long text is clamped; every card of a tree
 * has the same size so the connectors meet them (Step 07 D4), and that size grows to fit the chips (Step 08 D3).
 */
export function TreePersonButton({
  person,
  label,
  box,
  height,
  isMe,
  highlighted,
  selected,
  groups,
  groupState,
  onSelect,
  buttonRef,
}: TreePersonButtonProps) {
  const shown = person.conditions.slice(0, 2);
  const more = person.conditions.length - shown.length;
  const faded = groupState.kind === 'faded';
  const className =
    'absolute z-10 flex flex-col items-start gap-0.5 overflow-hidden rounded-lg p-2 text-left hover:border-ink ' +
    // Faded cards lose their card colour and shadow and use the soft ink (still about 7:1), never opacity (D5).
    (selected ? 'bg-ghost-soft ' : faded ? 'bg-page ' : 'bg-card ') +
    (faded ? 'text-ink-soft shadow-none ' : groupState.kind === 'chosen' ? 'text-ink shadow-lg ' : 'text-ink shadow-sm ') +
    (isMe ? 'border-4 border-ink ' : 'border-2 border-rule ') +
    (person.placeholder === true ? 'border-dashed ' : '') +
    // A placeholder is not known to have died, so only a recorded person who died gets the ghost accent (D5).
    (person.living || person.placeholder === true ? '' : 'border-l-8 border-l-ghost fade-in-photo ') +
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
      }}
      aria-pressed={selected}
      onClick={(event) => onSelect(event.currentTarget)}
    >
      {groupState.kind === 'chosen' && (
        // A band in the group's colour along the top edge: an overlay, so the card keeps its size.
        <span aria-hidden="true" className={`pointer-events-none absolute inset-x-0 top-0 h-1.5 ${GROUP_MARK[groupState.group]}`} />
      )}
      <span className={'w-full font-display text-base leading-snug break-words line-clamp-2 ' + (isMe ? 'font-bold' : 'font-semibold')}>
        {person.name}
      </span>{' '}
      <span className={'w-full text-sm leading-5 italic line-clamp-2 ' + (faded ? '' : 'text-ink-soft')}>{label}</span>{' '}
      <span className={'block w-full truncate text-sm leading-5 ' + (faded ? '' : 'text-ink-soft')}>{yearsText(person)}</span>
      {shown.map((condition) => (
        <span key={condition.id} className="block w-full truncate text-sm leading-5">
          {' '}
          {condition.originalText}
        </span>
      ))}
      {more > 0 && (
        <span className={'block text-sm leading-5 ' + (faded ? '' : 'text-ink-soft')}>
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
        <span className={'mt-auto block text-sm leading-5 italic ' + (faded ? '' : 'text-ink-soft')}>
          {' '}
          {treeCopy.tree.notRecorded}
        </span>
      )}
      {highlighted && (
        <span className={(person.placeholder === true ? '' : 'mt-auto ') + 'block text-sm leading-5 font-semibold text-warning'}>
          {' '}
          {treeCopy.tree.behind}
        </span>
      )}
    </button>
  );
}
