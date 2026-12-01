# Implementation Plan

Order (K1): A, W, T, F, X. Each section is finished (code, tests, measured) before the next begins.

- [x] 1. R: the pure module
  - [x] 1.1 `src/ui/reading-room/index.ts`: `liftOrder`, `threadRoute`, `groupSendsThread`
  - [x] 1.2 Unit and property tests
    - _Requirements: 9.1_

- [x] 2. A: the desk
  - [x] 2.1 `public/arrival/1912-kane-1600.jpg`; `hauntingCopy.arrival` (V)
  - [x] 2.2 `desk-shaders.ts`, `desk.ts`, `candle.ts` (pure, tested)
  - [x] 2.3 `ReadingDesk.tsx`: box, canvas or plain image, pointer, loop only in view, reduced motion, daylight, print
  - [x] 2.4 Header on a first visit: the desk beside or under the title; `Read this certificate` opens the reader and reads the sample
  - [x] 2.5 Measure M1 and M2
    - _Requirements: 1, 2, 3, 4_

- [x] 3. W: the words rise
  - [x] 3.1 `--motion-flight`; `flyText` in `src/ui/motion/flight.ts`
  - [x] 3.2 Scan line, box outlines, ink glow in `CertificateImage`; transparent inputs until landing in `FieldCard`; the pen on the cause's modern meaning
  - [x] 3.3 Only after a new read, only when both ends are in view, at most 12; reduced motion as J
  - [x] 3.4 Measure M3
    - _Requirements: 5_

- [x] 4. T: the threads
  - [x] 4.1 Threads in `FamilyTreeView` for a chosen group and for a highlight; none for not-inherited, other or R0
  - [x] 4.2 The ring on my card; fade out; redraw without replay; print; reduced motion
  - [x] 4.3 Measure M4
    - _Requirements: 6_

- [x] 5. F: the plates
  - [x] 5.1 Plate tone and tarnish ring in `shader.ts` and `shade.ts`; their tests
  - [x] 5.2 Blur and the case in `index.css`
    - _Requirements: 7_

- [x] 6. X: what goes
  - [x] 6.1 Legend lines and keys; the tree's example line; tests
    - _Requirements: 8_

- [x] 7. Finish
  - [x] 7.1 `visual-style.md` `## Reading room`; `structure.md`
  - [x] 7.2 The six commands; "Verification" in design.md
    - _Requirements: 9.2_

- [x] 8. Review fixes
  - [x] 8.1 A6: the desk's button and the sample read wait for no unsaved work (contract issue 11); W: a settled rise drops its animations, a typed-in input shows its text (issue 12); `review13.test.ts`
    - _Requirements: 4.2, 5.2, 5.6_
  - [x] 8.2 The GPT review's findings (round 1): checked against the code, the blocking one and ten suggestions fixed with tests; round 2 by Claude
    - _Requirements: 6.2, 6.3, 6.4_
