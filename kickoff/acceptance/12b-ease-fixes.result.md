# Step 12b — ease fixes: acceptance result

> 中文说明：第 12b 步**验收通过**（2026-11-30 Beijing）。Kiro 做完了 R1–R6 和 Q1–Q4、R7、R8 的大部分后反复出问题停下，用户让 Claude 直接接手：Claude 修了 Kiro 留下的两个测试错误，补完验证。
> - 证书上的人可以直接记成"母亲的母亲"，不用先选错；存完证书按后退，每一页都和地址对得上。
> - 表单只存改过的内容；撤销后家族树不再显示已不成立的医生问题；"添加亲人"表单不会自己换关系；往示例里加了真人后清除示例会先问；删除全部时不再接受改动；取消新图片不会丢掉上一次读好的证书；疾病表单每一栏都算没存的内容。
> - 首屏：从页面结构就绪到首屏出现中位数 406 毫秒（要求 465 以内），没有超过 100 毫秒的卡顿，页面跳动为 0。
> - GPT 第二轮审查又找出 5 处要先撤销或同时做两件事才会碰到的数据问题，Claude 逐条核实后都修了，每处配了测试。

**Verdict: ACCEPTED.** Verified against `f30b698` plus the staged Steps 10–12.

## How it was built
Kiro wrote the spec section `## Step 12b` (requirements 16–28, design with contract issues 27–35, tasks 13–25) and the code for every item, and ticked R1–R6. It stopped before finishing its checks. Claude, at the user's request, took over: fixed a type error in `src/ui/first-paint.test.ts` (a callback narrowed to `never`) and a count in the same file that also matched the interface's `setItem(`, ticked the remaining tasks, added contract issue 36 and wrote "Verification" in `design.md`. Claude changed product code only for the five blocking findings of GPT's second review and one of its suggestions (below).

| Command | Result |
|---|---|
| `npm run typecheck` | exit 0 |
| `npm test -- --run` | 89 files, **1169 passed**, 1 skipped |
| `npm run build` | no 500 kB warning; `index` 390.3 kB |
| `npm run validate:glossary`, `check:copy`, `check:repo` | pass; 135 entries; 8 of 8 |
| Hidden suites, Steps 02–12b | **491 of 491** after correcting one of my own tests (below) |

My correction: the Step 12 hidden test said the fictional banner never uses a dialog (Step 12 B2: clear at once, with Undo). 12b R5 makes it ask exactly when the person added someone; the test now checks that it asks about the added people.

## In the browser (headless Chrome, the live site's headers, real clicks and typing)
| Check | Result |
|---|---|
| Step 12 hand path, now with Q1 and Q2, at 1280 and 375 px | **32 of 32** each: Kane saved as Bea's mother (*of* chosen first, no wrong word before) and shown as grandmother; Undo 7 → 4 cards, Redo → 7; Back through 8 entries, **0** views that do not match their address; Forward, reload |
| R1 | rename, open the form again, Undo, save only a place of birth: the name stays undone, the place is kept |
| R2 | Arthur's bowel cancer changed to 42, *Show these relatives*, Undo: the tree no longer mentions 42 |
| R4 | mother and father recorded, father undone, *Father* chosen and a name typed, Redo: nothing chosen, the name kept; saving asks *Choose how they are related* and saves nothing |
| R5 | the example alone clears at once; with a real person added it asks *Clear the example and the people you added?*, naming them, `Keep` / `Clear the example`; Keep keeps everyone |
| Q3, 6 interleaved fresh-profile runs | DOMContentLoaded → first contentful paint median **406.5 ms** (≤ 465; Step 10 305; Step 12 519–557); first contentful paint 1049.5 ms against Step 10's 855.5 ms; longest task 99 ms |
| Layout shift | **0** on a first visit and on returning visits to My family, the tree and Questions |

R3, R6, R7 and R8 are covered by unit and property tests (`flow.test.ts`, `save-queue.test.ts`, `reader-slots.test.ts`, `form-changes.test.ts`).

## GPT review (round 2, 2026-11-30, read-only, the whole uncommitted change)
Five findings marked blocking, each checked by me against the code and real; all need an Undo, a Delete everything or a new image in the middle of something else. Fixed by Claude, each with a test of the case as written (`src/ui/review2.test.ts`):
1. **A text-only illness edit overwrote the latest category** (`condition-form.ts`): the form handed the category over with the text. Now only a changed category goes; a changed text or chosen term keeps the latest category and works the modern term and heritability out again against it.
2. **A death-year-only edit could leave a living person with a death year** (`person-form.ts`): the death year now goes with "has died", as the form shows it.
3. **A placeholder of the example holding a real certificate was not counted** (`example.ts`): a placeholder with a source or an illness now counts as someone real.
4. **A backup still being read when Delete everything starts could open afterwards** (`DataPanel.tsx`): Delete everything now invalidates any read in progress and its question.
5. **A read saved while a new image was prepared could be saved again** (`CertificateReader.tsx`): it now comes back as saved.

Of the five suggestions one is adopted: a corrected read kept behind *Back to the last certificate* and not added counts as unsaved work. Not adopted (none can lose or change a record): the certificate relation left blank by Redo ends in the parent-limit error; the highlight banner keeps its old text during its 160 ms exit; an untouched Add-a-relative form loses its shown default when typing starts after Redo; a returning visitor with no hint yet (the first visit after this release) sees the header settle once.

## Live (2026-11-30, commit `767c385`, https://ancestors-warning.vercel.app)
The live headers (COOP, COEP, CSP) as before; it serves the build of the commit. The Step 12 hand path by real clicks against the live site, 30 of 32: the two checks made 1.8 s after pressing the sample (the working mark and the Cancel line) came before this machine's slow connection had fetched the sample and the reading tools; the read then finished (263 s, the first download of the reading tools here) and every later check passed, Q1 and Q2 included.

## Contract issues accepted
Kiro's 27–35 as written, and 36: with only a father recorded a second father may still be added, so R4's scenario needs both parents recorded first.

## Left as it is
The first contentful paint is still about 0.19 s after Step 10's in absolute time; what remains comes before DOMContentLoaded (the larger script of Steps 11–12), not from the header.
