# Design Document: motion
## Overview
One motion language for the whole app. Motion explains a state change: where a thing came from, where it went, what it belongs to. Each class of state change (A–O of the contract) has one treatment, used everywhere it applies. Everything is quick and light: the most repeated actions (tabs, presses, toggles) take 90–160 ms; things appearing 240 ms; going one level deeper 280 ms; only a newly recorded ancestor gets 700 ms, once. Only cheap properties move, everything reversible can be interrupted, reduced motion keeps the fades and drops the movement, and print has no motion.

The pieces:
- `src/motion.css` (imported by `src/index.css`): the twenty tokens of M and every transition and animation rule. Colours come from the theme variables of `src/index.css`, so Step 11 can restyle colours without touching motion.
- `src/ui/motion/`: the numbers of the tokens (`tokens.ts`), the pure helpers of R (`helpers.ts`), the React pieces of C (`use-presence.ts`, `Disclosure.tsx`, `ChangingText.tsx`, `CheckMark.tsx`), re-exported by `index.ts`.
- The screens in `src/ui/` and `src/App.tsx` use them: one `runViewTransition` per view change or list change, `Disclosure` for every panel and every message that pushes content, `ChangingText` for counts, class names from `motion.css` for the rest.
- `src/ui/lazy-view.tsx`: views loaded on demand that can be prefetched and then render without suspending (U3).

No new dependency, no animation library. `src/core/`, `src/content/` and the other paths outside K6 are unchanged.
## Architecture
```
App.tsx ── runViewTransition(update, 'tab' | 'push' | 'pop' | 'change')
   │          sets <html data-motion=kind> → motion.css picks durations, names and slides
   ├─ commitChange(record, message, kind): freshPeople(before, after) → fresh map (U1) + store.commit + message
   ├─ deleteAll(message): store.deleteEverything(present) → the emptied view as one 'change'
   ├─ prefetch = createPrefetcher({ tree, record, elders, letters, reader }) ← lazyView(...).load
   └─ screens ── Disclosure / ChangingText / CheckMark / class names (.motion-appear, .motion-fade, …)
                 data-fresh on person cards and tree cards; --vt-name for 'change' transitions
src/motion.css ── tokens (:root) · reduced-motion tokens · A–O rules · view-transition pseudo-elements · print
```
- **View transitions.** `runViewTransition` marks `<html data-motion="kind">` and calls `document.startViewTransition(() => flushSync(update))`. The browser captures the old state first, then calls back; every change of the view (state, scroll to top) is inside `update`. `motion.css` keys everything on the mark: `tab` cross-fades the root in `--motion-tab`; `push`/`pop` slide the root's old and new images by `--motion-shift` (`--motion-page`); `change` gives every person card and tree card its own `view-transition-name` (`var(--vt-name)`, set inline from `transitionName()`), and the tree lines theirs. The header is always `site-header`, so it stays still; the current nav button is always `nav-current`, so its pill glides to the new tab. Without view transitions the update runs at once and only the CSS transitions remain.
- **Entrances** use `@starting-style` transitions (`.motion-appear`, `.motion-fade`, `.motion-swap`, `.disclosure`, dialogs, `ChangingText`, `CheckMark`), so a second action mid-way reverses from where it is. **Keyframes** are only used for one-shot entrances (the staggered read J, the fresh cards U1, the highlight glow N), the loops (I) and the view-transition pseudo-elements (F).
- **Presence.** `usePresence` keeps an element mounted for `--motion-exit` after it is hidden; `Disclosure` builds on it, keeps the last open content while it closes (inert), and reopens on the same element.
- **Fresh people (U1).** Every commit through `App` computes `freshPeople(before.family, after.family)` and keeps it (as a `Map`) until the next commit or nav pick. Cards carry `data-fresh`; `motion.css` plays develop / rise / flash once, on mount (or when the attribute appears). Nothing else ever replays it, so revisiting a view is instant.
## Components and Interfaces
### Tokens and helpers (`src/ui/motion/`, R)
- `MOTION`, `EASE`, `DISTANCE`, `SCALE`: frozen objects with exactly the contract's values; `motion-css.test.ts` checks they equal the CSS tokens.
- `prefersReducedMotion()`: `matchMedia('(prefers-reduced-motion: reduce)').matches === true`; `false` when `matchMedia` is missing, not a function, returns nothing or throws.
- `scrollBehavior()`: `'auto'` when reduced, else `'smooth'`.
- `numberDirection(previous, next)`: `'none'` for `null`, a non-finite value or equal values; else `'up'`/`'down'`.
- `nextPresence(state, event)`: the contract's table (`show` → open; `hide` → closing, closed stays closed; `exit-done` → closed only from closing).
- `runViewTransition(update, kind, doc = globalThis.document)`: as R. If `startViewTransition` itself throws, the mark is cleared and `update` runs once (it never runs twice).
- `createPrefetcher(loaders)`: a set of started keys; a key is added before its loader runs and removed when the loader throws or its promise rejects (the rejection is handled). Unknown keys (`Object.hasOwn`, so `__proto__` and `toString` too) do nothing; the function never throws.
- `freshPeople(before, after)`: in `Object.keys(after.people)` order; `Object.hasOwn(before.people, id)` decides "new"; `JSON.stringify` of the two persons decides "changed".
- Extras: `toFreshMap`/`NO_FRESH`/`FreshMap` (the App's state), `transitionName(prefix, id)` (a valid, injective CSS ident: letters, digits and `-` kept, every other character `_<hex>_`), `afterViewTransition(callback)` (waits, frame by frame, until `data-motion` is gone, at most about two seconds), `flashElement(element)` (sets `data-flash` for one frame; `.motion-flash-target` fades the highlight off over `--motion-flash`).
### React pieces (C)
- `usePresence(open, exitMs = MOTION.exit)`: state from `nextPresence`, updated during render; a timer sends `exit-done` after `exitMs`. Returns `{ mounted, state }`.
- `Disclosure({ open, children, id?, className? })`: `<div class="disclosure" data-state="open|closing">` with one `.disclosure-inner` wrapper; `null` when closed. `data-animating` is set from mount and from every state change until `transitionend` of `grid-template-rows` (or a fallback timer), and only then does the inner wrapper stop clipping (`min-height: 0; overflow: hidden`). While closing it is `inert` and shows the last open children.
- `ChangingText({ text, value? })`: keeps the shown text; on a change it renders a new keyed `.changing-text-value` with `data-direction` from `numberDirection(previous value, value)`. The roll (`translate: 0 ±0.35em`) is only under `no-preference`; the fade always. `display: inline-block` with `translate`, so the line box does not change; `tabular-nums`.
- `CheckMark`: an `aria-hidden` 16×16 SVG tick (`pathLength="1"`); its stroke draws from `stroke-dashoffset: 1` to `0` in `--motion-base`.
### Screens
- **App** (`src/App.tsx`): nav picks run `tab`; Family Record Page, letters and "Show these relatives in the tree" run `push`; both Backs run `pop`; every commit (add, edit, delete, illness, import, example, start over) runs `change` through `commitChange`/`deleteAll`; a saved certificate runs `tab` to the Family tree (U2). The save-status line keys its text by state: "Loading…" and "Saving…" wait `--motion-delay`, "Saved in this browser" fades in with a `CheckMark`. The unavailable alert, the fictional banner and the broken-record panel are `Disclosure`s. Nav buttons prefetch their view on `pointerenter`/`focus`; after the first paint the tree is prefetched on idle, then the other views.
- **Family page and people** (`FamilyPage`, `PersonCard`, `AddRelativeForm`, `FieldError`, `DataPanel`, `StartForm`): the message is a `Disclosure` (it pushes the list down); the people count is `ChangingText`. "Add a relative", "Edit", "Add an illness or cause of death" and each illness's "Edit" stay where they are, get `aria-expanded`/`aria-controls`, toggle, and their form expands right under them; focus returns to the control when the panel closes. Every alert and field error is a `Disclosure`. Person cards carry `data-fresh` and `--vt-name: person-…`.
- **Tree** (`FamilyTreeView`, `TreePersonButton`, `GroupChip`, `PersonDetails`): a `message` prop shows the added message above the tree (U2). The highlight banner and the person details are `Disclosure`s; choosing another person keys the details, which fade in (`motion-swap`, `--motion-quick`). Focus moves to the details heading without a jump, then the panel scrolls into view (`nearest`, after its first expansion). The colour filter transitions card colours and shadow; the group band is always rendered and grows or shrinks with `scaleX`; highlighted cards glow once. Resize re-measures at most once per frame. After U2, the first fresh card is scrolled to the centre once the transition is over.
- **Questions, letters, elders, record page**: "When to ask" links scroll with `scrollBehavior()`, focus the finding's heading (`preventScroll`), keep the `#finding-…` hash (`history.pushState`) and flash the card. The letter's copy confirmation fades in with a `CheckMark` in its reserved line; a failure is a `Disclosure`. Printing uses the print rule.
- **Reader** (`CertificateReader`, `FieldCard`, `CertificateImage`, `ProgressPanel`, `ImagePicker`, `AddToFamily`, `CertificateReview`, `ReviewParts`, `DraftNotes`, `GlossaryNotes`): progress and OCR errors are `Disclosure`s; the download bar is a `scaleX` fill inside a `role="progressbar"` with the real byte values, unknown work sweeps a light across it; the box being re-read gets a marching outline; field cards and field boxes of a new read come in staggered by index (keyed by the read count, so once per read); a re-read value flashes its input; clicking a box on the image scrolls its card into view without moving focus; drawing follows the pointer at most once per frame; the draw instruction is a `Disclosure` next to an always-mounted `sr-only` live region. "Add to my family" stays and the review expands under it; the review's choices expand their fields; glossary notes expand as they appear.
## Data Models
- `FreshKind = 'new-dead' | 'new-living' | 'changed'`; `FreshMap = ReadonlyMap<PersonId, FreshKind>` in `App` state.
- `<html data-motion>`: `tab | push | pop | change`, present only while a transition runs.
- `data-fresh`, `data-highlighted`, `data-state`, `data-animating`, `data-direction`, `data-delayed`, `data-flash`, `data-on`: presentation attributes read only by `motion.css`.
- `--vt-name` (inline, per card) and `--motion-i` (inline, the stagger index). No new stored data; the saved record format is unchanged.
## Correctness Properties
*A property is a characteristic or behaviour that should hold true across all valid executions of a system: a formal statement about what the system should do. Properties are the bridge between human-readable requirements and machine-verifiable correctness guarantees.*
### Property 1: Number direction is consistent (R)
*For any* two doubles `a`, `b`: `numberDirection(a, b)` is `'none'` when either is not finite or they are equal, otherwise `'up'` exactly when `b > a`; swapping them swaps `'up'` and `'down'`; `numberDirection(null, b)` is `'none'`.
**Validates: Requirement 2.4** (`helpers.property.test.ts`)
### Property 2: Presence never skips its exit (R, C)
*For any* start state and sequence of events, `show` always gives `'open'`; `'closed'` is reached from an open element only through `'closing'`; nothing but `show` gives `'open'` from a state that is not open; `exit-done` changes only `'closing'`.
**Validates: Requirements 2.5, 3.1**
### Property 3: View transitions run each update once and leave no mark (R)
*For any* sequence of kinds and any mix of fulfilled and rejected `finished` promises, no update runs before the browser calls back, each update runs exactly once, the mark always equals the latest kind while transitions run, and once all have settled no `data-motion` is left.
**Validates: Requirements 2.6, 2.7**
### Property 4: A prefetcher loads once per success and retries after a failure (R)
*For any* sequence of keys (known and unknown), a loader that fulfils is called at most once, a loader that rejects is called once per request, unknown keys call nothing, and no call throws or leaves a rejection unhandled.
**Validates: Requirement 2.8**
### Property 5: Fresh people are exactly the new and changed ones (R, U1)
*For any* two families (ids include `__proto__`, `toString` and spaces), `freshPeople` lists exactly the ids of `after` that are new or whose JSON changed, in `Object.keys(after.people)` order, with `new-living` for living or placeholder people and `new-dead` otherwise; `freshPeople(f, f)` is empty.
**Validates: Requirements 2.9, 9.1**
### Property 6: Transition names are valid and distinct
*For any* two different strings, `transitionName` gives two different names, each a valid CSS ident `person-[A-Za-z0-9_-]*`, so no two cards ever share a `view-transition-name` (a shared name would cancel the transition).
**Validates: Requirement 5.4**
### Property 7: The motion language holds in every CSS file (M)
*For every* `transition*`/`animation*` declaration and every `@keyframes` block in any CSS file under `src/`: times and curves come only from the tokens; only allowed properties are moved (`grid-template-rows` only for `.disclosure`; never `all`, height, width, top, left, margin); `infinite` and smooth scrolling appear only under `no-preference`; the print rule turns all motion off. The tokens and their reduced-motion values are exactly the contract's.
**Validates: Requirements 1.1–1.6, 1.8, 10.1** (`motion-css.test.ts`, a small CSS reader that tracks the at-rule and selector context of each declaration)
### Property 8: Motion lives only in the motion module and CSS (K3)
*For every* source file: no class string holds a Tailwind motion utility; no `behavior: 'smooth'` or `.animate(` exists outside `src/ui/motion/`; `.fade-in-photo` is gone; `data-fresh` is wired on person cards and tree cards; `App.tsx` uses `runViewTransition` with all four kinds and `freshPeople`.
**Validates: Requirements 1.7, 1.8, 9.1** (`motion-sources.test.ts`)
## Testing Strategy
- `helpers.test.ts`: every R function by example (constants and frozen objects, `matchMedia` stubs incl. missing/throwing/null, the presence table, `runViewTransition` with no document / no function / hidden / a fake transition that settles later or rejects, a newer mark kept, the prefetcher's once/retry/unknown keys with an `unhandledRejection` listener, `freshPeople` with prototype-named ids and condition changes, `transitionName`).
- `helpers.property.test.ts`: Properties 1–6 with fast-check.
- `motion-css.test.ts`: Property 7, plus that `index.css` imports `motion.css` and the token numbers equal `MOTION`/`EASE`.
- `motion-sources.test.ts`: Property 8.
- `components.test.ts`: `Disclosure`, `ChangingText` and `CheckMark` markup through `react-dom/server` (the test environment has no DOM).
- In the browser (headless Chrome over the DevTools protocol, scripts outside the repo): see "Verification".
## Error Handling
- `runViewTransition` never throws and never runs `update` twice; without view transitions (or in a hidden tab) the update simply runs.
- The prefetcher swallows loader failures, so the lazy view loads (and shows its own error) when it is actually opened.
- `Disclosure` falls back to a timer when no `transitionend` arrives (old browsers, print), so content never stays clipped.
- `afterViewTransition` gives up after about two seconds, so U2's scroll always happens.
## State-change inventory
Every state change in the UI, found by reading every file of `src/ui/` and `src/App.tsx` (not by component: appearing, leaving, moving, resizing, changing content, numbers, press, hover, loading, completion, errors). It covers every place listed in S and the others found. Lines are those of this step's code (generated from a unique text on each line, so they are exact at the time of writing). A row can name two classes when one control does two things (for example press and a view change).

| # | State change | Where (file:line) | Class | Treatment |
|---|---|---|---|---|
| 1 | Nav button hover and press | `src/App.tsx:253` | A | Colours `--motion-quick` under `(hover: hover)`; press `scale(--motion-press-scale)` in `--motion-press` |
| 2 | Current tab turns on/off | `src/App.tsx:250` | B | Colours `--motion-quick`; the pill glides as `nav-current` during the tab transition |
| 3 | View picked from the nav | `src/App.tsx:109` | F | `runViewTransition(update, 'tab')`: root cross-fade `--motion-tab`, header still (`site-header`) |
| 4 | "Show these relatives in the tree" | `src/App.tsx:166` | F | `push`: new view slides in from `--motion-shift`, old slides `-shift/2`, `--motion-page` |
| 5 | Open the Family Record Page | `src/App.tsx:175` | F | `push` |
| 6 | Open the letters | `src/App.tsx:183` | F | `push` |
| 7 | Back from the record page or the letters | `src/App.tsx:190` | F | `pop` (the reverse); scroll to top inside `update` |
| 8 | Any commit of the record (add, edit, delete, import, example) | `src/App.tsx:121` | E, U1 | `change` transition; `freshPeople(before, after)` kept until the next commit or nav pick |
| 9 | Delete everything / clear the example | `src/App.tsx:135` | E | The emptied view arrives as one `change` transition |
| 10 | Certificate saved ("Add to my family") | `src/App.tsx:153` | F, U2 | `tab` transition to the Family tree with the added message; fresh people develop |
| 11 | Start over after a damaged record | `src/App.tsx:214` | E | `change` transition |
| 12 | Lazy views load | `src/App.tsx:96` | I, U3 | Tree prefetched on idle after the first paint, then the other views; nav buttons prefetch on hover/focus |
| 13 | Save status: Loading / Saving / Saved / failed | `src/App.tsx:263` | H, U5 | Cross-fade in the reserved line; Loading and Saving wait `--motion-delay`; Saved with a `CheckMark` |
| 14 | "Storage unavailable" alert | `src/App.tsx:269` | K | `Disclosure` (pushes the page down) |
| 15 | Fictional-example banner shown / cleared | `src/App.tsx:276` | D | `Disclosure` |
| 16 | Broken-record panel | `src/App.tsx:279` | D | `Disclosure` |
| 17 | "Opening…" fallback of a lazy view | `src/App.tsx:58` | I, U5 | Fades in only after `--motion-delay` |
| 18 | Family-page message (added, saved, deleted, exported, imported) | `src/ui/FamilyPage.tsx:47` | C, J | `Disclosure` (it pushes the list); a new message cross-fades (`motion-fade`, keyed) |
| 19 | People count | `src/ui/FamilyPage.tsx:76` | H | `ChangingText` with the number as `value` |
| 20 | People list gains, loses or reorders cards | `src/ui/FamilyPage.tsx:81` | E | `person-…` names only during `change`; survivors slide, removed fade, new develop |
| 21 | A person card of a fresh person | `src/ui/PersonCard.tsx:129` | U1 | `new-dead` develops (`--motion-develop`, sepia), `new-living` rises (`--motion-base`), `changed` flashes |
| 22 | Person-card error | `src/ui/PersonCard.tsx:138` | K | `Disclosure` |
| 23 | "Edit" opens the details form | `src/ui/PersonCard.tsx:152` | D | Button stays; form expands under the buttons (`Disclosure`); focus returns on close |
| 24 | "Delete" asks first | `src/ui/PersonCard.tsx:162` | G | `ConfirmDialog` |
| 25 | Edit one illness | `src/ui/PersonCard.tsx:220` | D | Row stays; form expands under it |
| 26 | "Add an illness or cause of death" | `src/ui/PersonCard.tsx:257` | D | Button stays; form expands under it |
| 27 | "Remove" an illness asks first | `src/ui/PersonCard.tsx:230` | G | `ConfirmDialog` |
| 28 | "Add a relative" | `src/ui/AddRelativeForm.tsx:73` | D | Button stays and becomes the header; form expands under it |
| 29 | Sibling note | `src/ui/AddRelativeForm.tsx:108` | C | `Disclosure` (pushes the fields) |
| 30 | Add-relative error | `src/ui/AddRelativeForm.tsx:114` | K | `Disclosure` |
| 31 | Field errors (person and illness forms) | `src/ui/FieldError.tsx:7` | K | `Disclosure`; the input border turns to warning in `--motion-quick` |
| 32 | Import invalid / delete failed | `src/ui/DataPanel.tsx:97` | K | `Disclosure` |
| 33 | Confirm an import | `src/ui/DataPanel.tsx:106` | G | `ConfirmDialog` |
| 34 | Confirm "Delete everything" (busy while deleting) | `src/ui/DataPanel.tsx:120` | G | `ConfirmDialog`; busy buttons fade to disabled in `--motion-quick` |
| 35 | Start-form error | `src/ui/StartForm.tsx:57` | K | `Disclosure` |
| 36 | Clearing the example failed | `src/ui/FictionalBanner.tsx:45` | K | `Disclosure` |
| 37 | Confirm clearing the example | `src/ui/FictionalBanner.tsx:53` | G | `ConfirmDialog` |
| 38 | Confirm "Start over" | `src/ui/BrokenRecordPanel.tsx:34` | G | `ConfirmDialog` |
| 39 | Dialog opens / closes (all five uses) | `src/ui/ConfirmDialog.tsx:46` | G | Backdrop fades; panel from `opacity 0`, rise, `--motion-zoom` (`--motion-base`); closes to `scale(0.98)` (`--motion-exit`, allow-discrete) |
| 40 | Glossary notes appear while typing an illness | `src/ui/DraftNotes.tsx:28` | C | `Disclosure` |
| 41 | "Use this" / "Choose this" buttons | `src/ui/DraftNotes.tsx:55` | A | Hover colours, press |
| 42 | Tree status line ("… was added") | `src/ui/FamilyTreeView.tsx:148` | C, U2 | `Disclosure` above the tree; a new message cross-fades |
| 43 | "Show these relatives" banner (with not-advice and reassurance lines) | `src/ui/FamilyTreeView.tsx:200` | D | `Disclosure`; focus moves to the banner as before |
| 44 | Colour-group chip on/off | `src/ui/FamilyTreeView.tsx:228` | B | Colours `--motion-quick` |
| 45 | Colour-group status ("N people in the tree") | `src/ui/FamilyTreeView.tsx:240` | H | `ChangingText` in the reserved `min-h-6` line |
| 46 | Tree window resize | `src/ui/FamilyTreeView.tsx:112` | L | Re-measure at most once per frame; no position animation |
| 47 | Tree lines when the family changes | `src/ui/FamilyTreeView.tsx:256` | E | `tree-lines` cross-fades during `change` |
| 48 | Person details under the tree | `src/ui/FamilyTreeView.tsx:295` | D | `Disclosure`; another person cross-fades the content (`motion-swap`, `--motion-quick`) |
| 49 | Details scroll into view | `src/ui/FamilyTreeView.tsx:124` | M | `scrollIntoView` `nearest` with `scrollBehavior()`; focus without a jump |
| 50 | First fresh tree card after U2 | `src/ui/FamilyTreeView.tsx:144` | M, U2 | After the transition, `block/inline: center`, `scrollBehavior()` |
| 51 | "Open the Family Record Page" | `src/ui/FamilyTreeView.tsx:193` | A, F | Press; `push` |
| 52 | Tree card hover, press and selected | `src/ui/TreePersonButton.tsx:82` | A, B | Colours, press; selected background `--motion-quick` |
| 53 | Group band on a card | `src/ui/TreePersonButton.tsx:89` | N | Grows with `scaleX` from the left (`--motion-base`); shrinks back |
| 54 | Card faded / chosen by the colour filter | `src/ui/TreePersonButton.tsx:59` | N | Background, text and shadow `--motion-quick`; no opacity on text (Step 08 D5) |
| 55 | Cards behind a question | `src/ui/TreePersonButton.tsx:81` | N | Warning ring arrives with one soft glow (`box-shadow`, `--motion-develop`) |
| 56 | A tree card of a fresh person | `src/ui/TreePersonButton.tsx:80` | U1, E | Develops / rises / flashes once on mount; `tree-…` name only during `change` |
| 57 | Chip on a faded card | `src/ui/GroupChip.tsx:40` | N | Border and mark colour `--motion-quick` |
| 58 | Details content for another person | `src/ui/PersonDetails.tsx:18` | D | Cross-fade `--motion-quick` |
| 59 | "When to ask" link | `src/ui/QuestionsPage.tsx:31` | M | Smooth scroll to the finding, focus its heading, flash its card (`--motion-flash`) |
| 60 | Finding card landed on | `src/ui/QuestionsPage.tsx:89` | M | `data-flash` fades `--ghost-soft` off |
| 61 | "Show these relatives in the tree" | `src/ui/QuestionsPage.tsx:118` | A, F | Press; `push` |
| 62 | "Write to your relatives" | `src/ui/QuestionsPage.tsx:160` | A, F | Press; `push` |
| 63 | Letter copied | `src/ui/LettersView.tsx:121` | J, H | Cross-fade in the reserved line with a `CheckMark` |
| 64 | Copy failed | `src/ui/LettersView.tsx:127` | K | `Disclosure` |
| 65 | Print all letters / one letter | `src/ui/LettersView.tsx:186` | O | Print rule: no motion, final state |
| 66 | Back from the letters | `src/ui/LettersView.tsx:182` | A, F | Press; `pop` |
| 67 | Print the elder questions | `src/ui/ElderQuestionsView.tsx:44` | O | No motion, final state |
| 68 | Print the Family Record Page | `src/ui/FamilyRecordPage.tsx:98` | O | No motion, final state |
| 69 | Back from the record page | `src/ui/FamilyRecordPage.tsx:95` | A, F | Press; `pop` |
| 70 | Drop zone while dragging a file | `src/ui/ImagePicker.tsx:76` | B | Colours `--motion-quick` (`motion-colors`) |
| 71 | "Choose a file" ↔ "Choose another" | `src/ui/ImagePicker.tsx:94` | H | Label swap stays instant; colours carry the feedback |
| 72 | Wrong file type / samples unavailable | `src/ui/ImagePicker.tsx:99` | K | `Disclosure` |
| 73 | Samples could not be listed | `src/ui/ImagePicker.tsx:112` | K | Appears in place (`motion-appear`) |
| 74 | Sample buttons arrive | `src/ui/ImagePicker.tsx:114` | C, A | Fade in; hover and press |
| 75 | Reading a page starts / ends | `src/ui/CertificateReader.tsx:219` | I | `Disclosure` with the progress panel |
| 76 | OCR error with "Try again" | `src/ui/CertificateReader.tsx:226` | K | `Disclosure` |
| 77 | Image and answers appear | `src/ui/CertificateReader.tsx:242` | C | Fade and half-rise |
| 78 | "N answers need checking" | `src/ui/CertificateReader.tsx:264` | H | `ChangingText` |
| 79 | Field box clicked on the image | `src/ui/CertificateReader.tsx:199` | M | Its card scrolls into view (`nearest`), focus stays |
| 80 | "Add to my family" area after a read | `src/ui/CertificateReader.tsx:288` | J | Comes in after the cards (index 12) |
| 81 | Model download progress | `src/ui/ProgressPanel.tsx:39` | I | `scaleX` bar, `--motion-base` `--motion-linear`; `role="progressbar"` with real values; `tabular-nums` |
| 82 | Starting / reading the page (unknown length) | `src/ui/ProgressPanel.tsx:43` | I | Light sweep `--motion-sweep` `--motion-ease-in-out` infinite under `no-preference`; still bar when reduced |
| 83 | Field cards of a new read | `src/ui/FieldCard.tsx:58` | J | Staggered in field order, capped at `--motion-stagger-max`, once per read |
| 84 | Field card selected | `src/ui/FieldCard.tsx:57` | B | Border and ring `--motion-quick` |
| 85 | "Please check" pill | `src/ui/FieldCard.tsx:65` | C | Appears in place |
| 86 | A value the machine replaced (box re-read) | `src/ui/FieldCard.tsx:46` | H | Input flashes `--ghost-soft` → its colour over `--motion-flash` |
| 87 | "Nothing was read in this box" | `src/ui/FieldCard.tsx:109` | C | `Disclosure` |
| 88 | "Draw a box" on/off (label swap) | `src/ui/FieldCard.tsx:117` | B, H | Colours `--motion-quick`; the label swap stays instant |
| 89 | "Reading this box…" | `src/ui/FieldCard.tsx:129` | C | Appears in place |
| 90 | Input border for a doubtful answer | `src/ui/FieldCard.tsx:52` | K | Border colour `--motion-quick` |
| 91 | Glossary notes under a cause | `src/ui/GlossaryNotes.tsx:9` | C | `Disclosure` |
| 92 | Drawing a box | `src/ui/CertificateImage.tsx:82` | L | Follows the pointer 1:1, at most once per frame, no geometry transition |
| 93 | Field outlines on the image; selected box | `src/ui/CertificateImage.tsx:149` | J, B | Fade in staggered; fill and stroke width `--motion-quick` |
| 94 | The box being re-read | `src/ui/CertificateImage.tsx:172` | I | Moving dashed outline (`stroke-dashoffset` loop, `no-preference` only) |
| 95 | Draw-mode instruction | `src/ui/CertificateImage.tsx:204` | C | `Disclosure`; the live region stays for screen readers |
| 96 | "Added" note after a save | `src/ui/AddToFamily.tsx:30` | C | `Disclosure` |
| 97 | "Add to my family" → review | `src/ui/AddToFamily.tsx:36` | D | Button stays; the review expands under it |
| 98 | "Add yourself first" block | `src/ui/AddToFamily.tsx:52` | C | `Disclosure` |
| 99 | Review heading scrolled to | `src/ui/CertificateReview.tsx:31` | M | `scrollBehavior()` |
| 100 | Review save error | `src/ui/CertificateReview.tsx:85` | K | `Disclosure` |
| 101 | Who died: new person fields | `src/ui/ReviewParts.tsx:50` | D | `Disclosure` under the chosen option |
| 102 | Who died: existing person picker | `src/ui/ReviewParts.tsx:95` | D | `Disclosure` |
| 103 | "Of whom" select appears beside the relation | `src/ui/ReviewParts.tsx:70` | C | Appears in place (grid cell, pushes nothing) |
| 104 | "Not connected" notice | `src/ui/ReviewParts.tsx:84` | C | `Disclosure` |
| 105 | Sibling note in the review | `src/ui/ReviewParts.tsx:87` | C | `Disclosure` |
| 106 | Father / mother: new person fields | `src/ui/ReviewParts.tsx:111` | D | `Disclosure` under the chosen option |
| 107 | "Still living" disables the death year | `src/ui/PersonFields.tsx:102` | B | Input colours `--motion-quick` (inputs rule) |
| 108 | Checkbox ticked (and the radios of the illness form and the review) | `src/ui/PersonFields.tsx:115` | B | Native control, drawn by the browser: no motion added |
| 109 | Certainty radio picked | `src/ui/ConditionForm.tsx:130` | B | Native control: no motion added |
| 110 | Example offer goes once the record has people | `src/ui/StartForm.tsx:68` | E | Part of the `change` transition of that commit |
| 111 | The reader is hidden, not unmounted, when leaving it | `src/App.tsx:333` | F | Inside the `tab` transition; a read survives the trip |
| 112 | Focusing an answer selects its box on the image | `src/ui/FieldCard.tsx:84` | B | Box fill and stroke width `--motion-quick` |

## Contract issues found
Each item says what the wording leaves open and what the code does. The literal wording was followed where it is exact.
- **M1 Same-kind overlap in `runViewTransition`.** R says to delete `data-motion` when `finished` settles "only if it still equals `kind`". If a second transition of the same kind starts before the first finishes, the browser skips the first, whose `finished` then settles and removes the mark the second still needs (its cards lose their names). Kept as written; it only happens when two list changes start within 240 ms.
- **M2 "Keyframes only for J, U1 and I".** Two more one-shot or pseudo-element animations need keyframes: the push/pop slides of the view-transition pseudo-elements (F; transitions cannot run there) and the highlight glow (N, "a single soft glow, once"). Everything reversible still uses transitions. `ChangingText`, `CheckMark` and C entrances use `@starting-style` transitions, not keyframes.
- **M3 The direction of the C rise.** "a rise of `calc(var(--motion-rise) / -2)` → 0" starts 4 px *above* and settles down. Kept as written. J and `new-living` start `--motion-rise` below and rise.
- **M4 Hover vs selected colours.** A asks for hover colour transitions only inside `@media (hover: hover)`, B for selected colours on every pointer. Buttons with `aria-pressed`, `aria-current` or `aria-expanded`, and the nav, transition colours everywhere; other buttons only under `(hover: hover)`. Tailwind 4's `hover:` variant is itself gated by `(hover: hover)`, so nothing sticks on touch.
- **M5 What reduced motion removes.** Besides the zeroed tokens, the nav glide and the list slides (E) are movement, so the `nav-current` and per-card names are set only under `no-preference`; under reduced motion a list change is a cross-fade. The dialog's close scale (`0.98`, a literal of G) goes to `1`. The ChangingText roll is removed by CSS, not by `numberDirection`.
- **M6 Extra custom properties.** "Token definitions (`--motion-*`) are the only place for literal values." The per-card name uses `--vt-name` and the stagger index `--motion-i`; both are set inline, never defined in a CSS file, so the only `--motion-*` definitions in CSS are the two `:root` rules.
- **M7 Snapshots escape the tree's scroll region.** During a `change` transition, named tree cards are drawn by the browser above the page, outside the tree region's horizontal clip, for 240 ms. No scrollbar appears (pseudo-elements do not scroll). Accepted.
- **M8 "After the transition" (U2).** `runViewTransition` returns nothing, so the tree waits with `afterViewTransition` until `data-motion` is gone (at most about two seconds) and then scrolls.
- **M9 Which picks clear the fresh people.** "Until the next commit or nav pick": `go()` (every nav button and every "Go to My family") clears them; U2's own switch to the tree does not, or the certificate's people could not develop there.
- **M10 Prefetching more than the tree.** U3 asks for the tree on idle; the other four views are prefetched in a second idle callback too (about 60 kB, the app's own files), so opening any of them never shows "Opening…" and a view transition never captures the fallback.
- **M11 A prefetched lazy view still suspends once.** `React.lazy` always suspends on its first render, even when the chunk is cached, which would put "Opening…" into the transition's new snapshot. `lazyView` renders the loaded component directly once it is known (each instance keeps the component it started with, so nothing remounts).
- **M12 Messages inside the transition.** "Everything that changes the view goes inside `update`": the import message (DataPanel) and the delete message now come with the commit from `App` instead of after it, so they appear in the same transition.
- **M13 "Add a relative" heading.** Making the button the panel's header (D) leaves the old `h2` with the same text; it is removed and the panel section is labelled by the button. No copy changed.
- **M14 Focus "as today".** Today an opened form replaced its button, so focus was lost to the page. Now the button stays, so focus stays on it, and returns to it when the panel closes.
- **M15 Native controls.** Checkboxes, radios and selects are drawn by the browser; their own state changes get no added motion (the inputs rule only transitions border and background colour).
- **M16 One-shot fill.** One-shot entrances use `animation-fill-mode: backwards`, so an item waits hidden for its stagger turn and nothing is held afterwards (a held `both` fill kept animations alive on every card).
## Decisions
- **D1 `@starting-style` over keyframes for entrances.** The browser interpolates from the starting style, so a hide mid-entrance reverses from where it is (P: interruptible). It also needs no JavaScript.
- **D2 `Disclosure` keeps the last children.** Callers keep writing `{cond && <p/>}`; while closing, the panel shows what it showed when open, inert. Spacing classes sit inside the panel (never on it), so the space collapses with it and nothing jumps when it unmounts.
- **D3 Individual transform properties.** Entrances move with `translate` and `scale`, the press with `transform`, so a press never cancels an entrance.
- **D4 The flash is a transition.** `data-flash` sets `--ghost-soft` with `transition-duration: 0s` for one frame; removing it fades back over `--motion-flash`. A second flash restarts cleanly.
- **D5 Names only during `change`.** Permanent names on every card would make every transition (tabs too) capture every card separately; scoping them to `change` keeps tab and push/pop cheap.
- **D6 The band is always rendered.** So choosing and clearing a group are the same transition in both directions (N), instead of an element that mounts and unmounts.
## Verification (2026-11-24)
### The inventory is complete
Every file of `src/ui/` and `src/App.tsx` was read for state changes. The 112 rows cover every place listed in S and the others found (native controls, the disabled death year, the hidden reader, focus selecting a box, the example offer, both "Choose a file" labels). All fifteen classes occur (rows per class: A 9, B 11, C 16, D 13, E 7, F 12, G 7, H 8, I 6, J 5, K 13, L 2, M 6, N 4, O 3). The file:line of each row was generated from a text that occurs once on that line, and generated again after the last code change with the same result.
### Commands (K7)
Run from a PowerShell in `D:\kiroween`, all exit 0:
- `npm run typecheck`.
- `npm test -- --run`: 65 files, 967 tests passed and 1 skipped (the Step 09b signal case, skipped on Windows). New: `helpers.test.ts`, `helpers.property.test.ts`, `components.test.ts`, `motion-css.test.ts`, `motion-sources.test.ts` (51 tests).
- `npm run build`: no 500 kB warning. Main chunk `index` 369.7 kB (369.6 kB before), `engine` 185.7 kB, `record` 132.0 kB; CSS 38.3 kB (8.1 kB gzipped; 25.5 kB before). The built CSS keeps `@starting-style` (9 blocks), the view-transition rules, `allow-discrete`, the `no-preference` and `(hover:hover)` blocks; the reduced-motion `0ms` tokens are minified to `0s`.
- `npm run validate:glossary`: "135 entries, no problems". `npm run check:copy`: 5 files, 31 tests. `npm run check:repo`: 8 of 8.
- `git status`: only K6 paths (plus the contract, staged before the step, and `.claude/launch.json`, untracked before the step and not opened). `src/core/`, `src/content/`, `src/demo/`, `src/ocr/`, `src/storage/`, `src/data/`, `scripts/`, `.kiro/hooks/`, package files, `vite.config.ts`, `vercel.json` and `index.html` are unchanged. No commit.
### In the browser (by hand, through scripts)
`npm run preview`, headless Chrome with a fresh profile, driven over the DevTools protocol by scripts outside the repo, 1280×900 unless said otherwise. Run 1 (views, filter, disclosure, dialog, 375 px, reduced motion, print): 38 checks, 34 passed; the other four were the three frame-time limits (the first frame after a click, see "Frame times") and a reopen check whose timing raced the exit, re-run with timing inside the page (item 4), where it passed. Run 2 (reader to tree): 19 checks, 18 passed; the miss was the flash timing (item 6). Runs 3 and 4 measured frames and long tasks.
1. **Change transition (E, U1).** "Show a fictional example family": `<html data-motion>` went `change` → cleared; 10 person cards, each with `data-fresh` (6 `new-dead`, 4 `new-living`); the fictional banner expanded in its `Disclosure`; the header status showed "Saved in this browser" with a `CheckMark`. Deleting one person from the 10-card list: every frame 14–20 ms.
2. **Tab switch (F, B, U3).** "Family tree": mark `tab`; the 10 tree cards were there at once (prefetched on idle, no "Opening…"); no card had `data-fresh` after the nav pick; the current tab had `view-transition-name: nav-current` and the header `site-header`. Switching to the tree a second time: every frame 16–17 ms.
3. **Colour filter (N, H).** "Cancer and growths": tree cards transition in 0.16 s; 60 ms in, the band's transform was `matrix(0.68…)`, at rest `matrix(1, …)`; the status text arrived as a `ChangingText` with `data-direction`; layout-shift sum 0; no long task.
4. **Disclosure interrupted (D).** Person details opened (`data-animating` while expanding); "Close" 40 ms later gave `data-state="closing"`, `inert`, opacity 0.53–0.92, rows still 308 px; clicking the card again 50 ms into the exit kept **the same element** and went back to `open` (rows 342 px, reversing from where it was); at rest no clipping. "Add a relative": the button stayed with `aria-expanded="true"`, a second click closed the form mid-way (`closing`), and 300 ms later it was unmounted.
5. **Dialog (G).** "Delete everything": 60 ms in, opacity 0.88 and scale 0.995 (growing); at rest opacity 1; "Cancel" 50 ms in: `open` false but still `display: block` at opacity 0.85 (allow-discrete), then gone.
6. **Reading a sample certificate (I, J, M, H, L).** "Margaret W. Kane, 1912": the indeterminate bar ran `motion-sweep` (a scaleX fill during the first visit's model download); after about 50–80 s, 12 field cards with animation delays `0s 0.03s … 0.27s 0.3s 0.3s` (capped); the field boxes faded in; once done, no card had a running animation (a re-render replays nothing). Clicking a field box selected its card and kept focus where it was. "Draw a box to re-read" expanded the instruction; a drag of 8 pointer moves drew the box; the box being re-read ran `motion-march`; after 3–5 s the source said "Re-read from your box" and the input's transition was `0.16s, 0.9s` (first run, after the flash) or `0s` (second run, caught during the one-frame `data-flash`).
7. **Saving it to the family (D, U2).** "Add to my family" stayed with `aria-expanded="true"` and the review expanded under it (`data-state="open"`). Saving (as a parent of me): mark `tab`, current tab "Family tree", the added message as a status line above the tree, three cards `new-dead` running `motion-develop`; 1.2 s later the first fresh card was in view (top 53 px, bottom 249 px of 805). Back in the reader the review was closed.
8. **375 px.** Tree and family views: `scrollWidth` 375 (no sideways page scroll).
9. **Reduced motion** (emulated): `--motion-rise` 0px and `--motion-press-scale` 1; the current tab has no `nav-current` name (no glide).
10. **Print** (emulated media `print`, with the example family and the tree open): no element with an animation, none with a non-zero transition, none visible at opacity 0.
11. No exceptions or console errors; every request went to `localhost:4173`.
- **Frame times.** During the motion itself frames are 16–17 ms, with and without view transitions. The frame right after a click that renders a new view is long in headless Chrome either way (100–250 ms with view transitions, 50–170 ms without; long tasks of about 65 ms for "Show example" and the first tab switch). That is React rendering the view, not the motion. A 40-person family was not measured here.
- **Not checked by hand:** dark (candle-light) theme in the browser (colours come only from the theme variables, which `motion.css` uses throughout), a real touch device, and print preview of the letters and the record page as PDFs (the print rule was checked on the computed styles).
