# Step 12 — ease: acceptance result

> 中文说明：第 12 步**验收通过，带上线前要修的问题：我发现的 Q1–Q4，加 GPT 审查发现、我核实过的 R1–R8**（2026-11-28 Beijing），全部放进第 12b 步。
> - 整个应用顺手多了：关系只问"他们是谁"，性别跟着关系走，只列能存进去的；生死在年份说不清时才问；每次改动都能撤销、重做（也能按 Ctrl+Z）；后退、前进、刷新都留在原页，滚动位置也回来；填一半的表单换页不丢；读证书时可以去别的页面，也能取消；某一页文件加载失败只影响那一页。
> - 第 11 步留下的都修好了：打印不再印页头；首次打开没有超过 0.1 秒的卡顿；第一次移动烛光不再卡；"不算家族风险"的祖先不再睁眼；纸上的脸跟着核对变清楚。
> - 六条命令全过：1108 个测试。我的隐藏测试 484 个全过；其中 7 个是我合同或测试的问题，已改正（两句合同里的话用了禁用词"safe"，Kiro 改对了）。
> - **要修的：** 证书存进家族时，"是谁的"那一栏要先随便选一个关系才出现，已有父母时没法直接记成祖母（Q1）；存完证书按后退，地址是家族树、显示的却是读证书页（Q2）；首屏仍比第 10 步晚约 0.24 秒，要求 0.15 秒以内（Q3）；一句文字还说"answer"（Q4）。

**Verdict: ACCEPTED with open issues Q1–Q4 and the GPT review's R1–R8** (fixed in Step 12b, `12b-ease-fixes.md`, before anything goes live). Kiro finished at 16:32 Beijing on 2026-11-27. Verified against `f30b698` plus the staged Steps 10–11 and the Step 12 contract.

## K — how it was built
| ID | Result | Evidence |
|---|---|---|
| K1 | PASS | `.kiro/specs/ease/` written first (requirements 15:32, the folder's last new file 15:36 on 11-26; the first code file 15:38): requirements (EARS), design (11 Correctness Properties, "Where the work moved from the person to the system" with file:line, 26 contract issues, 5 decisions, Verification), tasks all checked. Order G, P, R, D, B, N, H, S, C, W, M. |
| K2 | PASS | `src/ui/flow/index.ts`: the exact API of R; imports only core types and pure functions. |
| K3 | PASS | Exactly the W keys changed, except two that contained the banned word "safe" (below). Rules, citations, medical wording, glossary and the six word-for-word sentences unchanged. |
| K4 | PASS | Unit and property tests for every R function (`flow.test.ts`, `flow.property.test.ts`), the ledger (G1), the boundary markup (G3), print CSS (P2), static source checks. |
| K5 | PASS | `product.md` `## Ease` with the eight rules; `structure.md` gains `flow/`. |
| K6 | PASS | Every changed or new file is on the K6 list; `src/ocr/engine.ts` gained only `cancel()`. |
| K7 | PASS | Below. `STEP12_DONE` was created last. |

| Command | Result |
|---|---|
| `npm run typecheck` | exit 0 |
| `npm test -- --run` | 80 files, **1108 passed**, 1 skipped |
| `npm run build` | no 500 kB warning; `index` 386.8 kB (Step 11: 401.2 kB), CSS 46.7 kB |
| `npm run validate:glossary`, `check:copy`, `check:repo` | pass; 135 entries; 36 copy tests; 8 of 8 |
| Hidden suites, Steps 02–12 | **484 of 484** after correcting seven of my own tests (below) |

My seven corrections, each a gap in my contract or tests, not a fault of the code:
1. W `errors['file-check-failed']` said "did not arrive *safely*": the banned-phrase rule forbids "safe". Kiro's *did not arrive intact* is right.
2. W `status.viewFailed` said "Your family record *is safe*": same rule. Kiro's *has not changed* is right (and true).
3. The Step 08 copy test I updated for W still pinned the old `elders.why['unknown-person']`.
4. `structure.md`: my test wanted the literal path; Kiro added `flow/` in the tree, as the file is written.
5. C ("details, never answers") against K3 ("nothing else in `src/content/` changes"): Kiro kept `fields.rereadFailed` by K3. It changes in Step 12b (Q4).
6. The Step 11 privacy test matched a `PerformanceEntry`'s `.name` in the renderer: not a person's name.
7. What `Ledger.replace` returns is not fixed by R; Kiro returns the new record.

## In the browser (headless Chrome, this machine's Intel HD 5500 through Direct3D 11, the live site's headers including its CSP, scripted by me with real clicks and typing)
| Check | Result |
|---|---|
| P2 print, every view (My family, reader, tree, Family Record, Questions, letters, elders) | **0** `print:hidden` elements shown; the header is `display: none` |
| P3 first visit, 12 runs | longest task **80 ms** (no task over 100 ms; Step 11: 395–450 ms). First contentful paint median **1119 ms** against Step 10's **884 ms** in the same session (6 interleaved runs each): **235 ms later, over the 150 ms allowed (Q3)**. About 120 ms of it is the header waiting unseen while the record loads |
| P4 first candle move | longest frame **17.0–17.1 ms** at 1280 and 375 px, 0 over 33 ms (Step 11: 100–117 ms) |
| Header, candle moving | p95 16.8 ms (1280, 375), longest 17.0–17.2 ms |
| Tree, candle moving | p95 16.9 ms, longest 17.0–18.4 ms |
| At rest | header with the cloth 61 draws in 3 s (breathing); tree with the header scrolled away **0 draws** |
| P5 who stares | Walter, Edna, Margaret, Arthur, Thomas; **Hannah no longer** (R0 only) |
| P1 renaming one of 40 people | longest frame 66–134 ms, 3–5 frames over 33 ms (Step 11: 34–100 ms, 1–3; Step 10: 233–317 ms) |
| Hand path at 1280 and 375 px | first visit shows only My family and Read a certificate → name → mother, father, sister each preselected in turn, sex never asked, nobody recorded as dead; a father with no years is asked *living or has died* (focus on the choice, the error goes when answered) → mother and father no longer offered → a reopened form is empty → a half-filled form survives a trip to the tree → two edit forms saved at once keep both changes → Kane read while on Questions: a working mark, then a dot and "The certificate is ready to check." (30–32 s) → `Looks right` turns "9 details need checking." into 8 → the review folds the details → the word list for a female: sister, daughter, *Not sure yet* last, nothing chosen → **to record her as my mother's mother a wrong word must be chosen first, because *of* appears only after a word (Q1)** → in the tree as grandmother with her two parents → Undo 7 → 4 cards, Redo → 7 → Back through 8 entries stays on the site, **but the entry of the saved certificate shows the reader under `#family-tree` (Q2)** → Forward, reload stays on the page with the record → Delete everything asks, with `Keep` → no sideways scroll. 28 of 31 and 30 of 32 checks; the failures are Q1 and Q2 |
| G3 the tree's file refused (404) | the tree shows "This page could not be opened. Your family record has not changed." with `Reload`; header, nav, save status, My family (10 cards), the backup button and Questions keep working; the next visit tries again |
| N2 Cancel | while the reader starts and while it reads: back to the samples at once; a third read then finishes (51 s) |
| N3 leaving the page | asks only while a form holds typed input; not after saving, not on an empty page |
| B1 Ctrl+Z | undoes showing the example, again redoes it |
| N1 scroll | the tree scrolled to 900 px, Questions, Back: 900 px again |
| B4, S3, S4 | the selected card pressed again closes; the first chip is `Show everyone`, pressed; `Edit Josiah Ashdown` opens My family with his name field focused; `Write down the answer` opens "Add a relative" with its name field focused |
| Claude's built-in browser | first visit, name, "Add a relative" with the six words, nav with counts, `Undo` beside the status: as designed. The reader still cannot start there (Step 11's finding). |

## Open issues (fixed in Step 12b)
- **Q1** The review's *of* appears only after a word is chosen, while the words depend on *of*.
- **Q2** `saveCertificate` writes its history entry without updating the entry the app thinks is shown; the scroll handler then overwrites the tree's entry with the reader's.
- **Q3** First contentful paint 235 ms after Step 10's (allowed: 150 ms).
- **Q4** `fields.rereadFailed` still says "answer".

## GPT review (round 1, 2026-11-28, read-only, the whole change since `f30b698`: Steps 10–12)
Eight findings marked blocking and five suggestions, each checked by me against the code. Six of the eight happen with ordinary use and go first in Step 12b (R1–R6):
- **R1** the person and illness forms write back everything they opened with, so a change made meanwhile (Undo, or a certificate saved for the same person while My family stays mounted) is undone;
- **R2** after Undo the tree's highlight still shows a doctor question the family no longer has (a wrong medical message);
- **R3** a person of unknown sex connected as *Mother* can take the father's placeholder;
- **R4** a filled "Add a relative" form switches from *Father* to *Sister* by itself when Redo adds a father;
- **R5** with a real person added to the example family, *Clear the example* removes them without asking, and a backup opens over them without asking;
- **R6** a change arriving while Delete everything runs can write the record back. This one and the first trigger of R5 (a file read still pending while the person types) need two actions within milliseconds; they are fixed because the fix is small.

Two suggestions are adopted (R7 Cancel keeps the last read; R8 every field of the illness form counts as unsaved work). The other three are my Q1, Q2 and Q3.

Kiro's 26 contract issues are accepted as written, including the two "safe" sentences (1, 2), the press scale defined inside the motion media query (3), clearing the example as a change with Undo (13), and the renderer starting after load, the first paint, the fonts and three smooth frames (25).
