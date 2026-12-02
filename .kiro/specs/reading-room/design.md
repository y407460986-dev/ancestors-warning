# Design Document
## Overview
Step 13 (`kickoff/acceptance/13-reading-room.md`) adds one pure module, one WebGL 2 desk, one flight helper and three changes to existing screens. Built by Claude on 2026-11-30 at the user's request (Kiro had stopped during Step 12b); the spec, tasks and steering follow the same workflow as Kiro's steps.

## Architecture
| Piece | File | What it does |
|---|---|---|
| Pure API (R) | `src/ui/reading-room/index.ts` | `liftOrder`, `threadRoute`, `groupSendsThread`. No React, DOM, clock or randomness. |
| Desk shaders | `src/ui/reading-room/desk-shaders.ts` | `RELIEF` (baked once into an RGBA8 texture: normal xy, ink, sheet) and `LIGHT` (every frame), GLSL ES 3.00, ported from the prototype. |
| Desk renderer | `src/ui/reading-room/desk.ts` | `createDesk(canvas, image)`: WebGL 2 context, the relief bake, `draw(candle, now)`, `destroy()`. Throws when WebGL 2 or a shader is missing (the component then falls back). |
| Candle | `src/ui/reading-room/candle.ts` | Pure: `stepCandle(state, input, dt)`: follows the pointer, drifts after 2.6 s, flicker ≤ ±6 % from a seeded value noise of the time (no `Math.random`). |
| Desk component | `src/ui/reading-room/ReadingDesk.tsx` | The box (`aspect-ratio`), the canvas or the plain image, pointer handling, one rAF loop that runs only while in view and visible, reduced motion, daylight, print. |
| Flight | `src/ui/motion/flight.ts` | `flyText(...)`: the only `.animate(` of W, inside `src/ui/motion/` (Step 10 rule). |
| Words rise | `src/ui/reading-room/use-words-rise.ts` + `CertificateReader.tsx`, `CertificateImage.tsx`, `FieldCard.tsx` | After a new read: scan line, box outlines, ink glow, flights, transparent inputs until landing, the pen on the cause's modern meaning. |
| Threads | `FamilyTreeView.tsx` | Paths from `threadRoute` drawn over the connector SVG with a one-shot CSS animation (`thread-draw`, `--motion-sweep`). |
| Plates | `shader.ts`, `shade.ts`, `index.css` | The plate tone and tarnish ring, the blur, the case. |

## Correctness Properties
1. `liftOrder` returns every boxed detail once, times in [0, scanMs], never decreasing (property test).
2. Every piece of a `threadRoute` lies on a connector segment or inside one card; it starts on `from`'s card edge and ends on `to`'s top edge; a parent's route is the direct one (unit tests on the example family).
3. `groupSendsThread` is true exactly for heart, cancer and diabetes.
4. `stepCandle` never moves the candle outside the sheet and its gain stays within [0.94, 1.06] (property test).
5. The desk never draws while out of view, hidden or (with reduced motion) without a pointer move (component test with fakes).

## Contract issues found
1. **T1 "about 340 px/s, each between 600 ms and 1800 ms".** Times come only from the motion tokens (Step 10 P). Every thread takes `--motion-sweep` (1400 ms) whatever its length, so all of them reach me together; the speed differs per thread.
2. **W3 the flight** is a Web Animation, and `.animate(` is allowed only in `src/ui/motion/` (Step 10, `motion-sources.test.ts`), so the flight lives there as `flyText`.
3. **A1 "at night"** and **A4 "daylight: a plain image"**: the desk is shown on a first visit in both lamps; only its lighting differs.
4. **A1 where.** The desk stands on My family only (where a first visit lands). Shown on the reader as well, it pushed the certificate below the fold, so W had nothing in view to rise.
5. **W1 "in view".** A new read first scrolls the certificate into view (`scrollBehavior()`), once the progress panel above it has closed (`--motion-exit`; scrolling while it closed shifted the layout by up to 0.12). Everything of the rise is timed from the certificate's arrival, a beat (`--motion-quick`) after the scroll ends (`scrollend`; at once when there is nothing to scroll; at the latest 1.36 s after the read): which details can be followed is decided then, the flights leave from then, and the rise's CSS is paused until then (`data-rise="waiting"`). Fixed times from the end of the read were overrun on a busy page: the details were judged before the scroll and shown at once.
6. **W2 "the handwriting inside the box glows".** An SVG filter over the whole picture for each box was too costly; the box itself gives off a short light (`.rise-glow`, a ghost fill fading in and out) as the scan reaches it.
7. **W5 "a moving mask".** Only transform, opacity, filter, colours, shadows and SVG paint may move (Step 10 P); the pen is a cover the colour of the card that withdraws to the right (`transform: scaleX`).
8. **T1 the highlight's colour.** The question's group is not part of the highlight; its threads take `--ghost`, the colour of what the reader found, never a colour of risk (E).
9. **T1 "where a thread passes behind a card the card hides it".** The tree's cards are transparent, so `alongLines` cuts the thread where it passes through a card; each piece draws in its turn.
10. **T2 "fades the threads out".** They go at once when the chip or the highlight is cleared (their key changes); the fade would need a second copy of the threads kept while leaving.
11. **A6 "as the reader's own sample button does"** (review). The desk stands on My family, away from the reader, so its button does not show what it would push out. It shows only while the reader holds nothing unsaved (a read going on, a read not added, a corrected read behind "Back to the last certificate"), and the reader starts the sample only then, checked again once the sample has loaded.
12. **W "the input's text stays transparent until it lands"** (review). A hidden view restarts its CSS animations, so a read that has risen drops the rise's classes once everything has landed and been written in (`settled`); coming back to the reader does not hide the boxes or the cause's modern words again. An input someone is typing in shows its text at once.
13. **T5 "a group that is not a family risk"** (GPT review, blocking). The chips put an illness in its group by category first, so a cancer marked "not a family risk" (possible through an imported file) is in Cancer while R0 reassures about it. A relative sends a thread for a chosen group only for an illness in it that is not marked so (`sendsThread`). My ring is lit from the routes that reach me (`threadRoutes`), so ring and threads agree.

## Decisions
1. The relief is baked once, at half the picture's size (800 × 743), into a framebuffer texture; each frame only lights it (one texture read for the relief, one for the colour). The picture is decoded off the main thread (`createImageBitmap`), the shaders compile in parallel where the browser can, and the desk is built one step a frame, so its build never takes the first paint's frame (M1: the first build was one task of 1094 ms).
2. The desk's picture is a 1600 px copy in `public/arrival/` so that a phone never uploads a 3188 px texture.

## Testing Strategy
- `src/ui/reading-room/reading-room.test.ts`: R (unit and property), the candle.
- `src/ui/reading-room/desk.test.ts`: the shaders' sources (one relief pass, no `Math.random`), the fallbacks' markup.
- Existing tests updated where they pin the legend lines, the tree's example line, the tone constants and the header.
- In a real browser (headless Chrome): M of the contract.

## Verification
The commands, the hidden suites and every browser measurement are in `kickoff/acceptance/13-reading-room.result.md`. In short (headless Chrome, Intel HD 5500, the live headers):
- M1 first visit (final build): first contentful paint median 949 ms (12b: 1024 ms); longest task 81 ms (12b: 78 ms).
- M2 the candle: p95 16.7 ms at 1280 px, 16.8 ms at 375 px; scrolled out of view, no draws.
- M3 a read rising: no frame over 34 ms during the flights; every detail lands; the layout shifts 0.011–0.020 (the progress panel closing; the scroll waits for it).
- M4 the threads: p95 16.8 ms, longest 33.5 ms.
- A4 fallbacks: reduced motion draws only when the pointer moves; daylight shows the plain picture; without WebGL 2 the picture sits under the CSS light; print hides the desk.
- Review fixes: after a read has risen, leaving the reader and coming back runs nothing again; with a corrected read not added, My family shows the desk without its button, and the read is kept.
