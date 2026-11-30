# Step 13 — the reading room: interface & acceptance criteria

> 中文说明：第 13 步把网站的样子从"深色表单 + 鬼屋装饰"改成一个完整的场景：**烛光读信室**。全站只有一种材质（纸和墨）、一种光（你手里的蜡烛）。方向由 Claude 定（用户授权"这次你主导"），样品在 `kickoff/acceptance/13-reading-room/prototype.html`，线上样品 https://claude.ai/artifact/2N8xDUo8urHBoNVeK8sp4P 。
> - **A 一打开就是证书：** 首次访问的页头不再是一大片黑和蒙布脸，而是 1912 年那张真证书，摆在黑暗的桌上；鼠标或手指是蜡烛，光贴着纸面斜照，折痕、笔画、铅字压痕浮出来。旁边一个按钮"读这张证书"。
> - **W 字从纸上浮起来：** 读完一张证书时，一道冷光从上往下扫过图片，每个读到的字发光、离开纸面、飞进右边对应的格子；病名下面的现代说法像钢笔一样写出来。
> - **T 病顺着家族线流到你：** 家族树里选一种病（或从医生问题跳过来），一条彩色的线从得过的亲人出发，沿着家族连线流到"你"。
> - **F 人像改成老底片：** 保留现在的脸，加老照片的色调、氧化圈、柔焦，画框改成丝绒相盒加黄铜衬框。
> - **X 删掉多余的：** 人像图例两行、家族树上重复的示例提示、首次访问的蒙布脸。
> - 健康内容一字不改；第 10–12b 步的规则全部继续成立。时间不够时按 A、W、T、F、X 的顺序做完一节算一节，不留半成品。

## Why
The site works and is careful, but it looks like a dark form with a haunted costume on top: the first screen is a black field, a blurred cloth and a name form, so the one thing this product does that nobody else does — reading a century-old handwritten certificate — is hidden behind a button; the procedural faces look crude at tree size and need a legend to say what they mean; and banners stack above every page. From first principles the product is about two things: **paper and ink** (the record of the dead) and **the candle** (the act of reading it). Every piece below makes one of those visible and says something true to the person. The prototype shows each piece working with the real sample certificate and the app's real portraits.

## K — How Kiro must do it
| ID | Requirement |
|---|---|
| K1 | **Spec workflow:** a new spec `.kiro/specs/reading-room/`: `requirements.md` (EARS), `design.md` (Correctness Properties, "Contract issues found", "Verification" with the numbers of M), `tasks.md`. Write all three **before** the code. Build in the order **A, W, T, F, X**. Each section is finished (code, tests, measured) before the next begins; if time runs out, stop after a finished section and say in `design.md` which sections were not built. Never leave a half-built section in the code. |
| K2 | Read `kickoff/acceptance/13-reading-room/prototype.html` first: its two shaders, its timings and its route drawing are the reference. Port them; do not invent a different look. |
| K3 | **Only touch:** `.kiro/specs/reading-room/`, `src/ui/**` (new folder `src/ui/reading-room/`), `src/App.tsx`, `src/index.css`, `src/motion.css`, the `src/content/` keys of V and their tests, `.kiro/steering/visual-style.md` (a section `## Reading room`), `.kiro/steering/structure.md` (the new folder), and **one** new file `public/arrival/1912-kane-1600.jpg` (copy it from `kickoff/acceptance/13-reading-room/kane.jpg`). **Do not change** `src/core/`, `src/demo/`, `src/ocr/`, `src/storage/`, `src/data/`, `scripts/`, `eval/`, `kickoff/`, `.kiro/hooks/`, package files, `vite.config.ts`, `vercel.json`, `index.html`. No new dependencies. Do not read or change `.claude/` or `.vercel/`. Do not commit. |
| K4 | The pure API of R, exactly, with unit and property tests; a markup test for each fallback of A4; static source checks that the new animations use only the motion tokens and transform/opacity/filter/SVG paint (Step 10 P) and that `src/ui/reading-room/` has no `Math.random` and no clock in its pure module. |
| K5 | `npm run typecheck`, `npm test -- --run`, `npm run build` (no 500 kB warning), `npm run validate:glossary`, `npm run check:copy`, `npm run check:repo` all pass; every Step 10, 11, 12 and 12b rule still holds (no jump scares, no flashing, contrast, reduced motion, print, ease rules). **Last action:** an empty `STEP13_DONE` in the repo root. |

## R — The pure API (exact), `src/ui/reading-room/index.ts`
No React, no DOM, no clock, no randomness.
```ts
import type { Box, FieldKey } from '../../core/certificate';
import type { PersonId } from '../../core/graph';
import type { ConditionGroup } from '../../core/insights';
import type { TreeGeometry } from '../tree-geometry';

export type XY = readonly [number, number];

/** W: when each detail leaves the paper. Boxes sorted by their vertical centre, then by their left edge; the scan runs
 *  from the top of the highest box to the bottom of the lowest in `scanMs`, and a detail leaves when the scan reaches
 *  its box's vertical centre. Details without a box are left out. `at` is in ms from the start, 0 ≤ at ≤ scanMs. */
export function liftOrder(boxes: Readonly<Partial<Record<FieldKey, Box>>>, scanMs: number): { key: FieldKey; at: number }[];

/** T: the way along the tree's connector lines from one person's card to another's, or null when no line joins them.
 *  The first point lies on the edge of `from`'s card, the last on the top edge of `to`'s card, and every piece between
 *  two points lies on one of `geometry.segments` (split where lines meet) or runs inside the card of a person it passes
 *  through (the card hides it). The shortest such way. */
export function threadRoute(geometry: TreeGeometry, from: PersonId, to: PersonId): XY[] | null;

/** T6: whether an illness group sends a thread to "me": heart, cancer and diabetes do; not-inherited and other do not. */
export function groupSendsThread(group: ConditionGroup): boolean;
```

## A — The arrival: the certificate under the candle
- **A1 Where.** On a first visit at night (nobody recorded, `tall` today), the header's covered face is replaced by **the reading desk**: the 1912 sample certificate (`public/arrival/1912-kane-1600.jpg`, the same public-domain sample as `kane-1912` in `public/samples/samples.json`) on a dark desk, lit only by the candle. Wide screens (≥ 1024 px): two columns, the title, tagline, the line `arrival.lede`, the nav and the button `arrival.read` on the left, the desk on the right. Narrow: title, tagline, lede, nav and `arrival.read`, then the desk, then `arrival.hint`. The desk keeps its box from the first paint (`aspect-ratio: 1600 / 1486`), so nothing shifts when it appears. Returning visits keep today's header.
- **A2 The light** (port the prototype's `RELIEF` and `LIGHT` shaders, WebGL 2). Once, after the image has loaded: a relief texture of the sheet (pen strokes and pressed type sunk in from the ink, a low cockle of the paper, fibres, a vertical and a horizontal fold, the desk flat). Every frame: one candle at the pointer, low over the paper (height 0.115 of the sheet's height), its light falling off with distance, a faint sheen on the ink, a small flame glow at the candle, the room fading into `--page` at every edge, film grain. When the pointer has not moved for 2.6 s or has left the desk, the candle drifts slowly over the sheet (the prototype's path); the pointer takes it back at once. Flicker at most ±6 %.
- **A3 Cost.** It draws only while the desk is in view and the tab is visible; it stops at rest when out of view (0 draws). At most 1.8 million pixels. The image and the relief start after the first paint (reuse Step 12's `afterFirstPaint`); the first contentful paint, the longest task and the layout shift stay within M.
- **A4 Fallbacks.** Reduced motion: one still frame with the candle over the name line, no drift, no flicker; the pointer still moves the light (direct manipulation, Step 10 L), drawn once per move. Daylight (`data-lamp="day"`) and `prefers-contrast: more`: the certificate as a plain image on the grey paper, no candle. No WebGL 2, a failed compile or a lost context: the plain image under a CSS light that follows the pointer (the prototype's `.flat`). Print: hidden.
- **A5 Words and access.** The canvas is `role="img"` with `arrival.alt`; it is not a tab stop and takes no keyboard focus; the hint is visible text. The title, tagline and nav keep 4.5:1 (they sit beside the desk, never on it).
- **A6 Read this certificate.** `arrival.read` opens the reader with the same sample and starts reading it at once, as the reader's own sample button does (N2: the read goes on if the person moves to another page).

## W — The words rise
- **W1 When.** When a **new read** of a certificate finishes (not a re-read of one box, not a stored read shown again, not when coming back to the reader), the reader shows the read once with W instead of Step 10's J stagger. Once per read (J).
- **W2 The scan.** A cool line (`--ghost`) passes once from the top of the highest box to the bottom of the lowest over the image, in `--motion-sweep`. As it reaches each box (`liftOrder`), the box outline draws in (`stroke-dashoffset`, `--motion-quick`) and the handwriting inside the box glows `--ghost` for a moment: an SVG `<image>` of the same picture clipped to the box with a filter that turns dark ink into ghost light (`feColorMatrix` → `feGaussianBlur` → merge). Boxes that need checking stay dashed, as now.
- **W3 The flight.** At each detail's `at`, a copy of its text rises from its box and flies to the detail's input in its `FieldCard`: one absolutely placed, `aria-hidden` element in a layer over the page, moved only with `transform` and `opacity`, arcing upward, a new token `--motion-flight` (900 ms) with `--motion-ease-in-out`, starting at the box's text size and landing at the input's. While a word is in flight its input's text is transparent; when it lands the text fades to `--ink`. Screen readers get every value at once (only the colour waits). All rectangles are measured once at the start; scrolling during a flight does not break it (page coordinates).
- **W4 Only what the eye can follow.** A detail flies only when its box and its input are both at least half in view when it would leave; otherwise its card comes in as J does now. At most 12 words fly.
- **W5 Today's words.** For the cause fields, the first time their glossary note appears after a W read, its modern meaning writes in from left to right like a pen (a moving mask, `--motion-develop`), after the cause has landed. The words themselves are the glossary's, unchanged.
- **W6** Reduced motion: no scan, no flight, no pen; J as now. A re-read of one box keeps H (the flash).

## T — What came down to you
- **T1 When.** In the tree, when an illness group is chosen with the group chips, or the tree shows a question's relatives (the highlight of Step 12 S3 / 12b R2): from each marked relative a thread in the group's colour (a highlight: the colour of its question's group) runs along the connector lines to **me**, all threads starting together, about 340 px/s, each between 600 ms and 1800 ms (`threadRoute`; drawn with `stroke-dashoffset`; under it the same path, wider, blurred, at 35 % opacity). Where a thread passes behind a card the card hides it.
- **T2** When the threads reach me, my card gets one soft ring in that colour (Step 10 N, one glow). Clearing the chip or the highlight fades the threads out in `--motion-exit`. A change of the family redraws them at once (no replay).
- **T3** Reduced motion: drawn at once. Print: no threads. A relative with no line to me (`null`) gets no thread.
- **T4 Accessibility.** Threads are decorative (`aria-hidden`); what they show is already said in text (the chips' status line, the highlight banner, each card's "Part of a question for your doctor").
- **T5 Meaning.** A thread says only "this relative's illness is in the chosen group, or behind this question". **No thread** for a group that is not a family risk (`groupSendsThread` false: not-inherited, other) and none from a relative whose only marked finding is R0 (as P5 of Step 12: reassurance does not stare).

## F — The faces as old plates
- **F1 Tone.** In `shader.ts`, the final tone becomes an old plate: the shadows lifted and the range pressed (`k' = 0.07 + 0.86 · mix(k, sqrt(k), 0.5)`), silver pictures (died) get a tarnish ring near the oval's rim (blue, then magenta, then amber, from radius 0.72 to 0.98, adding at most 0.12 to a channel), warm pictures (living) none. Only arithmetic, `exp`, `sqrt` and `sin` (Step 11 R). Grain stays at 12 a second.
- **F2 Softness.** A long exposure: portraits in the tree and on My family get `filter: blur(0.5px)` on their canvas. If M's frame budget fails with it, drop the blur and say so under "Verification".
- **F3 The case.** Each portrait sits in a case: dark velvet, a brass mat, an oval opening with a fine bevel (CSS gradients and shadows only), as in the prototype; me in brighter brass. No text over a face (Step 11 E).

## X — What goes
- **X1** The two legend lines `hauntingCopy.tree.watching` and `hauntingCopy.tree.covered` go from the tree (each card already says it in words: `hauntingCopy.card.watching`, and a covered face is named on its card); `hauntingCopy.tree.drawn` (*All faces are drawings…*) stays. Remove the two keys and update the copy tests that pin them.
- **X2** The tree's box with `familyTreeCopy.example.shown` goes (keep the key: the Family page may still use it; remove only its use in the tree): the fictional banner above already says it, with its own Clear button.
- **X3** The first visit's covered face goes (replaced by A); returning visits keep theirs.

## V — The new words (exact; `src/content/haunting.ts`, a new group `hauntingCopy.arrival`)
| Key | Text |
|---|---|
| `arrival.lede` | `A real death certificate from 1912, filled in by hand. Hold your candle low over it.` |
| `arrival.alt` | `A 1912 death certificate from Pennsylvania, filled in by hand, on a dark desk lit by a candle.` |
| `arrival.hint` | `Move the pointer, or drag a finger, to carry the candle.` |
| `arrival.read` | `Read this certificate` |

## E — What must never happen (adds to Step 11's)
- Nothing in W or T moves faster than its token, and nothing blinks or flashes; the scan line passes once.
- No thread, glow or colour suggests a diagnosis or a risk level: a thread is a line of family, never a percentage, a heat or a warning colour of its own.
- No text is ever drawn over the lit certificate, a face or a thread.

## M — Measurements (Claude verifies, headless Chrome on this machine, the live site's headers)
1. First visit, 6 fresh-profile runs each, interleaved with Step 12b's build: median first contentful paint within **150 ms** of 12b's; no task over **100 ms**; layout shift **0** (first visit and returning visit).
2. Moving the candle over the desk at 1280 and 375 px for 3 s: p95 frame **≤ 17 ms**, longest **≤ 34 ms**; desk scrolled out of view: **0** draws in 3 s.
3. A W read of the Kane sample at 1280 px: longest frame during the flights **≤ 34 ms**; no layout shift.
4. The tree with a group chosen, threads running: p95 frame **≤ 17 ms**.

## Acceptance (Claude verifies)
1. Hidden tests for R (`liftOrder`, `threadRoute` on the example family, `groupSendsThread`) and V; all hidden suites of Steps 2–12b.
2. By hand at 1280 and 375 px: a first visit shows the lit certificate; `Read this certificate` reads it and the details fly into their cards; the cause's modern words write in; the tree with Cancer chosen sends threads from Walter, Edna and Arthur to Alex, none with "Other or not known"; Questions → `Show these relatives` sends threads to me; reduced motion, daylight, no WebGL 2 and print each look as A4/W6/T3 say; the Step 12 hand path still passes.
3. M.
4. GPT reviews the change before it goes live.
