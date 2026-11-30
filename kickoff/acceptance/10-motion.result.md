# Step 10 — motion: acceptance result

> 中文说明：第 10 步**验收通过，带一个必须先修的问题 P1**（2026-11-25 Beijing）。
> - 整个应用有了一套动效语言：112 处状态变化都登记在案，同一类变化用同一种处理；可以打断、反向接上；减少动态效果、打印、375 到 1920 像素、深浅两种主题都查过。
> - 存入证书后会跳到家族树，新祖先在自己的位置上显影，再进页面不会重放。
> - 六条命令全过：967 个测试通过。我的隐藏测试 409 个：408 个通过，另 1 个是我的测试写得太死（要求文档里出现一个具体的词），改正后通过。
> - **P1：** 40 人的家族列表改一个人时，画面会卡住约 0.3 秒。原因是所有卡片都参与位移动画，这是我合同里的写法造成的。只让屏幕上看得见的卡片参与，就恢复流畅（已试过）。放进第 11 步，第一件事就修。

**Verdict: ACCEPTED with open issue P1** (fixed first in Step 11). Kiro finished at 11:13 Beijing. Verified against `f30b698` plus the staged contract.

## K — how it was built
| ID | Result | Evidence |
|---|---|---|
| K1 | PASS | `.kiro/specs/motion/`: `requirements.md` (11 requirements, EARS), `design.md` (8 Correctness Properties, inventory of 112 state changes with file:line, class and treatment, 16 contract issues, 6 decisions, Verification), `tasks.md` all checked. Note: `design.md` and `tasks.md` were written after the code; Step 11 asks for all three first. |
| K2 | PASS | `src/ui/motion/`: the R API exactly, plus `Disclosure`, `ChangingText`, `CheckMark`, `usePresence`. Package files unchanged. |
| K3 | PASS | 20 tokens in `src/motion.css`; no Tailwind motion utilities; `.fade-in-photo` and the `0.01ms` rule are gone. |
| K4 | PASS | 51 new tests, two of them enforce the language over all CSS and UI code. |
| K5 | PASS | `visual-style.md` `## Motion` (tokens, A–O, P, reduced motion); `structure.md` two lines. |
| K6 | PASS | 31 changed files and the new ones are all on the K6 list. `src/core/`, `src/content/`, package files, `index.html` and `vercel.json` unchanged. Kiro's browser scripts stayed in the system temp folder. |
| K7 | PASS | Below. `STEP10_DONE` was created last. |

| Command | Result |
|---|---|
| `npm run typecheck` | exit 0 |
| `npm test -- --run` | 65 files, **967 passed**, 1 skipped |
| `npm run build` | no 500 kB warning; `index` 369.67 kB, `motion` 7.91 kB, CSS 38.32 kB |
| `npm run validate:glossary`, `check:copy`, `check:repo` | 135 entries; 31 passed; 8 of 8 |
| Hidden suites, Steps 02–10 | **409 of 409** after correcting one of my own tests (it wanted the literal text `prefers-reduced-motion` in the steering file; the contract asks for the behaviour, which is there) |

## In the browser (headless Chrome on this machine's Intel HD 5500, scripted by me)
| Check | Result |
|---|---|
| Tab switches, 10 and 40 people | layout shift 0; frames 16–17 ms during the motion, the first frame after the click 33–150 ms (rendering the new view) |
| Colour filter on / off | layout shift 0; longest frame 133 / 34 ms |
| Person details closed and reopened after 60 ms | the same element, 325 px → 342 px, no jump |
| Dialog cancelled 80 ms after opening | reverses from opacity 0.52 / scale 0.98 and is gone at rest |
| Reduced motion | rise 0 px, press scale 1, no looping animation |
| Print | no animation, no transition on any element |
| 375 px (light, dark), 1920 px, all five views during their transitions | no sideways scroll |
| Reading the Kane sample | 47 s; 12 answers come in 30 ms apart, capped at 300 ms |
| Saving it (as a parent of Margaret) | Family tree opens, "… was added", three people `new-dead`, the first one in view; longest frame 151 ms |
| Leaving and coming back | nothing replays |
| Console | no errors |

## P1 — open: a change on a long list drops frames
Renaming one of 40 people (P asks for full frame rate here), three runs each:

| Variant | Longest frame | Frames over 33 ms | Long tasks |
|---|---|---|---|
| as built | 233–317 ms | 5–7 | 3–7 of 55–96 ms |
| no view transition | 17–18 ms | 0 | 0 |
| only cards on screen take a name (tried by injection) | 34–83 ms | 1–4 | 0–1 |

Cause: during `change` every `.person-card` and `.tree-card` gets its own `view-transition-name`, so the browser captures 40 large cards twice. That was the contract's wording (E), not a mistake of Kiro's. The fix is specified in Step 11, section P1.

## Noted, not blocking
- A commit now runs inside the transition callback, one or two frames after the click. Two commits started within that time would both start from the old record, so the second would win. No two commits are reachable that fast by hand (each needs a form or a dialog), so nothing is changed.
- M7: named tree cards are drawn above the tree's scroll box for 240 ms. P1 makes this rarer.
