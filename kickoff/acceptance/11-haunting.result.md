# Step 11 — the haunted house: acceptance result

> 中文说明：第 11 步**验收通过，带 5 个上线前必须修的问题 P2–P6**（2026-11-26 Beijing），全部放进第 12 步最前面。
> - 旧宅外观成了：烛光跟着鼠标，有话要提醒你的祖先睁眼看你，盖布的是还没记录的人；存入证书后熄灯、睁眼、揭布，按任意键可以跳过。日光版、手机宽度、减少动态效果、没有 WebGL、高对比度都查过。
> - 第 10 步遗留的卡顿修好了：40 人的列表改一个名字，最长一帧从 233–317 毫秒降到 34–100 毫秒。
> - 移动烛光时 95% 的帧在 16.7–17.2 毫秒；页面静止时一帧都不画。
> - 六条命令全过：1063 个测试。我的隐藏测试 455 个全过；其中 3 个是我合同写得不清或测试要求了合同没写的东西，已改正。
> - **要修的：** 打印时页头被印出来（P2，回退）；首次打开时显卡准备工作卡住主线程约 0.43 秒，首屏晚 0.6 秒（P3）；第一次移动鼠标卡一帧 0.1 秒（P4）；"不算家族风险"的感染类祖先也睁眼盯人（P5）；纸上的脸要跟着"看着没错"变清楚（P6）。

**Verdict: ACCEPTED with open issues P2–P6** (fixed first in Step 12, before anything goes live). Kiro finished at 13:22 Beijing on 2026-11-26. Verified against `f30b698` plus the staged Step 10 work and contract.

## K — how it was built
| ID | Result | Evidence |
|---|---|---|
| K1 | PASS | `.kiro/specs/haunting/` written first (12:40–12:43 on 11-25; the first code file 12:45): `requirements.md` (EARS), `design.md` (10 Correctness Properties, "How each spooky element helps" with file:line, 20 contract issues, 6 decisions, Verification), `tasks.md` all checked. |
| K2 | PASS | `src/ui/haunt/`: the seven pure files of R, `bake.worker.ts`, `renderer.ts`, `stage.ts`, `Portrait`, `CoveredFace`, `PaperFace`, `LampSwitch`, `HauntLayer`. No new dependency, no picture files. |
| K3 | PASS | `src/content/haunting.ts` exactly T; `check:copy` passes. |
| K4 | PASS | Unit and property tests for every R function and `nearestInView`; colours and contrast from the real `index.css`; portraits never read illnesses, names or places. |
| K5 | PASS | `visual-style.md` (the house, lamp, portraits, E, reduced motion; the spooky line and `## Motion` kept); `structure.md` two lines. |
| K6 | PASS | Every changed or new file is on the K6 list. `index.html` gained only the font preload; `motion.css` only the P1 `[data-vt]` rule and new `.haunt*` rules. `src/core/`, other content, `public/`, package files and `vercel.json` unchanged. |
| K7 | PASS | Below. `STEP11_DONE` was created last. |

| Command | Result |
|---|---|
| `npm run typecheck` | exit 0 |
| `npm test -- --run` | 76 files, **1063 passed**, 1 skipped |
| `npm run build` | no 500 kB warning; `index` 401.2 kB (369.7 kB in Step 10), `bake.worker` 5.6 kB, CSS 42.8 kB |
| `npm run validate:glossary`, `check:copy`, `check:repo` | pass; 34 copy tests; 8 of 8 |
| Hidden suites, Steps 02–11 | **455 of 455** after correcting three of my own tests (below) |

My three corrected tests, each a gap in my contract, not a fault of the code:
1. `needsFrame` at exactly 1500 ms: "within 1500 ms" does not say whether 1500 is inside (Kiro's H14 reads it as inside). The test now checks 1499 and 1501.
2. The review sheet: S named `CertificateReview`, but the details and their checks are in `CertificateReader` (Kiro's H1), so the sheet hangs there.
3. Reduced motion through the Step 10 helper: the contract never asked for it. The stage asks the system and also listens for changes, which the helper does not.

## In the browser (headless Chrome, this machine's Intel HD 5500 through Direct3D 11, the live site's headers including its CSP, scripted by me)
| Check | Result |
|---|---|
| P1: renaming one of 40 people, 10 times | longest frame **34–100 ms**, 1–3 frames over 33 ms (Step 10: 233–317 ms, 5–7) |
| First visit | night; tall header (480 px; 541 px at 375 px); IM Fell English loaded from this site; layout shift 0; one WebGL context |
| Header, candle moving | p95 16.7–16.9 ms (1280, 375, 1920); one frame of 100–117 ms on the first move only (P4) |
| Tree, candle moving | p95 16.7–16.9 ms, longest 17–18 ms |
| Review sheet, candle moving | p95 16.9 ms (Kane read in 56–101 s) |
| At rest | header with the cloth: 20 draws a second (breathing); tree with the header scrolled away: **0 draws** |
| Who stares | Hannah, Walter, Edna, Thomas (silver), Margaret, Arthur (warm); Josiah, Ruth, Alex, Lily do not. Hannah only through R0 (P5) |
| Details | Walter lists "Ask about genetic counseling for Lynch syndrome"; "Open Questions for your doctor" lands on `#finding-R2` with its heading focused; no portrait on that page |
| Saving Kane as Margaret's mother | the tree opens with "… was added" from the start; the three new dead under cloths; the veil rises to 0.2, every dead face stares, and the cloths become faces as it relights (about 2.2 s); frames p95 17 ms, one task of 105–140 ms when the tree renders |
| Skipping | a key at the darkest moment: the veil starts falling at once and is gone in about 0.5 s |
| Daylight | grey paper, day light on the faces, `ancestors-warning.lamp` = `day`; back to night works |
| `prefers-contrast: more`, nothing chosen | starts in daylight |
| Reduced motion | no loop (0 draws while the pointer moves), no flame, pictures drawn once |
| No WebGL | `shade()` draws once, no loop, no blackout, no long task |
| 375 px, 1280, 1920 | no sideways scroll; tree cards 328 × 221, one height |
| Keyboard only | nav, lamp switch, filters, tree cards in order, focus ring 3 px `#ffcf87`; Enter on a card opens its details |
| Print | no portraits, scenes or flame; white paper, dark ink, no animation. **But the header is printed on every page** (P2) |
| Page load | **one task of 395–450 ms** (WebGL setup and program compile) before the first paint; first paint 1.30–1.47 s against 0.80–0.88 s for Step 10 (P3) |
| Claude's built-in browser | the reader cannot start there, in Step 10's build too; Chrome works. Not caused by this step. |

## Open issues (fixed first in Step 12)
- **P2 The header prints (a regression).** `.site-header { display: flow-root }` is unlayered CSS, so it beats Tailwind's `print:hidden` utility on the same element. In Step 10 no `print:hidden` element showed in print; now `header.site-header` does, on My family, the tree, Questions and Ask your elders.
- **P3 The light holds up the first paint.** `createRenderer` creates the context and compiles and links the program at once, then reads `LINK_STATUS`, which waits for the compile. Measured with `KHR_parallel_shader_compile` (available here): no main-thread time, done in 8–9 frames.
- **P4 The first move of the candle stutters.** The first time the flame shows, the GPU builds its gradients (trace: 97 ms raster flush and an ANGLE compile). A flame that is painted while hidden (opacity 0.01 instead of 0) removed it: longest frame 16.8 ms.
- **P5 Reassurance does not stare.** R0 says an infection or injury is *not* usually a family risk, but its relatives open their eyes, because `watchersOf` takes every finding (Kiro's H2 asked for a decision). Decision: a face stares when it has a warning, so R0 is skipped.
- **P6 The face follows the checks.** The review sheet's `amount` counts only `needsCheck`; with Step 12's `Looks right` it must count what is still to check.

Kiro's other contract issues (H1, H3–H20) are accepted as written, including the soft ceiling of the header scene (H5) and the veil of 0.2 (H10), both measured to keep text at 4.5:1.
