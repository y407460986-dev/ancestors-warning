// Step 12 N5: a failed submit scrolls to and focuses the first invalid field of its form.
import { scrollBehavior } from './motion';

export function focusFirstInvalid(container: HTMLElement | null | undefined): void {
  const target = container?.querySelector<HTMLElement>('[aria-invalid="true"]');
  if (target === null || target === undefined) return;
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: 'center', behavior: scrollBehavior() });
}
