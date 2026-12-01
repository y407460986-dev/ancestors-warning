# Requirements Document
## Introduction
Step 13 turns the look of the app from a dark form with a haunted costume into one scene, **the reading room**: one material (paper and ink, the record of the dead) and one light (the candle the person holds). The first screen shows a real certificate under the candle; a new read lifts the details off the paper into their places; the tree shows how an illness reaches "me"; the portraits become old plates; what no longer says anything goes.

Health content does not change: rules, citations, medical wording, the glossary and the six word-for-word sentences stay as they are. Every rule of Steps 10, 11, 12 and 12b still holds.

Sources of truth:
- The contract (K, R, A, W, T, F, X, V, E, M): #[[file:kickoff/acceptance/13-reading-room.md]]
- The prototype (shaders, timings, route drawing): `kickoff/acceptance/13-reading-room/prototype.html`
- Visual style (updated by this step): #[[file:.kiro/steering/visual-style.md]]
- Medical safety: #[[file:.kiro/steering/medical-safety.md]]
- Privacy: #[[file:.kiro/steering/privacy.md]]

## Glossary
- **THE SYSTEM**: the app after this step.
- **Desk**: the first visit's lit certificate in the header (A).
- **Candle**: the light at the pointer, or drifting over the desk when the pointer rests.
- **New read**: a read of a whole certificate that has just finished in this visit (not a re-read of one box, not a read shown again).
- **Thread**: a line in an illness group's colour along the tree's connector lines, from a marked relative to me (T).
- **Plate**: a portrait in its case: the old-photograph tone, the tarnish ring of a silver picture, the velvet case and brass mat (F).
- **Motion welcome**: `prefers-reduced-motion: no-preference`.

## Requirements

### Requirement 1: The desk (A1, A5)
**User Story:** As someone opening the site for the first time, I want to see at once what it does, so that I understand it reads old certificates.
#### Acceptance Criteria
1. WHEN nobody is recorded AND the lamp is night, THE SYSTEM SHALL show the desk in the header in place of the covered face, with the title, tagline, `arrival.lede`, the nav and the `arrival.read` button beside it (≥ 1024 px) or above it.
2. THE SYSTEM SHALL keep the desk's box (`aspect-ratio: 1600 / 1486`) from the first paint, so that nothing moves when the picture appears.
3. THE SYSTEM SHALL give the desk's canvas `role="img"` and `arrival.alt`, no tab stop, and show `arrival.hint` as visible text.
4. WHEN people are recorded, THE SYSTEM SHALL show the header as before.

### Requirement 2: The light (A2, A3)
#### Acceptance Criteria
1. WHEN the picture has loaded, THE SYSTEM SHALL bake the sheet's relief once (pen strokes and pressed type sunk in, the paper's cockle, fibres, a vertical and a horizontal fold) and light it every frame from one candle low over the paper at the pointer.
2. WHILE the pointer has not moved for 2.6 s or is outside the desk, THE SYSTEM SHALL let the candle drift slowly over the sheet; a pointer move takes it back at once.
3. THE SYSTEM SHALL flicker the candle by at most ±6 %.
4. THE SYSTEM SHALL draw only while the desk is in view and the page is visible, at most 1.8 million pixels, and start the picture and the bake only after the first contentful paint.

### Requirement 3: Fallbacks (A4)
#### Acceptance Criteria
1. WHILE reduced motion is set, THE SYSTEM SHALL draw one still frame with the candle over the name line and redraw only when the pointer moves.
2. WHILE the lamp is day or `prefers-contrast: more`, THE SYSTEM SHALL show the certificate as a plain image, with no candle.
3. IF WebGL 2 is missing, a shader fails or the context is lost, THEN THE SYSTEM SHALL show the plain image under a CSS light that follows the pointer.
4. THE SYSTEM SHALL not print the desk.

### Requirement 4: Read this certificate (A6)
#### Acceptance Criteria
1. WHEN `arrival.read` is pressed, THE SYSTEM SHALL open the reader and start reading the same sample at once, as the reader's own sample button does.
2. WHILE the reader holds work that is not saved (a read going on, a read not added, a corrected read behind "Back to the last certificate"), THE SYSTEM SHALL NOT show `arrival.read`, and SHALL NOT start the sample over that work (design, contract issue 11).

### Requirement 5: The words rise (W)
**User Story:** As someone reading a certificate, I want to see each detail come off the paper into its place, so that I know where every detail came from.
#### Acceptance Criteria
1. WHEN a new read finishes AND motion is welcome, THE SYSTEM SHALL pass one cool scan line over the image in `--motion-sweep`, and at each detail's `liftOrder` time draw its box outline and let its handwriting glow.
2. WHEN the scan reaches a detail whose box and input are both at least half in view, THE SYSTEM SHALL fly a copy of its text from the box to its input with `transform` and `opacity` only, in `--motion-flight`, and keep the input's text transparent until it lands (unless someone is typing in it); at most 12 details fly.
3. WHEN a detail cannot fly, THE SYSTEM SHALL bring its card in as Step 10's J does.
4. WHEN a cause's glossary note first appears after a new read, THE SYSTEM SHALL write its modern meaning in from left to right in `--motion-develop`.
5. WHILE reduced motion is set, THE SYSTEM SHALL show the read as Step 10's J does, with no scan, no flight and no pen.
6. THE SYSTEM SHALL give screen readers every value at once and show W only once per read.

### Requirement 6: The threads (T)
**User Story:** As someone looking at the tree, I want to see how an illness reaches me, so that the questions for my doctor make sense.
#### Acceptance Criteria
1. WHEN an illness group whose `groupSendsThread` is true is chosen, or a question's relatives are highlighted, THE SYSTEM SHALL run a thread from each marked relative to me along `threadRoute`, all starting together at about 340 px/s, each lasting 600–1800 ms, with a wider blurred copy beneath.
2. WHEN the threads reach me, THE SYSTEM SHALL give my card one soft ring in the thread's colour, and only then (at least one thread reaches me).
3. WHEN the chip or the highlight is cleared, THE SYSTEM SHALL fade the threads out in `--motion-exit`; WHEN the family changes, THE SYSTEM SHALL redraw them without replaying.
4. THE SYSTEM SHALL draw no thread for not-inherited or other, none from a relative whose only marked finding is R0, none for a chosen group from a relative whose illnesses in it are all marked "not a family risk" (`sendsThread`, design issue 13), and none from a relative with no line to me.
5. WHILE reduced motion is set, THE SYSTEM SHALL draw threads at once; THE SYSTEM SHALL not print threads; threads SHALL be `aria-hidden`.

### Requirement 7: The plates (F)
#### Acceptance Criteria
1. THE SYSTEM SHALL tone every portrait as an old plate: shadows lifted, the range pressed (`0.07 + 0.86 · mix(k, sqrt(k), 0.5)`), and a tarnish ring near the rim of silver pictures (at most +0.12 a channel), using only arithmetic, `exp`, `sqrt` and `sin`.
2. THE SYSTEM SHALL soften the portraits in the tree and on My family with `blur(0.5px)` unless the frame budget fails with it.
3. THE SYSTEM SHALL set each portrait in a case of dark velvet with a brass mat and an oval opening; me in brighter brass.

### Requirement 8: What goes (X) and the new words (V)
#### Acceptance Criteria
1. THE SYSTEM SHALL remove `hauntingCopy.tree.watching` and `hauntingCopy.tree.covered` and their legend lines, and keep `hauntingCopy.tree.drawn`.
2. THE SYSTEM SHALL not show `familyTreeCopy.example.shown` in the tree.
3. THE SYSTEM SHALL use exactly the four `hauntingCopy.arrival` texts of V.

### Requirement 9: How it is built (K)
#### Acceptance Criteria
1. THE SYSTEM SHALL provide `liftOrder`, `threadRoute` and `groupSendsThread` in `src/ui/reading-room/index.ts`, pure, with unit and property tests.
2. THE SYSTEM SHALL pass `npm run typecheck`, `npm test -- --run`, `npm run build` (no 500 kB warning), `npm run validate:glossary`, `npm run check:copy` and `npm run check:repo`.
