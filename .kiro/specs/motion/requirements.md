# Requirements Document
## Introduction
Step 10 gives the whole app one motion language: quick, light, interruptible and explanatory. Motion says where something came from, where it went and what it belongs to; it is never decoration. One class of state change gets one treatment everywhere. The more often an action is repeated, the faster it is. Only cheap properties move, nothing jumps or flashes, reduced motion is respected and print has no motion.

Today almost every state change jumps, and the only animation (`.fade-in-photo`, 900 ms with a filter) replays on every dead person whenever a view opens. This step replaces it, applies the language to every state change in the UI (classes A–O), and makes the interaction changes U1–U5: a saved certificate lands in the family tree, where the new ancestors develop once; panels open from their controls; views are prefetched; quick work never flashes a "Saving…".

Sources of truth:
- Tokens M, helpers R, React pieces C, classes S (A–O), changes U, rules P, K1–K7: #[[file:kickoff/acceptance/10-motion.md]]
- Visual style (updated by this step): #[[file:.kiro/steering/visual-style.md]]
- Medical safety (no copy changes in this step): #[[file:.kiro/steering/medical-safety.md]]
## Glossary
- **THE SYSTEM**: `src/motion.css`, the module `src/ui/motion/` (used through its `index.ts`), and the screens in `src/ui/` and `src/App.tsx` that use them.
- **Token**: one of the `--motion-*` custom properties of M, defined in the top-level `:root` rule of `src/motion.css`.
- **Motion declaration**: any `transition*` or `animation*` declaration in a CSS file under `src/`.
- **Allowed property**: a property in M rule 2 (`opacity`, `transform`, `translate`, `scale`, `rotate`, `filter`, the colour properties, `box-shadow`, the SVG paint properties, `display`, `overlay`, `visibility`, and `grid-template-rows` only for `.disclosure`).
- **Reduced motion**: the user setting `prefers-reduced-motion: reduce`.
- **View transition**: a call of `runViewTransition(update, kind)`, which uses `document.startViewTransition` where it exists.
- **Fresh person**: an entry of `freshPeople(before, after)` for the latest commit that went through `App`.
- **Commit**: a change of the stored family record (`useFamilyRecord().commit` or `deleteEverything`).
- **Class**: one of the state-change classes A–O of the contract, each with one treatment.
- **Disclosure**: the `Disclosure` component of `src/ui/motion/`.
## Requirements
### Requirement 1: Tokens and CSS rules (M, K3)
**User Story:** As a developer, I want one set of motion tokens and hard rules for every motion declaration, so that the motion language cannot drift.
#### Acceptance Criteria
1. THE SYSTEM SHALL define the twenty tokens of M with exactly their values in a top-level `:root` rule of `src/motion.css`, which `src/index.css` imports.
2. WHILE reduced motion is set, THE SYSTEM SHALL set `--motion-rise: 0px`, `--motion-shift: 0px`, `--motion-press-scale: 1`, `--motion-zoom: 1`, `--motion-stagger: 0ms` and `--motion-stagger-max: 0ms` in a `:root` rule inside `@media (prefers-reduced-motion: reduce)`.
3. THE SYSTEM SHALL take every time and curve of every motion declaration from the tokens: no literal time other than `0s`/`0ms`, no `cubic-bezier(`, `linear(` or `steps(`, and no `ease`, `ease-in`, `ease-out`, `ease-in-out` or `linear` keyword outside the token definitions.
4. THE SYSTEM SHALL transition, and use in `@keyframes`, only allowed properties, never `all`, `height`, `width`, `top`, `left` or `margin`, and `grid-template-rows` only in rules for `.disclosure`.
5. THE SYSTEM SHALL use a looping (`infinite`) animation and `scroll-behavior: smooth` only inside `@media (prefers-reduced-motion: no-preference)`.
6. WHEN the page is printed, THE SYSTEM SHALL set `animation: none !important` and `transition: none !important` on `*, *::before, *::after`, and no entrance SHALL leave content at `opacity: 0`.
7. THE SYSTEM SHALL use no Tailwind motion utility (`transition*`, `duration-*`, `ease-*`, `delay-*`, `animate-*`) in class names, and no `behavior: 'smooth'` or `element.animate(` outside `src/ui/motion/`.
8. THE SYSTEM SHALL remove `.fade-in-photo`, its keyframes and the reduced-motion rule that set every duration to `0.01ms`.
### Requirement 2: Pure helpers (R)
**User Story:** As a developer, I want small pure helpers with an exact contract, so that every screen times and sequences motion the same way.
#### Acceptance Criteria
1. THE SYSTEM SHALL export `MOTION`, `EASE`, `DISTANCE` and `SCALE` from `src/ui/motion/index.ts` with exactly the values of R, equal to the tokens.
2. WHEN `prefersReducedMotion()` is called, THE SYSTEM SHALL return `matchMedia('(prefers-reduced-motion: reduce)').matches`, and `false` IF `matchMedia` is missing or throws.
3. WHEN `scrollBehavior()` is called, THE SYSTEM SHALL return `'auto'` under reduced motion and `'smooth'` otherwise.
4. WHEN `numberDirection(previous, next)` is called, THE SYSTEM SHALL return `'none'` if `previous` is `null`, either value is not finite, or they are equal; `'up'` when `next > previous`; and `'down'` otherwise.
5. WHEN `nextPresence(state, event)` is called, THE SYSTEM SHALL return `'open'` for `show` from any state; for `hide`, `'closing'` from `open` or `closing` and `'closed'` from `closed`; for `exit-done`, `'closed'` from `closing` and the same state otherwise.
6. IF there is no document, `startViewTransition` is not a function, or the document is hidden, THEN `runViewTransition(update, kind, doc)` SHALL call `update()` once and do nothing else.
7. OTHERWISE `runViewTransition` SHALL set `documentElement.dataset.motion = kind`, call `startViewTransition(() => flushSync(update))` without running `update` before the browser calls that callback, and, when `finished` settles either way, delete `dataset.motion` only if it still equals `kind`.
8. WHEN the function returned by `createPrefetcher(loaders)` is called with a key, THE SYSTEM SHALL call that key's loader at most once while its promise is pending or fulfilled, try again after it rejects or throws, never throw, never leave a rejection unhandled, and do nothing for an unknown key.
9. WHEN `freshPeople(before, after)` is called, THE SYSTEM SHALL return, in the order of `Object.keys(after.people)`, every id not in `before` as `'new-living'` (living or a placeholder) or `'new-dead'`, and every id in both whose person's JSON differs as `'changed'`, leaving out unchanged and removed people.
### Requirement 3: React pieces (C)
**User Story:** As a developer, I want ready pieces for the common motions, so that panels, changing values and check marks behave the same everywhere.
#### Acceptance Criteria
1. WHEN `usePresence(open, exitMs)` goes from open to closed, THE SYSTEM SHALL keep the element mounted with state `'closing'` for `exitMs` and then unmount it; IF it opens again during the exit, THEN THE SYSTEM SHALL keep the same element and reverse in place.
2. THE SYSTEM SHALL render `Disclosure` as `<div class="disclosure" data-state="open|closing">` around one child wrapper, unmounted when closed, opening rows `0fr → 1fr` and opacity `0 → 1` with `--motion-base`/`--motion-ease-out` through `@starting-style`, closing back with `--motion-exit`/`--motion-ease-in`, interruptible both ways, and clipping the wrapper only while it animates.
3. WHEN the text of `ChangingText` changes, THE SYSTEM SHALL show the new text with opacity and a `0.35em` roll from below for `up`, from above for `down` and a plain fade for `none` (always a plain fade under reduced motion), in `--motion-quick`, with `tabular-nums` and without changing the line's height.
4. WHEN `CheckMark` mounts, THE SYSTEM SHALL draw its `aria-hidden` tick with `stroke-dashoffset` in `--motion-base`.
### Requirement 4: Hover, press and selection (A, B)
**User Story:** As a user, I want controls to answer my touch at once, so that I know the app heard me.
#### Acceptance Criteria
1. WHEN a pointer that can hover is over a control, THE SYSTEM SHALL transition its colours in `--motion-quick` `--motion-ease-out`, with the colour transitions defined only inside `@media (hover: hover)`.
2. WHEN a control that is not disabled is pressed, THE SYSTEM SHALL scale it to `--motion-press-scale` in `--motion-press` and release it in `--motion-quick`; the focus ring SHALL never be animated.
3. WHEN a selected or pressed state turns on or off, THE SYSTEM SHALL transition its colours (and the certificate box's fill and stroke width) in `--motion-quick`.
4. WHEN the user picks a tab in the nav, THE SYSTEM SHALL let the current tab's pill glide to the new tab during the tab transition (`view-transition-name: nav-current`), and only change colour where view transitions are missing.
### Requirement 5: Things appearing, panels and lists (C, D, E)
**User Story:** As a user, I want new things to appear where they belong and panels to open from the button I pressed, so that I can follow what changed.
#### Acceptance Criteria
1. WHEN a small thing appears in place, THE SYSTEM SHALL fade it in with a rise of `calc(var(--motion-rise) / -2)` in `--motion-base` `--motion-ease-out`; IF it pushes content below it, THEN THE SYSTEM SHALL wrap it in a `Disclosure`; a status line with reserved space SHALL only cross-fade its text.
2. WHEN a panel opens or closes, THE SYSTEM SHALL use a `Disclosure` right under the control that opens it; the control SHALL stay in place with `aria-expanded`, and focus SHALL move as it did before.
3. WHEN choosing another person in the tree, THE SYSTEM SHALL cross-fade the details content in `--motion-quick` without expanding the panel again.
4. WHEN a commit adds, removes or reorders people, THE SYSTEM SHALL run it as a `change` view transition in which each person card and tree card has a unique `view-transition-name` (`person-…`, `tree-…`, only during `change`), survivors slide to their new place, removed cards fade out and the tree lines cross-fade (`tree-lines`), in `--motion-base`.
### Requirement 6: Views and dialogs (F, G)
**User Story:** As a user, I want switching views and opening dialogs to feel quick and to show where I went.
#### Acceptance Criteria
1. WHEN the user picks a nav button, THE SYSTEM SHALL run a `tab` view transition: a root cross-fade in `--motion-tab`, with the header kept still under its own name.
2. WHEN the user goes one level deeper (Family Record Page, letters, "Show these relatives in the tree"), THE SYSTEM SHALL run a `push` transition: the new view slides in from `translateX(var(--motion-shift))` and fades in, the old one slides `calc(var(--motion-shift) / -2)` and fades out, in `--motion-page` `--motion-ease-out`; every Back SHALL run the reverse `pop`.
3. THE SYSTEM SHALL do every view change, scrolls included, inside the transition's `update`, and SHALL move content horizontally only in view-transition pseudo-elements.
4. WHEN a confirmation dialog opens, THE SYSTEM SHALL fade in its backdrop and bring the panel from `opacity 0; translateY(var(--motion-rise)) scale(var(--motion-zoom))` to rest in `--motion-base` `--motion-ease-out`; WHEN it closes, THE SYSTEM SHALL fade and scale it to `0.98` in `--motion-exit` `--motion-ease-in` with `transition-behavior: allow-discrete` on `display` and `overlay`; busy buttons SHALL fade to disabled in `--motion-quick`.
### Requirement 7: Values, loading and completion (H, I, J)
**User Story:** As a user, I want changing numbers, work in progress and finished work to be visible without flicker.
#### Acceptance Criteria
1. WHEN a shown number changes, THE SYSTEM SHALL show it with `ChangingText` and the number as `value`.
2. WHEN the machine replaces a field's value by re-reading a box, THE SYSTEM SHALL flash the input's background from `--ghost-soft` to its own colour over `--motion-flash`.
3. WHILE the record is saving, THE SYSTEM SHALL show "Saving…" only after `--motion-delay`; WHEN it is saved, THE SYSTEM SHALL fade in "Saved in this browser" with a `CheckMark`; button label swaps SHALL stay instant.
4. WHILE models download, THE SYSTEM SHALL show a bar driven by `transform: scaleX(value)` with `--motion-base` `--motion-linear` between updates, keep an accessible progress element with the real values, and show byte counts in `tabular-nums`.
5. WHILE work of unknown length runs, THE SYSTEM SHALL sweep a light across the bar (`--motion-sweep` `--motion-ease-in-out` `infinite`) only under `no-preference`, and show a still bar under reduced motion; WHILE one box is re-read, THE SYSTEM SHALL march a dashed outline around that box on the image (only under `no-preference`).
6. WHILE a view loaded on demand is on its way, THE SYSTEM SHALL fade in "Opening…" only after `--motion-delay`.
7. WHEN a new read finishes, THE SYSTEM SHALL bring in the field outlines and field cards in field order, staggered by `min(calc(var(--motion-i) * var(--motion-stagger)), var(--motion-stagger-max))`, once per read and never on re-render; WHEN a letter is copied, THE SYSTEM SHALL show the status with a `CheckMark`.
### Requirement 8: Errors, direct manipulation, scrolling, tree, print (K, L, M, N, O)
**User Story:** As a user, I want errors to be calm, dragging to follow my finger, jumps to show where they land, and paper to print still.
#### Acceptance Criteria
1. WHEN an error appears, THE SYSTEM SHALL bring it in like C (or D when it pushes content), never shake, and move the input's border colour to warning in `--motion-quick`.
2. WHILE the user draws a box, THE SYSTEM SHALL follow the pointer 1:1 and update the box at most once per animation frame; WHEN the window is resized, THE SYSTEM SHALL measure the tree at most once per frame and never animate card or line positions.
3. WHEN the app scrolls to something, THE SYSTEM SHALL use `scrollIntoView` with `scrollBehavior()`; a "When to ask" link SHALL scroll to its finding, move focus to its heading and flash its card; clicking a field box on the image SHALL scroll its field card into view (`nearest`) without moving focus.
4. WHEN a colour group is chosen in the tree, THE SYSTEM SHALL transition card background, text and shadow in `--motion-quick`, grow the group band with `scaleX` from the left in `--motion-base`, and fade cards back without opacity on text; WHEN cards are highlighted from a question, THE SYSTEM SHALL give their warning ring one soft glow (`box-shadow`, `--motion-develop`).
5. WHEN letters, elder questions or the Family Record Page are printed, THE SYSTEM SHALL show everything in its final state with no motion.
### Requirement 9: Interaction changes (U1–U5)
**User Story:** As someone saving an old certificate, I want to see my ancestor arrive in the family tree, so that the record feels alive and I know it was kept.
#### Acceptance Criteria
1. WHEN a commit goes through `App`, THE SYSTEM SHALL compute `freshPeople(before.family, after.family)` and keep it until the next commit or nav pick; cards of those people in the people list and the tree SHALL carry `data-fresh`, and SHALL develop from `opacity 0; filter: sepia(1) contrast(0.8)` (`new-dead`, `--motion-develop`), rise in (`new-living`, `--motion-base`) or flash (`changed`, `--motion-flash`) on mount only; no other card SHALL replay it.
2. WHEN "Add to my family" saves, THE SYSTEM SHALL open the Family tree with a `tab` transition, show `copy.review.added(name)` as a status line above the tree through a new `message` prop, let the fresh people develop in place, and after the transition scroll the first fresh tree card into view (`block: 'center', inline: 'center'`, `scrollBehavior()`).
3. THE SYSTEM SHALL hold the lazy views' loaders in `createPrefetcher`, prefetch a nav button's view on `pointerenter` and `focus`, and prefetch the tree on idle after the first paint.
4. WHEN "Saving…", "Loading your family record…" or "Opening…" would show, THE SYSTEM SHALL show it only after `--motion-delay`.
### Requirement 10: Performance and robustness (P)
**User Story:** As a user on any device, I want motion that never stutters, jumps or hides content.
#### Acceptance Criteria
1. THE SYSTEM SHALL animate only allowed properties, use filters only on fresh cards, and set `will-change` only while something animates, if at all.
2. THE SYSTEM SHALL keep reserved heights, never change a line's height in `ChangingText`, move in-page entrances only vertically, and never show a horizontal scrollbar during a transition.
3. THE SYSTEM SHALL use CSS transitions (not keyframes) for every reversible state (A–D, G, N), keyframes only for one-shot entrances (J, U1) and the loops (I), and show no element that hides again within one transition.
4. THE SYSTEM SHALL look and behave the same at 375 px and wide, in light and dark (candle-light) themes, with colours from the existing theme variables.
5. THE SYSTEM SHALL add no dependency and keep the build free of the 500 kB warning.
### Requirement 11: Tests, steering, scope and verification (K1, K4–K7)
**User Story:** As a reviewer, I want the language enforced by tests and written down, and evidence that it works.
#### Acceptance Criteria
1. THE SYSTEM SHALL test every R function with unit and property tests in `src/ui/motion/*.test.ts`, and SHALL test the M rules over every CSS file in `src/`.
2. THE SYSTEM SHALL add a `## Motion` section to `.kiro/steering/visual-style.md` (tokens, classes A–O in one line each, the rules of P, reduced motion), replace the old "fade in like old photographs" line with the develop-once rule, and add `src/ui/motion/` and `src/motion.css` to `.kiro/steering/structure.md`.
3. THE SYSTEM SHALL change only the K6 paths and leave `src/core/`, `src/content/` and the other listed paths unchanged; it SHALL not read or change `.claude/` or `.vercel/` and SHALL not commit.
4. THE SYSTEM SHALL pass `npm run typecheck`, `npm test -- --run`, `npm run build` (no 500 kB warning), `npm run validate:glossary`, `npm run check:copy` and `npm run check:repo`, record the complete inventory, the results and the browser checks in `design.md` → "Verification", and create an empty `STEP10_DONE` as the last action.
