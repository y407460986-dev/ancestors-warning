// Pure helpers of the motion language (kickoff/acceptance/10-motion.md, R). No React, no DOM objects are created.
import { flushSync } from 'react-dom';
import type { Family, PersonId } from '../../core/graph';

/** `matchMedia('(prefers-reduced-motion: reduce)').matches`; false when matchMedia is missing or throws. */
export function prefersReducedMotion(): boolean {
  try {
    const matchMedia = (globalThis as { matchMedia?: unknown }).matchMedia;
    if (typeof matchMedia !== 'function') return false;
    const result = (matchMedia as (query: string) => { matches?: unknown }).call(globalThis, '(prefers-reduced-motion: reduce)');
    return result?.matches === true;
  } catch {
    return false;
  }
}

/** For programmatic scrolls: 'auto' (a jump) under reduced motion, else 'smooth'. */
export function scrollBehavior(): ScrollBehavior {
  return prefersReducedMotion() ? 'auto' : 'smooth';
}

export type NumberDirection = 'up' | 'down' | 'none';

/** Which way a shown number moved: 'none' for a first value, a non-finite value or no change. */
export function numberDirection(previous: number | null, next: number): NumberDirection {
  if (previous === null || !Number.isFinite(previous) || !Number.isFinite(next) || previous === next) return 'none';
  return next > previous ? 'up' : 'down';
}

export type PresenceState = 'open' | 'closing' | 'closed';
export type PresenceEvent = 'show' | 'hide' | 'exit-done';

/** The presence of an element that plays an exit before it unmounts. Reopening while closing keeps the element. */
export function nextPresence(state: PresenceState, event: PresenceEvent): PresenceState {
  switch (event) {
    case 'show':
      return 'open';
    case 'hide':
      return state === 'closed' ? 'closed' : 'closing';
    case 'exit-done':
      return state === 'closing' ? 'closed' : state;
    default:
      return state;
  }
}

export type ViewTransitionKind = 'tab' | 'push' | 'pop' | 'change';

/** A card that may keep its own view-transition name during a `change` (Step 11 P1). */
export interface ViewTransitionCard {
  getBoundingClientRect: () => { top: number; bottom: number };
  dataset: Record<string, string | undefined>;
}

export interface ViewTransitionDocument {
  startViewTransition?: (update: () => void) => { finished: Promise<unknown> };
  documentElement: { dataset: Record<string, string | undefined>; clientHeight?: number };
  hidden?: boolean;
  /** Missing in tests: then no card is marked. */
  querySelectorAll?: (selectors: string) => ArrayLike<ViewTransitionCard>;
}

/**
 * Step 11 P1: the indexes of the boxes that touch the view (`bottom > 0` and `top < viewHeight`), at most `max` of
 * them, those whose middle is nearest the middle of the view first (ties: lower index), returned in ascending order.
 * A view height that is not finite or not positive, or `max < 1`, gives `[]`.
 */
export function nearestInView(boxes: ReadonlyArray<{ top: number; bottom: number }>, viewHeight: number, max = 12): number[] {
  if (!Number.isFinite(viewHeight) || !(viewHeight > 0) || !(max >= 1)) return [];
  const middle = viewHeight / 2;
  const touching: Array<{ index: number; distance: number }> = [];
  boxes.forEach((box, index) => {
    if (box.bottom > 0 && box.top < viewHeight) touching.push({ index, distance: Math.abs((box.top + box.bottom) / 2 - middle) });
  });
  touching.sort((a, b) => a.distance - b.distance || a.index - b.index);
  return touching
    .slice(0, max)
    .map((entry) => entry.index)
    .sort((a, b) => a - b);
}

/** The cards that keep their own name during a `change`: `.person-card` and `.tree-card`. */
const CHANGE_CARDS = '.person-card, .tree-card';

/** Marks the cards `nearestInView` picks with `data-vt`, adding them to `marked`. Never throws. */
function markNearestCards(doc: ViewTransitionDocument, marked: Set<ViewTransitionCard>): void {
  try {
    if (typeof doc.querySelectorAll !== 'function') return;
    const cards = Array.from(doc.querySelectorAll(CHANGE_CARDS));
    const innerHeight = (globalThis as { innerHeight?: unknown }).innerHeight;
    const viewHeight = typeof innerHeight === 'number' ? innerHeight : (doc.documentElement.clientHeight ?? Number.NaN);
    const boxes = cards.map((card) => card.getBoundingClientRect());
    for (const index of nearestInView(boxes, viewHeight)) {
      const card = cards[index] as ViewTransitionCard;
      card.dataset.vt = '';
      marked.add(card);
    }
  } catch {
    // a card that cannot be measured simply cross-fades with the page
  }
}

/**
 * Runs `update` (every change of the view, scrolls included) as a view transition of `kind`. The browser calls the
 * callback after it has captured the old state, so code after this call runs before `update`. For `change`, the cards
 * nearest the middle of the view are marked with `data-vt` before the old state is captured and again after `update`,
 * so only they take their own `view-transition-name` (P1); the marks go when the transition settles.
 */
export function runViewTransition(
  update: () => void,
  kind: ViewTransitionKind,
  doc: ViewTransitionDocument | undefined = (globalThis as { document?: ViewTransitionDocument }).document,
): void {
  if (doc === undefined || doc === null || typeof doc.startViewTransition !== 'function' || doc.hidden === true) {
    update();
    return;
  }
  const dataset = doc.documentElement.dataset;
  dataset.motion = kind;
  const marked = new Set<ViewTransitionCard>();
  const clear = () => {
    if (dataset.motion === kind) delete dataset.motion;
    for (const card of marked) delete card.dataset.vt;
    marked.clear();
  };
  if (kind === 'change') markNearestCards(doc, marked);
  let started = false;
  let transition: { finished: Promise<unknown> };
  try {
    transition = doc.startViewTransition(() => {
      started = true;
      flushSync(update);
      if (kind === 'change') markNearestCards(doc, marked);
    });
  } catch {
    clear();
    if (!started) update();
    return;
  }
  Promise.resolve(transition?.finished).then(clear, clear);
}

/**
 * Calls each loader at most once while its promise is pending or fulfilled, and again after it rejects or throws.
 * The returned function never throws, never leaves a rejection unhandled and ignores unknown keys.
 */
export function createPrefetcher<K extends string>(loaders: Record<K, () => Promise<unknown>>): (key: K) => void {
  const started = new Set<string>();
  return (key: K) => {
    try {
      if (typeof key !== 'string' || !Object.hasOwn(loaders, key)) return;
      const loader = loaders[key];
      if (typeof loader !== 'function' || started.has(key)) return;
      started.add(key);
      let result: unknown;
      try {
        result = loader();
      } catch {
        started.delete(key);
        return;
      }
      Promise.resolve(result).then(
        () => undefined,
        () => {
          started.delete(key);
        },
      );
    } catch {
      // never throws
    }
  };
}

export type FreshKind = 'new-dead' | 'new-living' | 'changed';

/**
 * The people a commit added or changed, in the order of `Object.keys(after.people)`: a new person is 'new-living'
 * when living or a placeholder, else 'new-dead'; a person whose JSON differs is 'changed'.
 */
export function freshPeople(before: Family, after: Family): Array<{ id: PersonId; kind: FreshKind }> {
  const fresh: Array<{ id: PersonId; kind: FreshKind }> = [];
  for (const id of Object.keys(after.people)) {
    const person = after.people[id];
    if (person === undefined) continue;
    if (!Object.hasOwn(before.people, id)) {
      fresh.push({ id, kind: person.living === true || person.placeholder === true ? 'new-living' : 'new-dead' });
    } else if (JSON.stringify(before.people[id]) !== JSON.stringify(person)) {
      fresh.push({ id, kind: 'changed' });
    }
  }
  return fresh;
}

/** The fresh people of the latest commit, by id. */
export type FreshMap = ReadonlyMap<PersonId, FreshKind>;

export const NO_FRESH: FreshMap = new Map();

export function toFreshMap(fresh: ReadonlyArray<{ id: PersonId; kind: FreshKind }>): FreshMap {
  return fresh.length === 0 ? NO_FRESH : new Map(fresh.map((entry) => [entry.id, entry.kind]));
}

/**
 * A valid, unique CSS ident for a `view-transition-name` made from an id: letters, digits and '-' are kept, every
 * other character becomes `_<hex code>_`, so two ids never give the same name.
 */
export function transitionName(prefix: 'person' | 'tree', id: string): string {
  let name = `${prefix}-`;
  for (const char of id) {
    name += /^[A-Za-z0-9-]$/.test(char) ? char : `_${(char.codePointAt(0) ?? 0).toString(16)}_`;
  }
  return name;
}

/** Calls `callback` once no view transition is marked on the document any more (or after about two seconds). */
export function afterViewTransition(callback: () => void, doc: ViewTransitionDocument | undefined = (globalThis as { document?: ViewTransitionDocument }).document): () => void {
  const raf = (globalThis as { requestAnimationFrame?: (cb: () => void) => number }).requestAnimationFrame;
  const cancelRaf = (globalThis as { cancelAnimationFrame?: (id: number) => void }).cancelAnimationFrame;
  if (doc === undefined || typeof raf !== 'function') {
    callback();
    return () => undefined;
  }
  let frames = 0;
  let id = 0;
  let cancelled = false;
  const step = () => {
    if (cancelled) return;
    if (doc.documentElement.dataset.motion === undefined || ++frames > 120) callback();
    else id = raf(step);
  };
  id = raf(step);
  return () => {
    cancelled = true;
    cancelRaf?.(id);
  };
}

/** The pending flash of each element, so a repeat cancels the frames of the one before (Step 12 G4). */
const flashing = new WeakMap<object, () => void>();

/**
 * Briefly marks an element with `data-flash`; `.motion-flash-target` then fades the highlight off (--motion-flash).
 * Returns a function that cancels the pending frames (for an effect's cleanup); flashing the same element again
 * cancels the earlier frames first.
 */
export function flashElement(element: HTMLElement | null | undefined): () => void {
  if (element === null || element === undefined) return () => undefined;
  flashing.get(element)?.();
  const raf = globalThis.requestAnimationFrame;
  const cancelRaf = globalThis.cancelAnimationFrame;
  element.dataset.flash = '';
  if (typeof raf !== 'function') {
    delete element.dataset.flash;
    return () => undefined;
  }
  let done = false;
  let id = 0;
  const cancel = () => {
    if (done) return;
    done = true;
    if (typeof cancelRaf === 'function') cancelRaf(id);
    delete element.dataset.flash;
    if (flashing.get(element) === cancel) flashing.delete(element);
  };
  id = raf(() => {
    id = raf(cancel);
  });
  flashing.set(element, cancel);
  return cancel;
}
