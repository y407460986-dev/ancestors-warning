import type { ConditionGroup } from '../core/insights';
import { familyInsightsCopy as copy } from '../content/family-insights';

/** The colour of each group: CSS variables in src/index.css (full class names, so Tailwind finds them). */
export const GROUP_MARK: Readonly<Record<ConditionGroup, string>> = {
  heart: 'bg-group-heart',
  cancer: 'bg-group-cancer',
  diabetes: 'bg-group-diabetes',
  'not-inherited': 'bg-group-not-inherited',
  other: 'bg-group-other',
};

export const GROUP_BORDER: Readonly<Record<ConditionGroup, string>> = {
  heart: 'border-group-heart',
  cancer: 'border-group-cancer',
  diabetes: 'border-group-diabetes',
  'not-inherited': 'border-group-not-inherited',
  other: 'border-group-other',
};

/** A small square in the group's colour. Decorative: the label next to it always says the group. */
export function GroupMark({ group, className = '' }: { group: ConditionGroup; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`motion-colors inline-block h-3 w-3 shrink-0 rounded-sm border border-card ${GROUP_MARK[group]} ${className}`}
    />
  );
}

/**
 * U5: one chip on a tree card, a colour mark plus the group's label, so colour is never the only signal. On a faded
 * card (another group is chosen) only the colour fades; the label keeps its contrast.
 */
export function GroupChip({ group, muted = false }: { group: ConditionGroup; muted?: boolean }) {
  return (
    <span
      className={
        'motion-colors flex w-full items-start gap-1.5 rounded border px-1.5 py-0.5 text-xs leading-4 ' +
        (muted ? 'border-rule' : GROUP_BORDER[group])
      }
    >
      <GroupMark group={group} className={muted ? 'mt-0.5 opacity-40' : 'mt-0.5'} />
      <span className="min-w-0 break-words">{copy.groups.label(group)}</span>
    </span>
  );
}
