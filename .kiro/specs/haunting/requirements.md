# Requirements Document
## Introduction
Step 11 dresses the whole app as a haunted house for the Costume Contest category: a dark house where the only light is the candle the user holds (the pointer), the ancestors hang on the walls as portraits, and the ones whose records are part of a question for the doctor open their eyes and follow the candle. Every spooky element tells the user something: open eyes = part of a question for your doctor; a linen cloth = not recorded yet; silver = died, warm = living; a face pressing through the paper = how many answers are checked; the candle going out and a new face when it relights = the person just saved and where they belong.

Before the costume, the open issue P1 of Step 10 is fixed: a `change` transition on a long list names only the cards near the middle of the view.

The faces are pure maths (R): heights and paleness are baked once into bytes in a worker, and each frame only lights them (one WebGL program, or a CPU fallback). Nothing is a picture file, nothing leaves the browser, and the medical pages stay plain.

Sources of truth:
- The contract (K, P1, E, L, F, R, C, S, T): #[[file:kickoff/acceptance/11-haunting.md]]
- Open issue P1: #[[file:kickoff/acceptance/10-motion.result.md]]
- Target pictures: `kickoff/acceptance/11-haunting/night-*.jpg`, `day-*.jpg`
- Visual style (updated by this step): #[[file:.kiro/steering/visual-style.md]]
- Medical safety (no copy changes except T): #[[file:.kiro/steering/medical-safety.md]]
- Privacy: #[[file:.kiro/steering/privacy.md]]
## Glossary
- **THE SYSTEM**: the app after this step: `src/ui/haunt/`, `src/content/haunting.ts`, the screens in `src/ui/`, `src/App.tsx`, `src/main.tsx`, `src/index.css`, `src/motion.css` and `index.html`.
- **Pure file**: one of `heights.ts`, `look.ts`, `bake.ts`, `shade.ts`, `scene.ts`, `lamp.ts`, `shader.ts` in `src/ui/haunt/`.
- **Face units**: the coordinates of R: x to the right, y up, the middle of the face near (0, 0), the eyes at (±0.235, 0.112).
- **Picture**: one of `face`, `cloth`, `cloth-breath`, `paper`, `paper-face`.
- **Baked bytes**: the RGBA bytes `bake()` returns: R/G the surface normal, B the height, A the paleness.
- **Portrait**: the `Portrait` component: an oval picture of one person in a wooden frame with a brass line.
- **Watcher**: a person in `watchersOf(evaluateRules(family), highlight ids)`.
- **Candle**: the light at the pointer position (or drifting near the middle of the page before any pointer).
- **Lamp**: `night` (the default) or `day`, kept in `<html data-lamp>` and in `localStorage` under `ancestors-warning.lamp`.
- **Blackout**: the 2.2 s scene of `blackoutAt` after a certificate is saved: the candle goes out, every dead portrait opens its eyes, and the new person's cloth becomes a face.
- **Stage**: the single `requestAnimationFrame` loop that draws every picture on screen.
- **Motion welcome**: the user setting is `prefers-reduced-motion: no-preference`.
- **Medical pages**: the questions page, the Family Record Page, the letters, the glossary notes and the draft notes.
## Requirements
### Requirement 1: The long list fix (P1)
**User Story:** As a user with a large family, I want a list change to stay smooth, so that renaming one of 40 people does not freeze the page.
#### Acceptance Criteria
1. WHEN `nearestInView(boxes, viewHeight, max = 12)` is called with a finite, positive `viewHeight` and `max ≥ 1`, THE SYSTEM SHALL return, in ascending order, the indexes of at most `max` boxes with `bottom > 0` and `top < viewHeight`, choosing those whose middle is nearest the middle of the view first and the lower index on a tie.
2. IF `viewHeight` is not finite or not positive, or `max < 1`, THEN `nearestInView` SHALL return `[]`.
3. WHEN `runViewTransition(update, 'change')` runs with view transitions, THE SYSTEM SHALL set `data-vt` on the `.person-card` and `.tree-card` elements that `nearestInView` picks once before the old state is captured and again inside the callback after `update`, keep every earlier mark, and remove all marks when the transition finishes.
4. IF the document has no `querySelectorAll`, THEN `runViewTransition` SHALL skip the marks and otherwise behave as in Step 10; for the kinds `tab`, `push` and `pop` it SHALL set no marks.
5. THE SYSTEM SHALL give per-card `view-transition-name`s only to `[data-vt]` cards during `change`; `tree-lines` SHALL keep its name, and every other card SHALL cross-fade with the page.
### Requirement 2: Night and daylight (L)
**User Story:** As a user, I want a dark house by default and a daylight version on request, so that I can read comfortably in either.
#### Acceptance Criteria
1. THE SYSTEM SHALL define every token of L with exactly its night value in `:root` and its day value in `:root[data-lamp='day']`, plus `--brass` (`#a9803f` / `#7d5c17`) and `--wood` (`#2a1d12` / `#4a3524`), with `color-scheme: dark` / `light`, and SHALL contain no `prefers-color-scheme` rule.
2. THE SYSTEM SHALL meet, in both lamps: `ink`, `ink-soft`, `warning`, `ghost` at least 4.5:1 on `page` and `card`; `ink` and `ink-soft` on `ghost-soft`, `warning` on `warning-soft`, `page` on `ink` and every `group-*` on `card` at least 4.5:1; `rule` and `focus` at least 3:1 on `page` and `card`.
3. WHEN the app starts, `main.tsx` SHALL set `<html data-lamp>` before the first render: the stored lamp when one was chosen, else `day` IF `prefers-contrast: more` matches, else `night`.
4. WHEN the user presses the lamp switch, THE SYSTEM SHALL change the lamp in a Step 10 `tab` cross-fade, store it in `localStorage` (`ancestors-warning.lamp`) and never send it anywhere.
5. `readLamp(storage)` SHALL return `'day'` only for the stored value exactly `'day'`, and `'night'` otherwise, also WHEN reading throws; `writeLamp(storage, lamp)` SHALL never throw; `otherLamp` SHALL return the other lamp.
### Requirement 3: The heading font (F)
**User Story:** As a reader, I want an old-style heading face that never makes the body text harder to read, so that the costume stays readable.
#### Acceptance Criteria
1. THE SYSTEM SHALL declare two `@font-face` rules for `'IM Fell English'` (weight 400, normal and italic, `src: url('/fonts/im-fell-english/…') format('truetype')`, `font-display: swap`) and preload the roman file in `index.html` (`rel="preload" as="font" type="font/ttf" crossorigin`); no font request SHALL leave the site and the files in `public/fonts/im-fell-english/` SHALL stay unchanged.
2. `--font-display` SHALL start with `'IM Fell English'` followed by the old stack, and SHALL be used only for h1–h3 headings, the tagline and people's names, at 18 px or more, at weight 400 with no synthesized bold.
3. Buttons, labels, legends, form text, chips and all medical text SHALL use the body font; `font-display` SHALL be removed from the button and label classes.
4. THE SYSTEM SHALL set `html { font-variant-numeric: lining-nums }` and a fixed line height on h1–h3, so the page does not jump when the font arrives.
### Requirement 4: Heights (R, `heights.ts`)
**User Story:** As a developer, I want the shape of every face, cloth and paper to be exact pure maths, so that the reference and the app agree to 1e-9.
#### Acceptance Criteria
1. THE SYSTEM SHALL export `smooth`, `bump`, `hash2`, `noise`, `fbm`, `faceHeight`, `bodyHeight`, `hairHeight`, `clothHeight`, `paperHeight` and the type `FaceShape` with exactly the formulas of R; every result SHALL match the reference to 1e-9.
2. `smooth(a, b, x)` SHALL clamp `(x−a)/(b−a)` to 0..1 and return `t²(3−2t)`, also WHEN `a > b`.
3. `faceHeight` SHALL return 0 WHERE `r < −0.6`; `clothHeight` SHALL return 0 WHERE `on` is 0 and never a negative height; `paperHeight` SHALL return only the paper grain WHEN `amount` is 0.
4. The pure files SHALL use no randomness, no clock, no DOM and no network.
### Requirement 5: Looks (R, `look.ts`)
**User Story:** As a family member, I want every ancestor to keep the same face, chosen only from facts that are not about illness, so that a face never says anything about a disease.
#### Acceptance Criteria
1. `seedOf(id)` SHALL be the 32-bit FNV-1a hash over the UTF-16 code units of `id`, divided by 2³².
2. `portraitKind(person)` SHALL return `'covered'` for a placeholder (whatever `living` says), else `'living'` or `'dead'`.
3. `portraitLook(person)` SHALL return `{ kind, seed: seedOf(id), gaunt, woman, beard }`: `woman` for sex female or (sex unknown and `seed < 0.5`); `gaunt` 0.12 for the living and 0.95 otherwise; `beard` only for a dead man born before 1900 (or, with no birth year, died before 1930) with `(seed·7) mod 1 < 0.6`.
4. A look SHALL never depend on the person's illnesses, name, birthplace or sources; `look.ts` SHALL be the only pure file that reads a person.
5. `eyesOf(kind, watching, blackout)` SHALL return `closed` for covered, `open` for living, and for dead `staring` WHEN watching or in the blackout, else `closed`; `EYE_OPENNESS` SHALL be `{ closed: 0, open: 0.82, staring: 1.45 }`.
### Requirement 6: Baking (R, `bake.ts`)
**User Story:** As a developer, I want each picture baked once into bytes, so that a frame only has to light it.
#### Acceptance Criteria
1. `heightAt(picture, look, x, y)` and `paleAt(picture, look, x, y)` SHALL follow R exactly (the face steps 1–5 in order).
2. `bake({ picture, look, width, height, scale, centerX, centerY })` SHALL return `width·height·4` RGBA bytes, row 0 at the top, pixel (i, j) at the face point `((i+0.5−width/2)·step + centerX, (height/2−j−0.5)·step + centerY)` with `step = scale/height`.
3. FOR each pixel, `bake` SHALL take central differences of `heightAt` one pixel either side (the slope per face unit, y up), `len = hypot(dx, dy, 1)`, and write R = `0.5−0.5dx/len`, G = `0.5−0.5dy/len`, B = `height/1.02`, A = `paleAt`, each clamped to 0..1 and rounded to 0..255, within 1 of the reference.
### Requirement 7: Lighting (R, `shade.ts`, `shader.ts`)
**User Story:** As a user, I want one candle to light every face the same way with or without WebGL, so that the house looks the same on every computer.
#### Acceptance Criteria
1. `shade(baked, options)` SHALL return opaque RGBA bytes of `width·height` pixels, lighting each pixel by steps 1–5 of R (falloff, a 6-step shadow, direct and under light, eyes, tone).
2. WHERE `open` is a number of at least 0.05, THE SYSTEM SHALL draw the eye opening between the lids (`top = 0.052·open·w`, `bottom = −0.038·open·w`, `|ex| ≤ 0.122`) with a white, an iris of radius 0.05 that moves with the gaze by (0.052, 0.030), a pin-point pupil (0.011–0.015 silver, 0.020–0.024 warm) and a dark lash line; silver irises SHALL be pale and keep a glint in the dark, warm ones dark.
3. `FRAGMENT` and `VERTEX` SHALL be one WebGL 1 program that lights the same way and also mixes two baked pictures (`uMix`), slides the texture by `gaze·(h−0.25)·0.34/units`, masks portraits to an oval with a darker rim, eats the rim of silver pictures a little and adds film grain that changes 12 times a second.
4. `FRAGMENT` SHALL only read the baked bytes: exactly one loop of at most 8 steps, no noise functions, no `pow`, and one `uniform sampler2D` line.
### Requirement 8: Scene maths and the lamp (R, `scene.ts`, `lamp.ts`)
**User Story:** As a developer, I want the timing, light position and frame decisions as pure functions, so that they can be tested without a browser.
#### Acceptance Criteria
1. `approach(current, goal, dtMs, tauMs)` SHALL return `current` WHEN `dtMs` is not above 0, else `current + (goal−current)(1−exp(−dtMs/tauMs))`, and exactly `goal` WHEN within 0.001 of it.
2. `lightIn(box, pointer, scale, centerX, centerY)` SHALL return the pointer in the picture's face units (`unit = scale/box.height`, y up); `gazeTo(box, pointer, reach = 320)` SHALL return the offset from the box's middle divided by `reach`, each axis clamped to −1..1, y up.
3. `watchersOf(findings, highlighted)` SHALL return the highlighted ids WHEN there are any, else every `relatives[].personId` of every finding.
4. `faceAmount(answers, needChecking)` SHALL return 0 unless `answers > 0`, else the checked share clamped to 0..1.
5. `BLACKOUT` SHALL be `{ dim: 500, dark: 900, relight: 800, total: 2200 }` and `blackoutAt(ms)` SHALL return `{ phase, lit, eyes, reveal }`: dim (lit 1→0, no eyes, reveal 0), dark (0, eyes, 0), relight (lit and reveal 0→1 linearly, eyes), done (1, no eyes, 1), with times before 0 counted as 0.
6. `needsFrame(state)` SHALL be false WHEN the page is hidden, nothing is on screen or motion is reduced; true in a blackout, while settling or within 1500 ms of the pointer; otherwise true only WHEN breathing and at least 48 ms have passed since the last draw.
### Requirement 9: One renderer, one stage, baking off the page (C)
**User Story:** As a user on an old laptop, I want the house to stay smooth, so that the candle never stutters.
#### Acceptance Criteria
1. `renderer.ts` SHALL hold the app's only `getContext('webgl')`: one canvas off the page with `preserveDrawingBuffer`, shared by every picture, each portrait copying from it into its own 2D `<canvas aria-hidden="true">`.
2. IF WebGL is missing, or WHEN the context is lost (the default prevented), THEN THE SYSTEM SHALL draw each picture once per change with `shade()`.
3. THE SYSTEM SHALL bake in `bake.worker.ts` through `new Worker(new URL('./bake.worker.ts', import.meta.url), { type: 'module' })`, cache bytes by everything that changes them, and bake on the main thread when idle IF the worker cannot start.
4. Until a picture is ready its frame SHALL be dark at its final size; THEN it SHALL fade in with the motion tokens, with no layout shift.
5. THE SYSTEM SHALL draw with a single `requestAnimationFrame` loop only WHEN `needsFrame` says so, measure boxes once per frame, read the pointer in one passive listener and never set React state per frame.
6. WITH no pointer yet, the candle SHALL drift slowly near the middle of the page; on touch it SHALL stay where it was last touched.
7. WHILE motion is reduced, THE SYSTEM SHALL run no loop and draw each picture once per change with the light at (0.6, 0.9), no gaze and eyes simply open or closed.
### Requirement 10: The pieces (C)
**User Story:** As a user, I want the portraits, the covered face, the paper face, the lamp switch and the flame to behave the same wherever they appear.
#### Acceptance Criteria
1. `Portrait` (`person`, `watching`, `size`, `dimmed`) SHALL be an oval in a wooden frame with a thin brass line, 150 × 196 px for `tree` and 76 × 99 px for `list` (60 × 78 below 420 px), baked at 160 × 208 with scale 2.28 and centre (0, 0.1), lit with `lit` 1.1 (+0.18 for the living) × flicker, `ambient` dead 0.3 / covered 0.5 / living 0.42 at night and 0.95 by day, `lit × 0.25` and `ambient × 0.35` WHEN dimmed, a warm tone for the living and silver otherwise, gaze, eyelids and reveal moving with `approach` (tau about 180 ms), watchers looking at the candle and others straight ahead.
2. `CoveredFace` SHALL be the breathing cloth behind the header at night only: `cloth` and `cloth-breath` (seed 0.4, 400 × 220, scale 2.5, centre (0, −0.35)) mixed by `0.5 + 0.5·sin(1.25·seconds)`, drawn at half resolution and turning towards the candle; WITH no people the header SHALL be about 30 rem tall with the title below the face on a scrim that reaches the page colour; otherwise the scene SHALL sit behind the normal header with its light × 0.38, the header text at least 4.5:1 and the header not growing.
3. `PaperFace` (`amount`) SHALL be a sheet 220 px high (260 px from 640 px) with the face on the right, or centred WHEN the sheet is narrower than 2.6 face units, mixing `paper` and `paper-face` by `amount`, which moves with `approach` (tau 400 ms).
4. `LampSwitch` SHALL be a 44 px text button in the header whose words say what it switches to.
5. The flame (`.haunt-flame`) SHALL follow a fine pointer over the header scene and the tree only, at night, WHEN motion is welcome, with `pointer-events: none`, hidden over controls, and flicker with `--motion-sweep` and `--motion-ease-in-out` under `no-preference` only.
### Requirement 11: Where everything goes (S)
**User Story:** As a user, I want each spooky element exactly where it helps, so that it tells me something useful.
#### Acceptance Criteria
1. The header SHALL hold `CoveredFace` and `LampSwitch`; the nav, title and status line SHALL keep their words and order.
2. Each person in My family SHALL show a `list` portrait beside the name; each person in Ask your elders SHALL show one too, not printed.
3. The tree SHALL be the dark wall: each `TreePersonButton` a `tree` portrait on the left and its text on the right with no card box; `CARD` SHALL be 328 wide (`gapX` 16, smallest height 214) and the whole tree SHALL still share one height.
4. Watchers SHALL be `watchersOf(evaluateRules(family), highlight ids)`; a watching card that is not highlighted SHALL also show `copy.card.watching`, a highlighted one SHALL keep "Behind this question".
5. In the tree, me SHALL get a wider frame line in `--focus`, the selected person `--ghost-soft` behind the text, a placeholder its words, a faded person a dimmed portrait and soft ink, and a chosen group its band; above the tree a small legend SHALL show the three lines of `copy.tree`.
6. WHEN the chosen person is behind any finding, the person details SHALL show `copy.details.heading`, the titles of those findings and the button `copy.details.open`, which opens Questions for your doctor at that finding (scroll, focus, flash).
7. WHILE the whole page is read, the progress panel SHALL show a `PaperFace` with `amount` 0.25 × the downloaded share while downloading, 0.3 while starting and 0.45 while reading; above the answers a `PaperFace` SHALL show `0.45 + 0.55·faceAmount(answers, need checking)` with the line `copy.paper.check`.
8. WHEN the tree opens with a newly recorded dead person (including a placeholder that now has a name) at night, with motion welcome and WebGL, THE SYSTEM SHALL play the blackout once: `blackoutAt` drives the candle, every dead portrait's eyes and the new portrait's change from cloth to face; the page behind dimmed by at most 45 %, the "added" status line there from the start, no Step 10 develop on that card; any key, press, wheel or touch SHALL end it at once.
9. IN daylight, with reduced motion or without WebGL, THE SYSTEM SHALL play no blackout and the new portrait SHALL just cross-fade.
10. At night the dialog backdrop SHALL be `rgb(0 0 0 / 0.78)`.
11. WHEN printing, `.haunt` SHALL be `display: none`, with no portraits, scenes, flame or dark colours, and the printed pages SHALL look as before.
### Requirement 12: What must never happen (E)
**User Story:** As a grieving family member, I want the costume to stay kind, so that it never frightens or misleads me.
#### Acceptance Criteria
1. THE SYSTEM SHALL have no jump scares: nothing appears suddenly, rushes at the viewer or makes a sound, and every light change takes at least 500 ms (the blackout) or uses the Step 10 tokens.
2. The candle SHALL flicker by at most 10 % and nothing SHALL blink more than three times a second.
3. THE SYSTEM SHALL draw no skulls, blood, wounds or graves, and never choose, age or colour a face because of an illness.
4. The medical pages SHALL carry no portraits or scenes.
5. Text SHALL never be darkened below 4.5:1, not even in the blackout, and never drawn over a lit face.
6. Everything a face says SHALL also be said in text.
### Requirement 13: Copy, steering and checks (T, K)
**User Story:** As the team, I want the new words in one reviewed place and every earlier rule kept, so that the costume does not break anything.
#### Acceptance Criteria
1. `src/content/haunting.ts` SHALL export `hauntingCopy` with exactly the words of T, pass `check:copy`, and no other copy SHALL change.
2. Every Step 10 motion rule SHALL still hold: times and curves from the tokens only, only allowed properties, loops only under `no-preference`, no Tailwind motion utilities, print without motion; `src/motion.css` SHALL only gain `.haunt*` rules and the P1 change.
3. `.kiro/steering/visual-style.md` SHALL describe the new look (dark house, candle, portraits, cloth, `data-lamp`, `src/ui/haunt`, `prefers-reduced-motion`, E) and keep the "Spooky is the costume" line and `## Motion`; `structure.md` SHALL list `src/ui/haunt/` and `src/content/haunting.ts`.
4. Only the K6 paths SHALL change, no dependency SHALL be added, nothing SHALL be committed, and `npm run typecheck`, `npm test -- --run`, `npm run build` (no 500 kB warning), `npm run validate:glossary`, `npm run check:copy` and `npm run check:repo` SHALL all pass; the last action SHALL create an empty `STEP11_DONE`.
