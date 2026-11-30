# Design Document: haunting
## Overview
Step 11 turns the app into a dark house lit by one candle. The work has five parts, built in this order:

1. **P1, the long list.** `nearestInView` picks at most 12 cards near the middle of the view; only those get a `view-transition-name` during a `change`, so a 40-person list is no longer captured card by card.
2. **L and F, the house itself.** Night colours by default and daylight on request (`<html data-lamp>`, a lamp switch, `localStorage`), IM Fell English for headings and names only.
3. **R, the pure maths** in `src/ui/haunt/`: heights and paleness of faces, cloth and paper (`heights.ts`), who looks like what (`look.ts`), baking into bytes (`bake.ts`), the light on the CPU (`shade.ts`) and on the GPU (`shader.ts`), scene timing (`scene.ts`), the lamp (`lamp.ts`).
4. **C, the pieces**: one WebGL renderer, a baking worker, one stage loop, and the React parts `Portrait`, `CoveredFace`, `PaperFace`, `LampSwitch`, `HauntLayer` (flame and blackout veil).
5. **S, the places**: the header, My family, the tree (the dark wall), the person details, the reader, Ask your elders, the blackout after saving a certificate, dialogs, print.

The faces are never pictures: everything is computed from R. A face is chosen from the person's id, sex, living state, placeholder state and birth/death years only, never from illnesses, names or places. The medical pages carry no portraits or scenes. No new dependency; `src/core/` and the other paths outside K6 are unchanged.
## Architecture
```
main.tsx ── startLamp(storage, prefers-contrast) → <html data-lamp="night|day"> before render
App.tsx
 ├─ header.site-header ── CoveredFace (night, not on medical pages) · title · tagline · nav · status · LampSwitch
 ├─ HauntLayer ── .haunt-flame (one) · .haunt-veil (blackout dimming)
 ├─ FamilyPage → PersonCard ── Portrait size="list"
 ├─ FamilyTreeView (.tree-wall) ── legend · TreePersonButton ── Portrait size="tree" (watching, dimmed, reveal)
 │                                └─ PersonDetails ── findings of this person → "Open Questions for your doctor"
 ├─ ReaderView → CertificateReader ── ProgressPanel ── PaperFace(amount by stage)
 │                                 └─ answers ── PaperFace(0.45 + 0.55·faceAmount) · copy.paper.check
 └─ ElderQuestionsView ── Portrait size="list"

src/ui/haunt/
 pure (R): heights.ts → look.ts, bake.ts → shade.ts; scene.ts; lamp.ts; shader.ts (GLSL strings)
 bake.worker.ts ← bake-client.ts (cache by key; main-thread fallback when idle)
 renderer.ts  (the only WebGL context; shade() fallback)
 stage.ts     (one rAF loop: measure → needsFrame → approach → draw; pointer, drift, blackout, flame, veil)
 lamp-store.ts (useLamp / setLamp: dataset + localStorage + subscribers)
 Portrait.tsx · CoveredFace.tsx · PaperFace.tsx · LampSwitch.tsx · HauntLayer.tsx · index.ts
```
- **Bake once, light every frame.** A picture's shape (normal, height, paleness) is baked into RGBA bytes in a worker, 50–150 ms each, cached by everything that changes them. A frame only lights those bytes: the WebGL program reads at most 16 texels per pixel (two pictures, one 6-step shadow loop), so ten portraits and the header stay well inside a frame on an Intel HD 5500.
- **One context, many canvases.** `renderer.ts` owns one off-page WebGL canvas (`preserveDrawingBuffer: true`). For each picture it sets the viewport to the picture's size, draws, and copies the result with `drawImage` into that picture's own 2D canvas (`aria-hidden`). Textures are cached by bake key (least recently used out after 48).
- **One stage.** `stage.ts` keeps a registry of drawables (portraits, the header scene, paper sheets). Each frame it measures every registered canvas once (`getBoundingClientRect`), works out goals (gaze, eyelids, reveal, paper amount), asks `needsFrame`, moves values with `approach`, draws the ones on screen, and places the flame and the veil. React only passes inputs when it renders; nothing in the loop sets React state. Events that can change a picture (pointer, scroll, register, input change, lamp, visibility, context loss, a bake arriving) wake the loop; with nothing to do it stops.
- **Reduced motion or no WebGL.** No loop: a change schedules one draw of the changed pictures (light at (0.6, 0.9), no gaze, eyes at their openness without easing). Without WebGL that one draw is `shade()` into `ImageData`.
## Components and Interfaces
### Pure files (R)
- `heights.ts`: `smooth`, `bump`, `hash2`, `noise`, `fbm`, `FaceShape`, `faceHeight`, `bodyHeight`, `hairHeight`, `clothHeight`, `paperHeight`, written term by term as in R. `noise` mixes along x first, then y; `fbm` adds four octaves (amplitude 0.5, halving, `x = 2.03x + 7.1` after each).
- `look.ts`: `seedOf` (FNV-1a, offset basis `0x811c9dc5`, prime `0x01000193`, over `charCodeAt`), `PortraitKind`, `portraitKind`, `PortraitLook`, `portraitLook`, `Eyes`, `eyesOf`, `EYE_OPENNESS`. It reads only `id`, `sex`, `living`, `placeholder`, `birthYear` and `deathYear`. "The living" in `gaunt` is the kind `living`; "a dead man" in `beard` is the kind `dead` with a man's face (`woman` false).
- `bake.ts`: `Picture`, `HEIGHT_SCALE = 1.02`, `heightAt`, `paleAt`, `BakeInput`, `bake`. The slope of a pixel is `(h(x+step) − h(x−step)) / (2·step)` (per face unit), the same for y with y up.
- `shade.ts`: `ShadeOptions`, `shade(baked, options)`. The height of a shadow sample is read from the nearest baked pixel (clamped at the edges). The light vector is normalised before `N·L` and before the shadow steps. Without a gaze in the options the iris sits in the middle of the eye.
- `shader.ts`: `VERTEX`, `FRAGMENT` (GLSL ES 1.0). Uniforms: `uFrom, uTo` (one `uniform sampler2D` line), `uMix`, `uAspect`, `uScale`, `uCenter`, `uLight`, `uLit`, `uAmbient`, `uOpen` (negative = no eyes), `uGaze`, `uTone` (0 silver, 1 warm, 2 paper), `uDay`, `uOval`, `uRim`, `uGrain`, `uCeiling`. One `for` loop of 6 steps; no `pow`, no noise function: the grain is one inline hash of the pixel position and `uGrain` (`floor(seconds·12)`).
- `scene.ts`: `approach`, `lightIn`, `gazeTo` (both return `[x, y]`; boxes are `{ left, top, width, height }`, pointers `{ x, y }` or `[x, y]`), `watchersOf` (a `Set` of ids), `faceAmount`, `BLACKOUT`, `blackoutAt` (half-open phases: dim `[0, 500)`, dark `[500, 1400)`, relight `[1400, 2200)`, done from 2200), `needsFrame`.
- `lamp.ts`: `Lamp`, `LampStorage`, `LAMP_KEY`, `readLamp`, `writeLamp`, `otherLamp`, plus `startLamp(storage, moreContrast)` for `main.tsx` (the stored lamp when exactly `night` or `day`, else `day` only when more contrast is asked for).
### Not pure
- `bake-client.ts`: `bakeKey(spec)` (picture, every look field bake reads, size, scale, centre), `requestBake(spec): Promise<Baked>`. One module worker, started on the first request; if it cannot start or reports an error, pending and later bakes run on the main thread in `requestIdleCallback` (or a `--motion-delay` timeout). Bytes come back transferred.
- `renderer.ts`: `getRenderer()` → `{ mode: 'webgl' | 'cpu', draw(target, input), onChange(listener) }`. `draw` takes the two baked pictures, mix, light, lit, ambient, open, gaze, tone, day, oval, rim, ceiling, grain, scale and centre. On `webglcontextlost` it prevents the default, switches to `cpu` and tells the stage to redraw everything once.
- `stage.ts`: `getStage()` → `{ add(canvas, input) → { update(input), remove() }, bindLayer(flame, veil), canBlackout(), blackout(ids), redrawAll() }`. Inputs: `{ kind: 'portrait', look, watching, dimmed, reveal }`, `{ kind: 'scene', tall }`, `{ kind: 'paper', amount }`.
- `lamp-store.ts`: `useLamp()` (`useSyncExternalStore` over `<html data-lamp>`), `setLamp(lamp)` (dataset, `writeLamp`, subscribers).
### React pieces (C)
- `Portrait({ person, watching, size, dimmed, reveal? })`: `<span class="haunt haunt-portrait" data-size data-kind><canvas aria-hidden="true" class="haunt-canvas"></span>`. The frame (wood, brass line, oval) is CSS at its final size; the canvas fades in (`data-ready`, `--motion-base`) after its first draw. `reveal` (only from the tree, during the blackout) starts the picture as cloth and lets the blackout turn it into the face.
- `CoveredFace({ tall })`: `<div class="haunt haunt-scene" data-tall>` with one canvas at half resolution, masked at the sides and the bottom so it melts into the page; rendered by `App` only at night and not on the medical pages.
- `PaperFace({ amount })`: `<div class="haunt haunt-paper">` with one canvas; the stage re-bakes when the sheet's width (in steps of a quarter face unit) changes.
- `LampSwitch()`: a 44 px button with `hauntingCopy.lamp.toDay` / `toNight`; it switches inside a Step 10 `tab` transition and redraws every picture inside the update, so the new snapshot already shows the new light.
- `HauntLayer()`: the single `.haunt-flame` and the `.haunt-veil` of the blackout, both `aria-hidden`, `pointer-events: none`, positioned by the stage.
### Screens (S)
- `App.tsx`: `CoveredFace` (tall when the record has loaded with no people), `LampSwitch` after the status line, `HauntLayer`; `onCertificateSaved` also computes `newlyRecordedDead(before, after)` and keeps it as `reveal` (cleared with the fresh people); `openFinding(ruleId)` switches to Questions for your doctor (`tab`) and, after the transition, scrolls to the finding, focuses its heading and flashes its card.
- `FamilyTreeView.tsx`: `.tree-wall`; findings once per family; `watchersOf(evaluateRules(family), highlight ids)`; the legend; `reveal` → blackout when `canBlackout()`; the cards of the revealed people get no `data-fresh` (no develop on top of the blackout).
- `TreePersonButton.tsx`: portrait left, text right, no box; `data-me`, selected `bg-ghost-soft` on the text, faded `dimmed` + soft ink, the band, `copy.card.watching` for an unhighlighted watcher.
- `tree-geometry.ts`: `CARD = { width: 328, height: 214, gapX: 16, gapY: 56, pad: 12 }`.
- `PersonDetails.tsx`: the person's findings with their titles (`timeline.title(ruleId)`, or the question for R0) and one "Open Questions for your doctor" button each.
- `PersonCard.tsx`, `ElderQuestionsView.tsx`: a `list` portrait beside the name (`watching` false: in these lists no text says "part of a question", so no face says it either).
- `ProgressPanel.tsx`, `CertificateReader.tsx`: the two paper sheets.
- `index.css`: tokens of L, `@font-face`, `--font-display`, `lining-nums`, heading line height, frames, scene, paper, wall, flame and veil layout, the night dialog backdrop, `.haunt { display: none }` in print. `motion.css`: P1 (`[data-vt]`) and the `.haunt*` transitions and the flame loop.
## Data Models
- `<html data-lamp="night|day">`; `localStorage['ancestors-warning.lamp']` = `'night' | 'day'` (nothing else is stored).
- `<html data-haunt="blackout">` while a blackout runs; `data-vt` on picked cards during a `change`; `data-ready` on a drawn canvas; `data-me`, `data-kind`, `data-size`, `data-tall` for CSS.
- `Baked = { key, bytes: Uint8ClampedArray, width, height }` in memory only. The saved family record is unchanged.
## Correctness Properties
*A property is a characteristic or behaviour that should hold true across all valid executions of a system: a formal statement about what the system should do. Properties are the bridge between human-readable requirements and machine-verifiable correctness guarantees.*
### Property 1: The cards that keep their names are the nearest visible ones (P1)
*For any* list of boxes, view height and `max`: the result is ascending, has at most `max` entries, contains only boxes that touch the view, and every touching box left out is at least as far from the middle (ties: higher index) as every box kept; an invalid view height or `max < 1` gives `[]`.
**Validates: Requirements 1.1, 1.2** (`helpers.property.test.ts`)
### Property 2: Marks come and go with their transition (P1)
*For any* sequence of `change` transitions on a document with cards, each card picked before or after its update carries `data-vt` until the transition settles, nothing is marked for other kinds, and once every transition has settled no `data-vt` is left.
**Validates: Requirements 1.3, 1.4** (`helpers.test.ts`)
### Property 3: The shape maths is bounded and exact (R)
*For any* finite inputs: `smooth` is in 0..1 and equals `smooth(b, a, x)` reversed (`1 − smooth(a, b, x)`); `bump` is in (0, 1]; `hash2` and `noise` are in [0, 1) and `noise` equals `hash2` on lattice points; `fbm` is in [0, 0.9375); `faceHeight` is 0 far outside the face; `clothHeight` and `bodyHeight`… are never negative; `hairHeight` is 0 below −0.28; `paperHeight(…, 0)` is the paper grain. Known values match an independent re-computation of the R formulas to 1e-9.
**Validates: Requirement 4** (`heights.test.ts`, `heights.property.test.ts`)
### Property 4: A face never depends on illnesses, names or places (R, E3)
*For any* person and any change of name, conditions, birthplace or sources, `portraitLook` is the same; `seedOf` is a deterministic number in [0, 1); `woman`, `gaunt`, `beard` and `kind` follow R; `eyesOf` follows its table.
**Validates: Requirements 5.1–5.5, 12.3** (`look.test.ts`)
### Property 5: Baked bytes are the R pixel formula (R)
*For any* small picture size, scale and centre, every pixel of `bake` equals, within 1, an independent per-pixel computation from `heightAt` and `paleAt` (the face point of R, central differences per face unit, `hypot(dx, dy, 1)`), and the result has `width·height·4` bytes.
**Validates: Requirement 6** (`bake.test.ts`)
### Property 6: The candle lights, never blinds (R, E2, E5)
*For any* baked picture and options, `shade` returns opaque bytes of the right length; more `lit` never darkens a lit, unshadowed pixel; `lit` 0 and `ambient` 0 give the tone's dark end; the eyes appear only for `open ≥ 0.05`; the header scene at its night settings never gets brighter than the luminance that keeps every header text colour at 4.5:1.
**Validates: Requirements 7.1, 7.2, 10.2, 12.5** (`shade.test.ts`)
### Property 7: The shader only lights baked bytes (R)
`FRAGMENT` has exactly one `for` loop with a bound of at most 8, no `pow(`, no `noise`/`fbm`/`hash` function, exactly one `uniform sampler2D` line, and declares every uniform the renderer sets; `VERTEX` declares the one attribute.
**Validates: Requirements 7.3, 7.4** (`shader.test.ts`)
### Property 8: Scene maths behaves at its edges (R)
*For any* inputs: `approach` never overshoots, returns `current` for `dt ≤ 0` and snaps to `goal` within 0.001; `gazeTo` is in [−1, 1]²; `lightIn` inverts the bake mapping; `blackoutAt` is monotone in `lit` within each phase, `reveal` never decreases, everything is 1/false/1 from `BLACKOUT.total`; `needsFrame` is false whenever the page is hidden, nothing is on screen or motion is reduced.
**Validates: Requirement 8** (`scene.test.ts`, `scene.property.test.ts`)
### Property 9: Both lamps are readable (L, E5)
The tokens in `src/index.css` are exactly L's, no `prefers-color-scheme` rule exists, every required pair meets its contrast in both lamps, and the text pairs still meet 4.5:1 under the blackout's 45 % veil.
**Validates: Requirements 2.1, 2.2, 12.5** (`colours.test.ts`)
### Property 10: The house keeps its promises (C, E, K)
Across the sources: the pure files use no `Math.random`, clock, DOM, storage or network and only `look.ts` imports a person type; `getContext('webgl'` appears once (in `renderer.ts`); the worker is started with the R form; no medical page imports from `haunt`; print hides `.haunt`; the flame's loop uses only tokens and sits under `no-preference`; the T words are exact.
**Validates: Requirements 9.1, 9.3, 12.4, 11.11, 13.1, 13.2** (`haunt-sources.test.ts`, `haunting-copy.test.ts`, `motion-css.test.ts`)
## How each spooky element helps
| Spooky element | What it tells you | Where it is built |
|---|---|---|
| A dead ancestor opens their eyes and follows the candle | Their record is part of a question for your doctor | Who watches: `src/ui/FamilyTreeView.tsx:85` (`watchersOf(evaluateRules(family), highlight ids)`); open or staring eyes: `src/ui/haunt/look.ts:59`, eased in `src/ui/haunt/stage.ts:328`; the gaze follows the candle: `src/ui/haunt/stage.ts:411`; the same said in words: `src/ui/TreePersonButton.tsx:141` and the legend `src/ui/FamilyTreeView.tsx:269` |
| A linen cloth over a face | This person is not recorded yet | A placeholder is `covered`: `src/ui/haunt/look.ts:24`; it is baked as cloth: `src/ui/haunt/stage.ts:105`; the breathing cloth behind the header: `src/ui/haunt/CoveredFace.tsx:11`, placed at `src/App.tsx:309` |
| Silver face / warm face | Died / living | The tone: `src/ui/haunt/stage.ts:542`; gaunt only for those who died: `src/ui/haunt/look.ts:43` |
| A face pressing through the certificate | How many answers are checked | `src/ui/CertificateReader.tsx:270` (`0.45 + 0.55·faceAmount(answers, need checking)`), while reading `src/ui/ProgressPanel.tsx:29`; the mix of `paper` and `paper-face`: `src/ui/haunt/stage.ts:564` |
| The candle goes out; a new face when it relights | The person you just saved, and where they belong | Who is new: `src/App.tsx:181` (`newlyRecordedDead`); started in the tree: `src/ui/FamilyTreeView.tsx:93`; the timeline: `src/ui/haunt/stage.ts:351` (`blackoutAt`); cloth to face: `src/ui/haunt/stage.ts:538` |
## Contract issues found
Each item says what the wording leaves open and what the code does. Where the wording is exact it is followed.
- **H1 Which screen holds the review sheet.** S puts the review `PaperFace` in `CertificateReview` with `faceAmount(answers, need checking)`. The answers and their "need checking" count live in `CertificateReader` (the list "What the certificate says"); `CertificateReview` is the later "who died / parents / causes" form, which has no per-answer checks. The sheet sits above the answers in `CertificateReader`, where checking an answer is what makes the face clearer.
- **H2 R0 relatives watch too.** `watchersOf` takes "every finding", so the relative behind the R0 reassurance ("an infection or an injury, which is not usually a family risk") also opens their eyes and says "Part of a question for your doctor". R0 is listed on the Questions for your doctor page, so the words stay true, but R0 is not a warning. Kept as written; worth a decision by the user.
- **H3 `ShadeOptions` has no gaze.** The CPU fallback draws once without a loop, so its irises look straight ahead; only the WebGL program moves them.
- **H4 Two pictures, one sampler line.** "one `uniform sampler2D` line" and "mixes two baked pictures" are both met by one line declaring two samplers: `uniform sampler2D uFrom, uTo;`.
- **H5 × 0.38 alone does not keep the header at 4.5:1.** Lit by the candle right above it, the brightest cloth at × 0.38 still reaches a luminance of about 0.31 (2.3:1 against the cream ink). The normal header's scene therefore also passes through a soft ceiling (`uCeiling` 0.26 per channel, luminance at most 0.057), which keeps `ink`, `ink-soft` and `warning` at 4.5:1 or more over every pixel; `shade.test.ts` checks it. The tall header needs none: its text stands below the face on the scrim.
- **H6 Medical headings.** F says headings h1–h3 use the display font and all medical text the body font. A finding's question is both (an `h3` on the Questions page). Medical text wins: questions, explanations and illness names use the body font everywhere; h4 headings and the `figcaption` use the body font too.
- **H7 Faces in the lists.** S gives My family and Ask your elders a portrait but no "Part of a question" line. E6 says everything a face says is also said in text, so list portraits never watch: the dead keep their eyes closed and the living look straight ahead. Silver/warm and the cloth are said in the list's text (years "died …"/"living", the placeholder note).
- **H8 The header scene on the medical pages.** E4 forbids scenes on the questions page, the Family Record Page and the letters. The header is on every page, so `CoveredFace` is left out on those three views (and the flame with it).
- **H9 "Over the header scene and the tree only" and "hides over controls".** Tree cards are buttons, so the flame shows over the header and the gaps of the wall and hides over every button, link, field and label.
- **H10 The page under the blackout.** "Dimmed by at most 45 %" is read as light: the veil is black at opacity 0.2 (`VEIL_MAX`), which leaves about 61 % of the luminance, and every text pair stays at 4.5:1 or more under it (`colours.test.ts`). A veil at 0.45 opacity would take ink-soft on page down to 3.3:1. The veil sits above the page and below the tree cards (`z-index` 5 against the cards' 10), so the portraits and their names stay bright; after a skip the candle and the veil come back with `approach` over about 3 × `--motion-base`.
- **H11 When the blackout starts.** It waits for the `tab` transition to the tree and then for the new portraits' two pictures (cloth and face), at most 1.5 s, so the reveal never starts on an empty frame. Those bakes go to the front of the queue, and two workers bake at once on a machine with four or more threads.
- **H12 The tall header while loading.** "No people recorded" is only known once the record has loaded. The header is therefore tall while loading too, and it waits unseen for at most `--motion-delay` (`.haunt-wait`, the same wait as "Loading…"), so a returning visit that loads quickly appears at its normal height. Measured layout shift on a first visit: 0.003 (the heading font arriving); before this, 0.114.
- **H13 Lamp changes are light changes.** E1 asks light changes to take 500 ms or use the tokens; the lamp switch runs inside a Step 10 `tab` transition (cross-fade, `--motion-tab`).
- **H14 Ambiguous edges.** "within 0.001" (`approach`) and "within 1500 ms" (`needsFrame`) are inclusive; blackout phases are half-open (`[0, 500)` is dim). `lightIn`/`gazeTo` accept a pointer as `{ x, y }` or `[x, y]` and a box as a `DOMRect`-like `{ left, top, width, height }`, and return `[x, y]` (like `ShadeOptions.light`). `watchersOf` returns a `Set` of ids (no duplicates, a quick `has`).
- **H15 `P1` and K6.** K6 limits `motion.css` to new `.haunt*` rules, P1 changes an existing rule (`[data-vt]`). Both are done; nothing else in `motion.css` changes.
- **H16 The CSS motion test reads every CSS file.** The new `.haunt*` transitions and the flame's loop use tokens only, so `motion-css.test.ts` keeps passing unchanged.
- **H17 "Baking 50–150 ms a picture" in a browser worker.** Written plainly from R, a portrait took 260–580 ms in Chrome's worker on this machine (61 ms in Node). `bake()` now computes each height once on a grid with a one-pixel border (one pixel either side is exactly the neighbour's centre) and the face paleness only computes the terms it uses; the numbers are the same (the tests compare every byte with the plain formula, within 1). Measured: 37–76 ms once warm in Chrome's worker, 181 ms for the very first; 26–93 ms in Node.
- **H18 Blur in the frames slows P1.** The portrait frames first had a blurred drop shadow. During a `change` the browser captures the marked cards, and the blur added 2–3 frames over 33 ms; the frames now use only unblurred shadows. The stage also draws nothing while a view transition runs (`data-motion`), and catches up when it is over.
- **H19 A still picture does not depend on where it is.** Without WebGL (or under reduced motion) scrolling no longer redraws the pictures (it did, in a 608 ms task), and the first draws of a change are spread over frames (at most 24 ms of drawing per frame).
- **H20 Breathing with no pointer.** Before any pointer the candle drifts; following the drift is not a reason to draw, so a page whose only moving thing is the breathing cloth draws 20 frames a second (measured 60–61 draws in 3 s), and nothing at all when the cloth is off screen.
## Decisions
- **D1 Slopes per face unit.** "Central differences one pixel either side" are divided by the distance (2 pixels × step), so the baked normal is the true surface normal and does not change with the picture size.
- **D2 Nearest texel on the CPU.** `shade()` reads shadow heights from the nearest baked pixel; the GPU interpolates linearly. Both are within a few levels, and only the GPU path animates.
- **D3 A soft ceiling, not a scrim plate.** H5 is solved in the light (`uCeiling`), so the header keeps its look instead of boxes behind each line.
- **D4 No React state per frame.** Inputs are passed down when React renders; the stage keeps eased values, `data-ready` and the flame/veil styles on the DOM directly.
- **D5 Backing sizes.** Portraits draw at their CSS size × device pixel ratio (at most 1.5); the header scene at half its CSS size; paper sheets at their CSS size. Without WebGL every canvas is drawn at its baked size and scaled by CSS.
- **D6 Breathing at 20 frames a second.** With no pointer activity the header's cloth breathes at `msSinceDraw ≥ 48`; the candle flicker (≤ 10 %, below 3 Hz) and grain only change when a frame is drawn anyway.
## Testing Strategy
- `heights.test.ts`, `heights.property.test.ts`: every function of `heights.ts` by example against an independent re-computation of R in the test, and properties (Property 3).
- `look.test.ts`: `seedOf` against FNV-1a test vectors, the kind/woman/gaunt/beard tables, `eyesOf`, and Property 4 with fast-check.
- `bake.test.ts`: `heightAt`/`paleAt` against the R formulas, `bake` pixel by pixel against an independent loop (Property 5), sizes and row order.
- `shade.test.ts`: Property 6, including the header ceiling against the header text colours.
- `shader.test.ts`: Property 7.
- `scene.test.ts`, `scene.property.test.ts`: every `scene.ts` function by example and Property 8; `lamp.test.ts`: `readLamp`, `writeLamp`, `otherLamp`, `startLamp` with throwing storages.
- `helpers.test.ts`, `helpers.property.test.ts`: `nearestInView` examples and Property 1; `runViewTransition` marks with a fake document (Property 2).
- `colours.test.ts`: Property 9 from the real `src/index.css`.
- `haunt-sources.test.ts`: Property 10; `haunting-copy.test.ts`: the T words exactly and no banned phrase; `family-view.test.ts`: `newlyRecordedDead`; `tree-geometry.test.ts`: the new `CARD`.
- In the browser (headless Chrome over the DevTools protocol, scripts outside the repo): see "Verification".
## Error Handling
- No WebGL, or the context is lost: `shade()` once per change. No worker: bake on the main thread when idle. A bake that fails leaves the frame dark (the page still works; every face's meaning is in the text).
- Storage that throws: `readLamp` gives `night`, `writeLamp` does nothing; the lamp still switches for the visit.
- Nothing in `src/ui/haunt/` runs at import time in Node, so server-side rendering in tests works.
## Verification (2026-11-26)
### Order of work
The three spec files were written before any code. Then, in the user's order: P1 (`nearestInView`, the `data-vt` marks, the `[data-vt]` CSS), L and F (colours, lamp, font), the pure files of R with their tests, C (worker, renderer, stage, React pieces), S (the places). The file:line references in "How each spooky element helps" were generated from a unique text on each line after the last code change.
### Commands (K7)
Run in `D:\kiroween`, all exit 0:
- `npm run typecheck`.
- `npm test -- --run`: 76 files, 1063 passed and 1 skipped (the Step 09b signal case, skipped on Windows). New: `heights.test.ts`, `look.test.ts`, `bake.test.ts`, `shade.test.ts`, `shader.test.ts`, `scene.test.ts`, `lamp.test.ts`, `colours.test.ts`, `haunt-sources.test.ts`, `haunting-copy.test.ts`, `nearest-in-view.test.ts`, plus new cases in `family-view.test.ts` and the new `CARD` in `tree-geometry.test.ts`. One run, while Chrome and the preview server were busy, timed out (5 s) in the Step 10 prefetcher property test; it passed in the runs before and after, unchanged.
- `npm run build`: no 500 kB warning. Main chunk `index` 401.2 kB (369.7 kB after Step 10), `bake.worker` 5.6 kB, `bake` 5.5 kB (only loaded when no worker can start), CSS 42.6 kB (9.2 kB gzipped).
- `npm run validate:glossary`: 135 entries, no problems. `npm run check:copy`: 6 files, 34 tests. `npm run check:repo`: 8 of 8.
- `git status`: only K6 paths, plus the Step 10 files staged before this step and `.claude/launch.json` (untracked before, not opened). No dependency added, nothing committed. The font files in `public/` are unchanged.
### In the browser
`npm run preview`, headless Chrome on this machine's Intel HD 5500 (ANGLE, Direct3D 11), 1280 × 800 unless said, driven over the DevTools protocol by scripts in the system temp folder (outside the repo).
1. **First visit.** `data-lamp="night"`; the tall header (480 px) with the breathing cloth and the title below it; IM Fell English loaded from `/fonts/`; layout shift 0.003 (the font arriving). With no pointer the cloth draws 20 frames a second.
2. **Header, candle moving:** 95th-percentile frame 16.7–17.1 ms (one frame of 83–116 ms when the move starts). **Tree, candle moving:** 16.7–18.0 ms. **Review sheet, candle moving:** 16.9 ms, longest 17 ms. **Resting tree** (the header scrolled away): 0 draws in 1.5 s and in 3 s.
3. **Tree of the example family.** Watching (eyes open, "Part of a question for your doctor"): Hannah, Walter, Edna, Thomas (dead, silver, staring), Margaret and Arthur (living, warm). Josiah and Ruth keep their eyes closed. Cards 328 × 221 (all one height), the legend's three lines above the wall, no sideways page scroll. Person details of Walter list "Ask about genetic counseling for Lynch syndrome" with "Open Questions for your doctor"; for Thomas the button opened the questions page with `#finding-R5`, its heading focused at the top and its card flashed; that page has no portrait, scene or paper.
4. **Reading the Kane sample** (53–69 s): the sheet in the progress panel; after the read 9 answers need checking and the face is faint; after checking them all, "Every answer was read clearly…" and the face comes through.
5. **Saving it** (as the mother of Margaret): the tree opens with "… was added to your family record." from the start; three new dead people (Koargane Buske, John Kant, Not Knoon) under cloths, no `data-fresh` develop on them; the candle dims (veil to 0.2), every dead portrait stares in the dark, and as it relights the cloths become faces (screenshots at 250, 1000 and 1750 ms after the dimming began). The blackout began 0.6–1.9 s after the click (the tab transition, then the urgent bakes). A Shift key press during it ended it at once; the veil eased out over about 500 ms.
6. **P1, renaming one of 40 people** (8 renames over two page loads): longest frame 50–100 ms in 6 renames, 148 and 184 ms in two; frames over 33 ms: 1–4 in every rename. The marks came and went (at most 2 cards marked, as only 2 tall person cards touch the view; 0 left after). The two long renames had one long task of 117–146 ms; a baseline run with every portrait hidden had the same pattern (one rename 202 ms, 3–6 frames over 33 ms), so it is the commit itself (rendering 40 cards), not the house. Step 10 as built: 233–317 ms and 5–7 frames over 33 ms.
7. **Long tasks.** Opening the tree with WebGL: one task of 111–137 ms (React rendering the view, as in Step 10's first frame of 33–150 ms); no task from baking (it runs in the workers). Without WebGL: 50–113 ms (before H19: up to 608 ms).
8. **Reduced motion:** no loop (0 draws while the pointer moves), no flame, all 10 tree portraits drawn once with the still light; Josiah and Ruth with closed eyes, the watchers with open eyes, looking straight ahead. **Without WebGL** (`--disable-webgl`): `shade()` draws all 10 once, 0 draws while the pointer moves, no blackout.
9. **Daylight:** the lamp switch turns the page to grey paper and the portraits to the day light, and `localStorage['ancestors-warning.lamp']` is `day`; **`prefers-contrast: more`** with nothing stored starts in daylight. **375 px:** the page is 360 px wide with no sideways scroll; the tree scrolls inside its region; list portraits are 60 × 78; Ask your elders shows 3 list portraits.
10. **Print** (emulated): all 14 `.haunt` elements `display: none`, `--page` `#fff`, `--ink` `#1c140c`, no element animating.
11. No exceptions or console errors. With the network recorded (example family, tree, lamp switch, Ask your elders), the only origin requested was `http://localhost:4173`.
- **Not checked by hand:** a real touch device (the code keeps the candle where it was last touched), a full keyboard-only walk through every view (the focus ring and controls are unchanged from Step 10; the new buttons are plain buttons), a screen reader, and print preview as PDF (print was checked on computed styles).
