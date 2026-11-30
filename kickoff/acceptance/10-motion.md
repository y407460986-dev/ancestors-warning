# Step 10 — motion: interface & acceptance criteria

> 中文说明：第 10 步给整个应用建立**一套动效语言**，把界面上所有"状态变化"都交代清楚。
> - **怎么找的：** 不按组件列，按状态变化找：出现、消失、移动、变大小、换内容、数字变化、按下、悬停、加载、完成、出错。现在几乎每一处都是瞬间跳变。整个项目只有一个"老照片淡入"动画，而且每次进页面都会对每个已故的人重放一遍，反而拖慢了最常用的操作。
> - **标准：** 动效用来解释发生了什么：东西从哪来、到哪去、和什么有关，不做装饰。同一类变化用同一条曲线和同一个节奏。要快、要轻；越常用的操作越快。动画进行中可以随时打断、反向接上。只动开销小的属性，不抖、不闪、不跳布局。尊重系统的"减少动态效果"设置，打印时不动。
> - **几处交互上的改动：**
>   - 读完证书、存入家族后，直接跳到家族树，让新记下的祖先像老照片显影一样出现在自己的位置上。这是演示视频的高光时刻。
>   - 展开的面板从按它的那个按钮下面展开。
>   - 各页面预先加载，切换不用等。
>   - "正在保存…"这类状态，只有慢的时候才显示，不会一闪而过。
> - 文案这一步不改。恐怖外观（第 11 步）会在这套动效语言上再加一层"闹鬼的阁楼档案"装扮。

## Why
Today almost every state change in the app jumps:
- views swap instantly;
- forms and panels pop in and out;
- dialogs appear at once;
- tree cards change colour in one frame;
- counts change without notice.

The only animation, `.fade-in-photo`, replays on every dead person each time a view is opened (900 ms, with a filter). That slows down the most repeated action.

This step gives the whole app **one motion language**, Apple-grade: quick, light, interruptible, explanatory. It also uses that language for every state change. Step 11 (the haunted costume) will build on it.

## K — How Kiro must do it
| ID | Requirement |
|---|---|
| K1 | **Spec workflow**: a new spec `.kiro/specs/motion/`.<ul><li>`requirements.md` (EARS).</li><li>`design.md` with:<ul><li>Correctness Properties;</li><li>a section **"State-change inventory"**: a table of *every* state change in the UI, each with file:line, its class (A–O below) and its treatment. Start from the list in S and add any others you find;</li><li>"Contract issues found";</li><li>"Verification".</li></ul></li><li>`tasks.md`, all checked.</li></ul> |
| K2 | A new module `src/ui/motion/` with the exact API of R (pure helpers), plus the React pieces of C (`Disclosure`, `ChangingText`, `CheckMark`, `usePresence`), re-exported from `src/ui/motion/index.ts`. Node built-ins and existing dependencies only: **no new dependencies, no animation library**. |
| K3 | All motion styles use the tokens of M:<ul><li>Put the tokens and the motion rules in a new `src/motion.css`, imported by `src/index.css`, so that Step 11 can restyle colours without touching motion.</li><li>No Tailwind motion utilities (`transition*`, `duration-*`, `ease-*`, `delay-*`, `animate-*`) in class names.</li><li>No `behavior: 'smooth'` and no `element.animate(` outside `src/ui/motion/`.</li><li>Remove `.fade-in-photo` and its keyframes, and remove the old reduced-motion rule that set every duration to `0.01ms`.</li></ul> |
| K4 | Tests:<ul><li>Unit and property tests for every R function (`src/ui/motion/*.test.ts`).</li><li>A test that enforces the M rules over every CSS file in `src/`: tokens only, allowed properties only, loops only under `no-preference`, print without motion. It keeps the motion language from drifting later.</li></ul> |
| K5 | Steering: `.kiro/steering/visual-style.md`:<ul><li>Add a section `## Motion` that states the language: the tokens, the classes A–O in one line each, the rules of P and the reduced-motion behaviour.</li><li>Replace the line "Ancestors fade in like old photographs when their record is confirmed" with the new rule (they develop once, when they are newly recorded).</li></ul>`.kiro/steering/structure.md`: add `src/ui/motion/` and `src/motion.css`. |
| K6 | **Only touch:**<ul><li>`.kiro/specs/motion/`</li><li>`src/ui/**`, `src/App.tsx`, `src/index.css`, the new `src/motion.css`</li><li>the two steering files (only K5)</li></ul>**Do not change** `src/core/`, `src/content/` (no copy changes in this step), `src/demo/`, `src/ocr/`, `src/storage/`, `src/data/`, `scripts/`, `public/`, `eval/`, `kickoff/`, `.kiro/hooks/`, package files, `vite.config.ts`, `vercel.json`, `index.html`.<br><br>Do not read or change `.claude/` or `.vercel/`. Do not commit. |
| K7 | **Commands.** `npm run typecheck`, `npm test -- --run`, `npm run build` (no 500 kB warning), `npm run validate:glossary`, `npm run check:copy` and `npm run check:repo` all pass.<br><br>**Record under "Verification":** the inventory is complete; the results of the commands; and, if you can run a browser, what you checked by hand (at least: a tab switch, a dialog, opening then closing a disclosure mid-animation, the tree colour filter, reading a sample certificate, saving it to the family). Claude will measure frame times and layout shifts in a browser.<br><br>**Last action:** create an empty `STEP10_DONE` in the repo root. |

## M — The motion language (tokens, exact)
Define these custom properties in a top-level `:root` rule, with **exactly** these values:

| Token | Value | Used for |
|---|---|---|
| `--motion-press` | `90ms` | press feedback going in |
| `--motion-quick` | `160ms` | small state changes: hover colours, toggles, chips, check marks, numbers |
| `--motion-base` | `240ms` | things appearing or expanding: messages, panels, dialogs |
| `--motion-exit` | `160ms` | things leaving or collapsing (exits are faster than entries) |
| `--motion-tab` | `160ms` | switching between sibling views from the nav (repeated often, so fast) |
| `--motion-page` | `280ms` | going one level deeper or back (push/pop) |
| `--motion-develop` | `700ms` | a newly recorded ancestor develops like a photograph (once) |
| `--motion-flash` | `900ms` | a highlight fading off a value or card that just changed |
| `--motion-sweep` | `1400ms` | one cycle of the "working" sweep in a progress bar |
| `--motion-delay` | `200ms` | wait before showing a loading or saving text (no flash for quick work) |
| `--motion-stagger` | `30ms` | step between items that appear as a group |
| `--motion-stagger-max` | `300ms` | the most any item in a group waits |
| `--motion-ease-out` | `cubic-bezier(0.22, 1, 0.36, 1)` | entering, settling, moving to rest |
| `--motion-ease-in` | `cubic-bezier(0.55, 0, 1, 0.45)` | leaving |
| `--motion-ease-in-out` | `cubic-bezier(0.65, 0, 0.35, 1)` | moving between two places on screen; the sweep |
| `--motion-linear` | `linear` | progress values |
| `--motion-rise` | `8px` | how far things travel when they appear |
| `--motion-shift` | `16px` | how far a view slides on push/pop |
| `--motion-press-scale` | `0.97` | scale of a pressed control |
| `--motion-zoom` | `0.96` | scale a dialog grows from |

**Reduced motion.** Inside `@media (prefers-reduced-motion: reduce)`, a `:root` rule sets:
- `--motion-rise: 0px`
- `--motion-shift: 0px`
- `--motion-press-scale: 1`
- `--motion-zoom: 1`
- `--motion-stagger: 0ms`
- `--motion-stagger-max: 0ms`

Fades and colour changes stay, since they do not move anything. Movement, zoom, staggering, looping sweeps and smooth scrolling go.

**Rules for every `transition*` and `animation*` declaration in any CSS file under `src/`:**
1. **Tokens only.** Times and curves come from the tokens only: no literal `ms`/`s` (other than `0s`/`0ms`), no `cubic-bezier(`, `linear(`, `steps(`, and no `ease`, `ease-in`, `ease-out`, `ease-in-out` or `linear` keywords. Token definitions (`--motion-*`) are the only place for literal values.
2. **Allowed properties.** Only these properties are transitioned or used in `@keyframes`:
   - `opacity`, `transform`, `translate`, `scale`, `rotate`, `filter`;
   - `color`, `background-color`, `border-color`, `outline-color`, `text-decoration-color`, `box-shadow`;
   - `fill`, `fill-opacity`, `stroke`, `stroke-opacity`, `stroke-width`, `stroke-dashoffset`;
   - `display`, `overlay`, `visibility`;
   - `grid-template-rows`, **only** in rules for `.disclosure`.

   Never use `all`, and never `height`, `width`, `top`, `left` or `margin`.
3. **Loops.** A looping animation (`infinite`) appears only inside `@media (prefers-reduced-motion: no-preference)`.
4. **Smooth scrolling.** `scroll-behavior: smooth`, if used at all, appears only inside `no-preference`. Programmatic scrolls use `scrollBehavior()` from R.
5. **Print.** `@media print` sets `animation: none !important` and `transition: none !important` on `*, *::before, *::after`. Every element must then show its final state: no entrance may leave content at `opacity: 0` on paper.

## R — Pure helpers (exact API, `src/ui/motion/index.ts`)
```ts
export const MOTION: {
  press: 90; quick: 160; base: 240; exit: 160; tab: 160; page: 280; develop: 700; flash: 900; sweep: 1400;
  delay: 200; stagger: 30; staggerMax: 300;
};                                                  // ms, equal to the CSS tokens (for code that needs a number)
export const EASE: {
  out: 'cubic-bezier(0.22, 1, 0.36, 1)'; in: 'cubic-bezier(0.55, 0, 1, 0.45)';
  inOut: 'cubic-bezier(0.65, 0, 0.35, 1)'; linear: 'linear';
};
export const DISTANCE: { rise: 8; shift: 16 };
export const SCALE: { press: 0.97; zoom: 0.96 };

export function prefersReducedMotion(): boolean;    // matchMedia('(prefers-reduced-motion: reduce)').matches;
                                                    // false when matchMedia is missing or throws
export function scrollBehavior(): ScrollBehavior;   // 'auto' when reduced, else 'smooth'

export type NumberDirection = 'up' | 'down' | 'none';
export function numberDirection(previous: number | null, next: number): NumberDirection;
  // 'none' when previous is null, either is not finite, or they are equal; 'up' when next > previous; else 'down'

export type PresenceState = 'open' | 'closing' | 'closed';
export type PresenceEvent = 'show' | 'hide' | 'exit-done';
export function nextPresence(state: PresenceState, event: PresenceEvent): PresenceState;
  // show → 'open' from any state (reopening while closing keeps the element: no remount);
  // hide: open → closing, closing → closing, closed → closed; exit-done: closing → closed, otherwise unchanged

export type ViewTransitionKind = 'tab' | 'push' | 'pop' | 'change';
export interface ViewTransitionDocument {
  startViewTransition?: (update: () => void) => { finished: Promise<unknown> };
  documentElement: { dataset: Record<string, string | undefined> };
  hidden?: boolean;
}
export function runViewTransition(update: () => void, kind: ViewTransitionKind, doc?: ViewTransitionDocument): void;

export function createPrefetcher<K extends string>(loaders: Record<K, () => Promise<unknown>>): (key: K) => void;
  // each loader is called at most once while its promise is pending or fulfilled; after it rejects (or throws),
  // the next call tries again; the returned function never throws and never leaves a rejection unhandled;
  // an unknown key does nothing

export type FreshKind = 'new-dead' | 'new-living' | 'changed';
export function freshPeople(before: Family, after: Family): Array<{ id: PersonId; kind: FreshKind }>;
  // in the order of Object.keys(after.people): an id not in before → 'new-living' if living or a placeholder,
  // else 'new-dead'; an id in both whose person differs (JSON of the person) → 'changed'; unchanged and removed
  // people are left out
```

**`runViewTransition` in detail.**
- `doc` defaults to `globalThis.document`.
- If there is no document, `startViewTransition` is not a function, or `doc.hidden` is true: call `update()` once and do nothing else.
- Otherwise:
  1. Set `doc.documentElement.dataset.motion = kind`.
  2. Call `doc.startViewTransition(() => flushSync(update))`. The browser calls this callback **later**, after it has captured the old state, so `update` must not run before that.
  3. When `finished` settles (fulfilled or rejected), delete `dataset.motion` only if it still equals `kind`, so a newer transition keeps its own mark.

**Consequence for callers:** everything that changes the view goes inside `update`, scrolls included. Code after the call runs before the update.

## C — React pieces (behaviour, in `src/ui/motion/`)
- **`usePresence(open: boolean, exitMs = MOTION.exit): { mounted: boolean; state: 'open' | 'closing' }`**
  - Built on `nextPresence`.
  - Keeps an element mounted while it plays its exit; `exit-done` fires after `exitMs`.
  - Showing it again during the exit reverses the CSS transition in place. It is never remounted.
- **`Disclosure`** (`{ open: boolean; children; id?; className? }`)
  - Renders `<div class="disclosure" data-state="open|closing">` around a single child wrapper, unmounted when closed.
  - Open: rows `0fr → 1fr` and opacity `0 → 1` (`--motion-base`, `--motion-ease-out`, through `@starting-style`).
  - Close: rows `1fr → 0fr` and opacity `1 → 0` (`--motion-exit`, `--motion-ease-in`).
  - Interruptible both ways. The inner wrapper clips (`min-height: 0; overflow: hidden`) only while animating, so focus rings are not cut off at rest.
- **`ChangingText`** (`{ text: string; value?: number }`)
  - Shows `text`. When it changes, the new text appears with opacity and a `0.35em` roll: from below when `numberDirection` says `up`, from above when `down`, a plain fade when `none`. Under reduced motion it is always a plain fade.
  - Duration `--motion-quick`.
  - Uses `tabular-nums` and does not change the line's height.
- **`CheckMark`**: an `aria-hidden` inline SVG tick whose stroke draws in with `stroke-dashoffset` (`--motion-base`) when it mounts.

## S — State changes and their treatment (the classes)
Each class has **one** treatment, used everywhere it applies. The places listed are the ones found in review; the inventory in `design.md` must cover these and any others.

| Class | State change | Treatment | Places |
|---|---|---|---|
| **A** | Hover; press | Hover: colours transition `--motion-quick` `--motion-ease-out`, only inside `@media (hover: hover)`, so touch never sticks.<br>Press: `transform: scale(var(--motion-press-scale))` on `:active` (not disabled) in `--motion-press`, released in `--motion-quick`.<br>The focus ring is instant (never animated). | every button, nav button, chip, tree card, link-styled control, the sample buttons |
| **B** | A selected or pressed state turns on or off | Colours transition `--motion-quick`.<br>**Nav:** the current tab's dark pill is one element that glides to the new tab during the tab transition (`view-transition-name: nav-current`). Without view transitions it just changes colour. | nav `aria-current`, colour-group chips `aria-pressed`, "Draw a box" `aria-pressed`, tree card `selected`, field card `selected`, the selected box on the certificate (fill and stroke width) |
| **C** | A small thing appears in place | Enters with opacity and a rise of `calc(var(--motion-rise) / -2)` → 0 in `--motion-base` `--motion-ease-out`, via `@starting-style`.<br>If it pushes content below it, it is wrapped in a `Disclosure` instead.<br>A status line whose space is already reserved (`min-h-6`) only cross-fades its text. | messages (`role=status` notices), alerts, "Please check" pill, "Reading this box…", draw-mode instruction, "Nothing was read in this box", sibling note, field errors, the "add yourself first" block, the "added" note, copy confirmation, the not-advice/reassurance lines in the tree banner |
| **D** | A panel expands or collapses | **`Disclosure`.** The control that opens a panel stays where it is: it becomes the panel's header, with `aria-expanded`, and the panel expands right under it. Focus moves as today. | "Add a relative" (button stays, form expands under it); person card "Edit" (form expands under the buttons); "Add an illness or cause of death"; editing one illness (form expands under its row); tree person details (expands under the tree; choosing another person cross-fades the content with `--motion-quick`, no re-expand); the "Show these relatives" banner; "Add to my family" → review; the fictional-example banner (shown/cleared); the broken-record panel |
| **E** | A list gains, loses or reorders items | `runViewTransition(update, 'change')`. While `data-motion="change"`, each person card in the people list and each tree card has a unique `view-transition-name` (a valid ident made from the person id: `person-…` in the list, `tree-…` in the tree; names exist **only** during `change`). Survivors slide to their new place; a new card enters (see J); a removed card fades out; the tree lines cross-fade (`tree-lines`). Duration `--motion-base`. | add relative, delete person, add/remove an illness (card height changes), import a record, show/clear the example family, delete everything |
| **F** | The view changes | `runViewTransition(update, kind)`:<ul><li>**`tab`** (nav buttons): root cross-fade in `--motion-tab`. The header has its own name, so it stays still.</li><li>**`push`** (open Family Record Page, open letters, "Show these relatives in the tree"): the new view slides in from `translateX(var(--motion-shift))` and fades in; the old one slides `calc(var(--motion-shift) / -2)` and fades out; `--motion-page`, `--motion-ease-out`.</li><li>**`pop`** (every Back): the reverse.</li></ul>The scroll to top happens inside `update`. Horizontal movement is allowed only in view-transition pseudo-elements. | `go()`, `openRecord`, `openLetters`, `showInTree`, both Back buttons, certificate saved |
| **G** | A dialog opens or closes | Native `<dialog>`.<ul><li>**Open:** backdrop fades in; panel goes from `opacity 0; translateY(var(--motion-rise)) scale(var(--motion-zoom))` to rest in `--motion-base` `--motion-ease-out` (`@starting-style`).</li><li>**Close:** opacity and `scale(0.98)` in `--motion-exit` `--motion-ease-in`, with `transition-behavior: allow-discrete` on `display` and `overlay`.</li></ul>Busy buttons fade to disabled in `--motion-quick`. | `ConfirmDialog` (all five uses) |
| **H** | A value or text changes in place | **Numbers:** `ChangingText` with the number as `value`.<br>**A value the machine replaced** (re-read of a box): the input flashes, background from `--ghost-soft` to its own colour, over `--motion-flash`.<br>**Save status:** "Saving…" appears only after `--motion-delay` (no flash for quick saves); "Saved in this browser" fades in with a `CheckMark`.<br>Button label swaps ("Draw a box" ↔ "Cancel drawing", "Choose a file" ↔ "Choose another") stay instant; their colour change carries the feedback. | people count, "N answers need checking", the colour-group status, the save status line, a re-read field |
| **I** | Loading and progress | **Model download:** a visual bar driven by `transform: scaleX(value)` with `--motion-base` `--motion-linear` between updates (keep an accessible `role="progressbar"`/`<progress>` with the real values); byte counts use `tabular-nums`.<br>**Indeterminate work** (starting, reading the page): a light sweep across the bar, `--motion-sweep` `--motion-ease-in-out` `infinite`, only under `no-preference`; under reduced motion a still bar.<br>**Re-reading one box:** that box on the image shows a moving dashed outline (`stroke-dashoffset` loop, `no-preference` only).<br>**Lazy views:** the "Opening…" fallback fades in only after `--motion-delay`, and views are prefetched (see U3). | `ProgressPanel`, `CertificateImage`, `ViewLoading`, the load status line |
| **J** | Work completes | **A new read:** the field outlines on the image and the field cards appear in field order, staggered by `min(calc(var(--motion-i) * var(--motion-stagger)), var(--motion-stagger-max))`. This happens once per read, never on re-render.<br>**Fresh people:** see U1.<br>**Copied:** status with `CheckMark`. | reader result, certificate saved, copy a letter, export/import/delete messages |
| **K** | Errors | Like C (or D when it pushes content). **No shaking.** The input's border colour moves to warning in `--motion-quick`. | every `role=alert`, field errors, OCR errors, copy failed, import invalid |
| **L** | Direct manipulation | Follows the pointer 1:1, with no transition on geometry.<br>**Drawing a box:** pointer moves update the box at most once per animation frame.<br>**Tree window resize:** the re-measure runs at most once per frame. Cards and lines never animate their positions on resize. | `CertificateImage` drawing, `FamilyTreeView` resize |
| **M** | Scrolling to something | `element.scrollIntoView({ behavior: scrollBehavior(), block: 'nearest' or 'start' })`.<br>**"When to ask" links:** scroll smoothly to the finding, move focus to its heading, and flash its card (`--motion-flash`) so the eye finds where it landed.<br>**Clicking a field box on the image:** scrolls its field card into view (`nearest`, no focus change, so no phone keyboard pops up). | `CertificateReview` heading, "When to ask" links, field box click, tree details panel, the fresh tree card (U1) |
| **N** | Tree states | **Colour filter:** card background, text and shadow transition `--motion-quick`. The group's top band grows with `scaleX` from the left (`--motion-base`). Faded cards fade back without using opacity on text (keep D5 of Step 08).<br>**Highlight from a question:** the marked cards' warning ring appears with a single soft glow (`box-shadow`, `--motion-develop`, once). | `TreePersonButton`, `FamilyTreeView` |
| **O** | Print | No motion; everything in its final state (rule 5). | letters, elder questions, Family Record Page |

## U — Interaction changes (part of this step)
- **U1 Fresh people develop once.**
  - Every commit that goes through `App` computes `freshPeople(before.family, after.family)` and keeps the result until the next commit or nav pick.
  - Cards of those people carry `data-fresh="new-dead" | "new-living" | "changed"`:
    - `new-dead`: develops from `opacity 0; filter: sepia(1) contrast(0.8)` to normal in `--motion-develop`;
    - `new-living`: rises in (`--motion-base`);
    - `changed`: flashes (`--motion-flash`).
  - This applies to people-list cards and tree cards. The animation plays on mount only. No other card ever replays it, so revisiting a view is instant.
- **U2 The certificate lands in the tree.**
  - After "Add to my family" saves, the app opens **Family tree** (`tab` transition) instead of "My family".
  - The tree shows the existing message `copy.review.added(name)` as a status line above it. This needs a `message` prop; no new copy.
  - The fresh people develop in their places.
  - After the transition, the first fresh tree card is scrolled into view (`block: 'center', inline: 'center'`, `scrollBehavior()`).
- **U3 Views are instant.**
  - `createPrefetcher` holds the loaders of the lazy views (tree, record, elders, letters, reader).
  - A nav button prefetches its view on `pointerenter` and `focus`.
  - After the first paint, the tree is prefetched on idle (`requestIdleCallback`, or a timeout where it is missing).
- **U4 Panels open from their controls**: see class D.
- **U5 No flashes for quick work**: "Saving…", "Loading your family record…" and "Opening…" appear only after `--motion-delay`.

## P — Performance and robustness
- Animate only the M properties. `will-change` only while something animates, if at all. Filters (`sepia`, `contrast`) only on fresh cards.
- **Long lists stay at full frame rate.** The example family's people list with every card open, and a 40-person family, must stay at full frame rate during a `change` transition. Claude measures it.
- **No layout jumps.**
  - Reserved heights stay reserved.
  - `ChangingText` never changes line height.
  - In-page entrances move only vertically.
  - No horizontal scrollbar ever appears during a transition.
- **No flashes.** No element shows and then hides within one transition. Lazy fallbacks are delayed (U5).
- **Interruptible.** CSS transitions, not keyframes, for every reversible state (A–D, G, N), so a second action mid-way continues from where it is. Keyframes are only for one-shot entrances (J, U1) and the loops (I).
- **Same in every setting.** Phone width (375 px), narrow and wide windows, light and dark (candle-light) themes. Colours come from the existing theme variables.
- Bundle: no 500 kB warning. The motion module is small.

## Acceptance (Claude runs)
1. **Spec and paths.**
   - The spec is shaped as in K1, with a complete "State-change inventory".
   - The diff touches only the K6 paths.
   - `src/content/` and `src/core/` are unchanged.
2. **Commands.** The six commands of K7 pass.
3. **Hidden suite.** It covers:
   - every R function, exactly as specified (unit and property tests);
   - the M rules over every CSS file: tokens and exact values, reduced-motion values, no literal times or curves, allowed properties only, rows only in `.disclosure`, loops and smooth scroll only under `no-preference`, print without motion;
   - no Tailwind motion utilities, no smooth scroll or `.animate(` outside `src/ui/motion/`;
   - `.fade-in-photo` gone, `data-fresh` wired, `runViewTransition` used in `App.tsx`;
   - the steering `## Motion` section;
   - the Step 02–09b suites again.
4. **In the browser** (Claude).
   - Every class A–O, in light and dark, at 375 px and wide.
   - Interrupting a disclosure and a dialog mid-way.
   - Reduced motion.
   - Frame times and layout shifts measured during tab switches, a `change` transition on a long list, the colour filter, and the reader's result.
   - Print preview of letters and the record page.
