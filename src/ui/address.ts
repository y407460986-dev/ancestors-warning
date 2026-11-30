// Step 12b Q2: every history entry this app writes goes through one function, which also records the entry as the
// one shown; so the state of an entry always names the view of its address. N1 (Step 12): what an entry remembers
// holds no names and no health details. The browser objects are passed in, so this is tested in Node.
import { hashOfView, viewOfHash } from './flow';
import type { NavView, View } from './flow';

/** What a history entry of this app remembers: no names and no health details (design.md, decision 3). */
export interface AddressState {
  view: View;
  scrollY?: number;
  /** A deeper page or a highlighted tree: the view it was opened from (so its way back can go back in history). */
  from?: NavView;
  /** "Show these relatives in the tree": the finding whose relatives are highlighted (rebuilt, Step 12b R2). */
  ruleId?: string;
}

/** The part of `window.history` the address book uses. */
export interface HistoryLike {
  readonly state: unknown;
  pushState(data: unknown, unused: string, url?: string | null): void;
  replaceState(data: unknown, unused: string, url?: string | null): void;
}

export interface AddressBookOptions {
  /** The browser's history; null (or throwing) where there is none, e.g. a sandboxed page. */
  history: () => HistoryLike | null;
  /** The address shown now: `location.hash`. */
  hash: () => string;
  /** The scroll position now: `window.scrollY`. */
  scrollY: () => number;
}

export interface AddressBook {
  /** The entry shown now, as this app wrote it, or as Back and Forward brought it. */
  here(): AddressState | null;
  /**
   * The one way this app writes a history entry. `push` first writes the scroll position into the entry being left;
   * `hash` defaults to the view's address, and `null` keeps the address as it is. The entry is then the one shown.
   */
  write(how: 'push' | 'replace', state: AddressState, hash?: string | null): void;
  /** Back or Forward moved to this entry (nothing is written). */
  arrived(state: AddressState): void;
  /** Writes the scroll position into the entry shown, only when its view is the view of the address. */
  rememberScroll(): void;
}

/** The state of an entry when this app wrote it, else null. */
export function readAddress(state: unknown): AddressState | null {
  if (typeof state !== 'object' || state === null) return null;
  const value = state as Partial<AddressState>;
  return typeof value.view === 'string' && viewOfHash(hashOfView(value.view)) === value.view ? (value as AddressState) : null;
}

/** Whether a state may be kept in the entry at this address: its view is the view the address names. */
export function fitsAddress(state: AddressState, hash: string): boolean {
  return viewOfHash(hash) === state.view;
}

export function createAddressBook({ history, hash, scrollY }: AddressBookOptions): AddressBook {
  let here: AddressState | null = null;

  function write(how: 'push' | 'replace', state: AddressState, url: string | null = hashOfView(state.view)): void {
    try {
      const browser = history();
      if (browser !== null) {
        if (how === 'push') {
          const leaving = here ?? readAddress(browser.state);
          if (leaving !== null && fitsAddress(leaving, hash())) browser.replaceState({ ...leaving, scrollY: Math.round(scrollY()) }, '');
          browser.pushState(state, '', url ?? undefined);
        } else if (url === null) {
          browser.replaceState(state, '');
        } else {
          browser.replaceState(state, '', url);
        }
      }
    } catch {
      // a sandboxed page without history: the view still changes
    }
    here = state;
  }

  return {
    here: () => here,
    write,
    arrived(state) {
      here = state;
    },
    rememberScroll() {
      const current = here;
      if (current === null || !fitsAddress(current, hash())) return;
      write('replace', { ...current, scrollY: Math.round(scrollY()) }, null);
    },
  };
}
