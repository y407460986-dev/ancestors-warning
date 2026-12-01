---
inclusion: fileMatch
fileMatchPattern: ["src/ui/**", "src/content/**", "**/*.css"]
---

# Visual style

Theme: **the haunted house** (Step 11, `.kiro/specs/haunting/`) — a dark house where the only light is the candle the user holds (the pointer), and the ancestors hang on the walls as portraits. Haunting and polished, but readable and kind. Every spooky element tells the user something:
  - a dead ancestor **opens their eyes and follows the candle**: their record is part of a question for the doctor;
  - a **linen cloth** over a face: this person is not recorded yet;
  - **silver** face = died, **warm** face = living;
  - a **face pressing through the paper** of the reader: how many answers are checked;
  - after a certificate is saved, **the candle goes out** (the blackout), every dead portrait looks at you, and when it relights the new person's cloth has become a face.
- Palette (night is the default; `<html data-lamp="night|day">`, set in `main.tsx` before the first render, chosen with the lamp switch and kept in `localStorage` `ancestors-warning.lamp`; daylight is also the start for `prefers-contrast: more`): near-black walls (`--page` `#0b090a`), cream ink, a faded red for warnings, a cool "ghost" accent for what the reader found, dark wood and brass for the frames (`--wood`, `--brass`). Daylight is grey paper and dark ink. Text tokens are at least 4.5:1 on page and card in both lamps, lines and the focus ring 3:1 (`src/ui/haunt/colours.test.ts`). No `prefers-color-scheme` rules.
- Type: IM Fell English (served from `public/fonts/im-fell-english/`, SIL OFL 1.1) only for headings h1–h3, the tagline and people's names, at 18 px or more, weight 400 (no fake bold; "me" is marked by the frame). Buttons, labels, form text, chips and all medical text use the body serif. Lining figures for ages and years. Never use handwriting fonts for body text.
- The house lives in `src/ui/haunt/`: pure maths (`heights`, `look`, `bake`, `shade`, `scene`, `lamp`, `shader`), one WebGL renderer, a baking worker, one stage loop, and `Portrait`, `CoveredFace`, `PaperFace`, `LampSwitch`. Faces are drawn, never pictures, and a face is chosen only from the id, sex, living/placeholder and the years — never from an illness, a name or a place.
- `prefers-reduced-motion: reduce`: no loop, no flame, no blackout; each picture is drawn once with a still light, eyes simply open or closed. In daylight or without WebGL there is no blackout either; a new portrait just cross-fades.
- What never happens (E): no jump scares (nothing appears suddenly or rushes at you, no sound; light changes take at least 500 ms or use the motion tokens); no flashing (the candle flickers by at most 10 %, nothing blinks more than three times a second); no skulls, blood, wounds or graves; no portraits or scenes on the questions page, the Family Record Page, the letters, the glossary notes or the draft notes; text never below 4.5:1, not even in the blackout, and never over a lit face; everything a face says is also said in text. Print: `.haunt` is hidden and the printed pages look as before.
- A newly recorded ancestor develops once, like an old photograph, in their place in the list or the tree (`data-fresh`); a dead person saved from a certificate at night is revealed by the blackout instead. Revisiting a view never replays it. See "Motion" below.
- The certificate review screen: original image on one side, extracted fields on the other; low-confidence words get a dashed outline on the image and a matching highlight in the field.
- Accessibility: WCAG 2.2 AA contrast, 44px touch targets, full keyboard use, alt text for images, works at 375px width.
- The printable Family Record Page imitates a 19th-century family register: ruled lines, ornamental border, names and dates in ink — and a footer: "Questions for our doctor" with citations.
- Spooky is the costume, not the content: no skulls next to real diseases, no jump scares.

## Reading room
Step 13 (`.kiro/specs/reading-room/`, `kickoff/acceptance/13-reading-room.md`). One material, paper and ink (the record of the dead), and one light, the candle the person holds (the act of reading it). Each piece says something true:
- **The desk:** a first visit lands on My family with the 1912 sample certificate on a dark desk, lit only by the candle, low over the paper, so the folds, the pen strokes and the pressed type rise (`src/ui/reading-room/`, WebGL 2; a plain picture by day; a CSS light without WebGL 2; one still frame under reduced motion). `Read this certificate` reads it at once; it shows only while the reader holds nothing unsaved, so it never pushes a person's read out.
- **The words rise:** after a new read the certificate comes into view, one cool line scans it once, and each detail flies from its box to its place, where its text waits (only transform and opacity move; at most 12; none that the eye cannot follow; J under reduced motion). The cause's modern words are written in after it lands.
- **The threads:** a chosen illness group that can come down a family (heart, cancer, diabetes), or a question's relatives, sends a thread along the tree's lines to me; my portrait gets one ring in its colour. Never for not-inherited, other or R0, nor for an illness marked "not a family risk" (`sendsThread`); the ring only when a thread reaches me; never a colour of risk.
- **The plates:** every portrait is an old plate (lifted shadows, a pressed range, a tarnish ring on silver pictures) in a case of dark velvet with a brass mat; me in brighter brass.

## Motion
One motion language for the whole app (Step 10, `.kiro/specs/motion/`). Motion explains what happened: where a thing came from, where it went, what it belongs to. It is never decoration. One class of state change has one treatment everywhere, and the more often an action repeats, the faster it is. Tokens and rules live in `src/motion.css`; helpers and React pieces in `src/ui/motion/`.

**Tokens** (`:root` in `src/motion.css`, the only place for literal values): `--motion-press` 90ms · `--motion-quick` 160ms · `--motion-base` 240ms · `--motion-exit` 160ms · `--motion-tab` 160ms · `--motion-page` 280ms · `--motion-develop` 700ms · `--motion-flash` 900ms · `--motion-sweep` 1400ms · `--motion-flight` 900ms (Step 13) · `--motion-delay` 200ms · `--motion-stagger` 30ms · `--motion-stagger-max` 300ms · `--motion-ease-out` `cubic-bezier(0.22, 1, 0.36, 1)` (entering, settling) · `--motion-ease-in` `cubic-bezier(0.55, 0, 1, 0.45)` (leaving) · `--motion-ease-in-out` `cubic-bezier(0.65, 0, 0.35, 1)` (moving between two places) · `--motion-linear` `linear` (progress) · `--motion-rise` 8px · `--motion-shift` 16px · `--motion-press-scale` 0.97 · `--motion-zoom` 0.96.

**Classes** (one treatment each):
- **A Hover, press:** colours `--motion-quick` only under `(hover: hover)`; press scales to `--motion-press-scale` in `--motion-press`; the focus ring is instant.
- **B Selected on/off:** colours `--motion-quick`; the nav's current pill glides to the new tab (`nav-current`).
- **C Small thing appears:** fade and a half-rise via `@starting-style` (`.motion-appear`), or a `Disclosure` when it pushes content; reserved status lines only cross-fade.
- **D Panel opens/closes:** `Disclosure` right under the control that opens it; the control stays, with `aria-expanded`.
- **E List changes:** a `change` view transition; each card has its own name only during it, survivors slide, removed cards fade.
- **F View changes:** `tab` cross-fade (`--motion-tab`), `push`/`pop` slide by `--motion-shift` (`--motion-page`); the header stays still.
- **G Dialog:** backdrop fades; the panel grows from `--motion-zoom` and rises; closes faster with `allow-discrete`.
- **H Value changes:** `ChangingText` rolls numbers up or down; a re-read value flashes `--ghost-soft`; "Saving…" waits `--motion-delay`; "Saved" fades in with a `CheckMark`.
- **I Loading:** a `scaleX` bar for downloads; a light sweep (loop) for unknown work; a marching outline on the box being re-read; "Opening…" waits `--motion-delay`.
- **J Work completes:** a new read's boxes and cards come in field order, staggered and capped, once per read.
- **K Errors:** like C or D, never shaking; the input's border turns to warning in `--motion-quick`.
- **L Direct manipulation:** follows the pointer 1:1, at most once per frame; nothing animates its position on resize.
- **M Scrolling:** `scrollIntoView` with `scrollBehavior()`; a "When to ask" link lands on its finding, focuses it and flashes the card.
- **N Tree states:** colour filter colours in `--motion-quick`, the group band grows with `scaleX`; highlighted cards get one soft glow.
- **O Print:** no motion; everything in its final state.

**Rules (P):** animate only opacity, transforms, filter, colours, `box-shadow`, SVG paint, `display`/`overlay`/`visibility` (and `grid-template-rows` only for `.disclosure`); never `all`, height, width, top, left or margin. Times and curves come only from the tokens. Reversible states use transitions (interruptible, reversing from where they are); keyframes only for one-shot entrances and loops. No layout jumps: reserved heights stay, `ChangingText` keeps the line height, in-page entrances move only vertically, no sideways scrollbar during a transition. No flashes for quick work. The same at 375 px and wide, light and candle-light. No Tailwind motion utilities, no `behavior: 'smooth'` or `.animate(` outside `src/ui/motion/`; `src/ui/motion/motion-css.test.ts` and `motion-sources.test.ts` enforce this.

**Reduced motion:** `--motion-rise`, `--motion-shift`, `--motion-press-scale`, `--motion-zoom` and the stagger tokens go to zero or one. Fades and colour changes stay; movement, zoom, staggering, the nav glide, list slides, looping sweeps and smooth scrolling go.
