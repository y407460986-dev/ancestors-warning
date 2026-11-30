// Shared Tailwind class strings of the family screens, matching the Step 05 reader (44 px touch targets).

// Step 11 F: buttons and labels use the body font; the display font is only for headings and people's names.
export const primaryButton =
  'inline-flex min-h-11 items-center justify-center rounded-md border-2 border-ink bg-ink px-4 py-2 ' +
  'text-base text-page hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50';

export const secondaryButton =
  'inline-flex min-h-11 items-center justify-center rounded-md border border-rule bg-card px-4 py-2 text-ink ' +
  'hover:border-ink disabled:cursor-not-allowed disabled:opacity-50';

export const dangerButton =
  'inline-flex min-h-11 items-center justify-center rounded-md border-2 border-warning bg-card px-4 py-2 ' +
  'text-warning hover:bg-warning-soft disabled:cursor-not-allowed disabled:opacity-50';

export const inputClass =
  'mt-1 block min-h-11 w-full rounded-md border border-rule bg-page px-3 py-2 text-base text-ink';

export const labelClass = 'block text-base';

export const hintClass = 'mt-1 text-sm text-ink-soft';

export const errorTextClass = 'mt-1 text-sm font-semibold text-warning';

export const cardClass = 'rounded-lg border border-rule bg-card p-4';

export const alertClass = 'rounded-lg border border-warning bg-warning-soft p-4 text-warning';

export const noticeClass = 'rounded-md border border-ghost bg-ghost-soft px-3 py-2';
