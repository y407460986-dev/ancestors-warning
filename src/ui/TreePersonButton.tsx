import type { Person } from '../core/graph';
import { familyTreeCopy as treeCopy } from '../content/family-tree';
import { yearsText } from './family-view';
import { CARD } from './tree-geometry';
import type { TreeBox } from './tree-geometry';

interface TreePersonButtonProps {
  person: Person;
  label: string;
  box: TreeBox;
  isMe: boolean;
  highlighted: boolean;
  selected: boolean;
  onSelect: (button: HTMLButtonElement) => void;
  buttonRef: (element: HTMLButtonElement | null) => void;
}

/**
 * One person in the tree (U2). The visible text is the accessible name, so it holds the name and the kinship label
 * (and "Behind this question" when highlighted). Text is clamped so every card has the same size (design.md D4).
 */
export function TreePersonButton({ person, label, box, isMe, highlighted, selected, onSelect, buttonRef }: TreePersonButtonProps) {
  const shown = person.conditions.slice(0, 2);
  const more = person.conditions.length - shown.length;
  const className =
    'absolute z-10 flex flex-col items-start gap-0.5 overflow-hidden rounded-lg bg-card p-2 text-left text-ink ' +
    'shadow-sm hover:border-ink ' +
    (isMe ? 'border-4 border-ink ' : 'border-2 border-rule ') +
    (person.placeholder === true ? 'border-dashed ' : '') +
    // A placeholder is not known to have died, so only a recorded person who died gets the ghost accent (D5).
    (person.living || person.placeholder === true ? '' : 'border-l-8 border-l-ghost fade-in-photo ') +
    (highlighted ? 'ring-4 ring-warning ring-offset-2 ring-offset-page ' : '') +
    (selected ? 'bg-ghost-soft ' : '');

  return (
    <button
      ref={buttonRef}
      type="button"
      className={className}
      style={{ left: box.left, top: box.top, width: CARD.width, height: CARD.height }}
      aria-pressed={selected}
      onClick={(event) => onSelect(event.currentTarget)}
    >
      <span className={'w-full font-display text-base leading-snug break-words line-clamp-2 ' + (isMe ? 'font-bold' : 'font-semibold')}>
        {person.name}
      </span>{' '}
      <span className="w-full text-sm leading-5 italic text-ink-soft line-clamp-2">{label}</span>{' '}
      <span className="block w-full truncate text-sm leading-5 text-ink-soft">{yearsText(person)}</span>
      {shown.map((condition) => (
        <span key={condition.id} className="block w-full truncate text-sm leading-5">
          {' '}
          {condition.originalText}
        </span>
      ))}
      {more > 0 && (
        <span className="block text-sm leading-5 text-ink-soft">
          {' '}
          {treeCopy.tree.moreConditions(more)}
        </span>
      )}
      {person.placeholder === true && (
        <span className="mt-auto block text-sm leading-5 italic text-ink-soft">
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
