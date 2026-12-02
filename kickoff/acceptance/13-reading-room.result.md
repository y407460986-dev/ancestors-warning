# Step 13 — the reading room: acceptance result

> 中文说明：第 13 步**验收通过**（2026-11-30 Beijing）。Kiro 反复出问题后用户让 Claude 直接接手，这一步的代码、规格和测试都由 Claude 写。
> - **首屏：** 第一次打开就是 1912 年那张真证书，摆在黑暗的桌上，鼠标或手指是蜡烛，斜光照出折痕和笔迹；旁边"Read this certificate"一按就开始读。
> - **字飞进表格：** 读完后证书滚到眼前，一道冷光扫过，读到的字从纸上飞进对应的格子；病名的现代说法像钢笔一样写出来。
> - **家族线：** 选一种会遗传的病（心血管、癌症、糖尿病）或从医生问题跳过来，彩线从得过的亲人沿家族线流到"你"。
> - **老照片人像：** 色调变成老底片，银色的边缘有氧化圈，装进丝绒相盒和黄铜衬框；家族树上两行人像图例删掉了。
> - 首屏不比 12b 慢，没有超过 0.1 秒的卡顿；移动烛光每帧约 16.7 毫秒，移出屏幕后不再画。
> - **审查（2026-12-01）：** GPT 第一轮查出 1 个挡上线的问题（标了“不是家族风险”的病还会画家族线），已修；另修了它的 10 条建议和 Claude 自己查出的 4 个问题（桌上按钮可能挤掉没保存的读取、切回读证书页会重放、滚动时页面跳一下等）。第二轮应用户要求由 Claude 自己审。

**Verdict: ACCEPTED.** Built and verified by Claude against `767c385` (Steps 10–12b, live).

## How it was built
Spec first (`.kiro/specs/reading-room/`: requirements in EARS, design with 13 contract issues (three from the reviews) and the decisions, tasks), then the code in the order A, W, T, F, X, then the tests and the measurements. Claude built this step directly at the user's request (Kiro had stopped during Step 12b); the hackathon write-up says so.

See "Verification" below for the commands and the browser checks.

## Verification
| Command | Result |
|---|---|
| `npm run typecheck` | exit 0 |
| `npm test -- --run` | 94 files, **1227 passed**, 1 skipped |
| `npm run build` | no 500 kB warning; `index` 396.1 kB (the reading room's pure helpers now share a lazy chunk with the tree and the reader) |
| `npm run validate:glossary`, `check:copy`, `check:repo` | pass |
| Hidden suites, Steps 02–13 | **508 of 508** (Step 13: R and V, 17 of 17); four older hidden tests updated for what Step 13 changes on purpose: the plate lifts the darkest shadow to 7 % (Step 11 "nearly black"), the desk's second WebGL context, the copy of V and X1, the `flight` token |

In headless Chrome on this machine (Intel HD 5500), the live headers:
| Check | Result |
|---|---|
| M1 first visit, 6 interleaved fresh-profile runs against 12b's build (final build) | first contentful paint median **949 ms** (12b 1024 ms); DOMContentLoaded → first contentful paint 373 ms (12b 416); longest task **81 ms** (12b 78) (the first build had one task of 1094 ms: the picture's decode, upload, mipmaps and relief in one go; now decoded off the main thread, built a step a frame, the relief at half size) |
| M2 the candle over the desk, 3 s | p95 **16.7 ms**, longest 17.0 ms at 1280 px; 16.8 / 17.1 ms at 375 px; scrolled out of view: **0** draws in 3 s |
| M3 a W read of the sample at 1280 px, 8 runs | during the flights no frame over 34 ms; every detail landed (11 of 11). Before them, as the read's details are first drawn, one frame of 67–233 ms (median 169) and one of 50–100 ms (12b at the same moment, one run: 83 ms). Layout shift after the read 0.011–0.020 (the progress panel closing); up to 0.12 before the scroll waited for it |
| M4 the tree, Cancer chosen | p95 **16.8 ms**, longest 33.5 ms at 1280 px, 33–67 ms at 375 px, 6 thread pieces (12b, the same click at 1280 px: longest 51 ms) |
| A4 fallbacks | night: lit, drawing, `display: none` in print; reduced motion: lit, **0** draws at rest; daylight: the plain picture, no hint; no WebGL: the picture under the CSS light |
| Step 12 hand path and the 12b scenarios on this build | **32 of 32** at 1280 and at 375 px; R1, R2, R4, R5 **9 of 9** |
| Look, 1280 and 375 px | the desk beside the title (stacked under it at 375 px, no sideways scroll); the details fly into their inputs and land in place; the threads from Walter, Edna and Arthur reach Alex, whose case gets one lilac ring; the cases are velvet and brass |

## Found by Claude before the review (2026-12-01)
1. **The desk's button could push out a corrected read that was not added** (`App.tsx`, `CertificateReader.tsx`): My family shows the desk while nobody is recorded, and a person told "Start with yourself on My family" lands there with a read not added. Pressed twice, it let that read go. The button now shows only while the reader holds nothing unsaved, and the reader starts the sample only then, checked again once it has loaded (contract issue 11).
2. **A read rose again when the reader came back into view** (`CertificateReader.tsx`, `FieldCard.tsx`): a hidden view restarts its CSS animations, so the boxes and the cause's modern words were hidden again for up to two seconds. A read that has risen is settled and drops the rise's classes; the notes keep the same wrapper, so they do not open again (contract issue 12).
3. An input someone clicks into while its word is still flying shows its text at once.
4. **Scrolling to the certificate raced the progress panel closing** (`CertificateReader.tsx`, found by measuring again after the review fixes): the panel above the certificate (382 px) closed while the page scrolled to it, and in 3 of 4 runs the layout shifted by about 0.12 mid-scroll (the first measurement, 0.011, had missed it). The scroll now waits for the panel to close (`--motion-exit`), and the scan starts that much later.

## GPT review (round 1, 2026-12-01, read-only, the whole uncommitted change)
One finding marked blocking, checked by me against the code and real:
1. **A thread could contradict the reassurance** (`FamilyTreeView.tsx`): a relative whose only cancer is marked "not a family risk" (possible through an imported file) got a thread to me under Cancer, while the questions say only R0, "not usually passed down". Threads now come only from an illness in the chosen group that is not marked "not a family risk" (`sendsThread`).

Of the eleven suggestions ten are adopted, each checked against the code first:
- the sample's load failing after a newer read started no longer overwrites that read's status, and Try again loads the sample again;
- daylight, then candlelight, lit nothing for the rest of the visit (the desk was built before its canvas was mounted): the canvas is now state and the desk is built once it is mounted;
- a lost WebGL context falls back to the picture at once (with reduced motion there may be no next draw);
- leaving the reader, or turning reduced motion on, while words fly stops them, shows every value and settles the read;
- a detail whose word cannot be followed shows its text once the certificate is in view (at 375 px, all of them), not when the scan reaches it; the details in view still wait for their words, so a text never shows, vanishes and flies in;
- print shows every value and never a word in flight;
- a desk build that stops halfway deletes what it made and lets the decoded picture go (not by losing the context: React's development double effect builds twice on the same canvas);
- a resize draws only in view; with reduced motion the still frame is drawn again when the desk comes back into view;
- my ring is lit only when a thread reaches me (me alone, or a relative with no line to me, lights nothing);
- the threads stay mounted while the cards are measured again, so editing the family does not replay them (T2).

Not adopted: **more contrast keeps the desk plain.** Step 11 L: the system's wish for more contrast chooses daylight only until the person chooses a lamp; a saved Night wins, and the desk follows the lamp like the rest of the house.

Tests: `src/ui/reading-room/review13.test.ts` and `sendsThread`, `threadRoutes` in `reading-room.test.ts`.

## Second round (2026-12-01, by Claude at the user's request, instead of a second GPT round)
Read the changes since round 1 for the questions of round 1 and for new problems: no effect that loops (the reader's `onUnsaved` goes into App state once per change; the desk's canvas as state re-runs the build only when the canvas changes, and a fall back unmounts it and stops there); every timer, listener and flight is let go by the rise's `halt` or the desk's cleanup; a read that finished while the reader was hidden rises when it is shown, once. One more found and fixed: without WebGL 2 the decoded picture was not let go at once (`desk.ts`). Every check above was run again on the final build.

## Live check, and a fix it led to (2026-12-02)
On the live site (commit `3e19b5c`): the Step 12 hand path 30 of 32 (the two checks made 1.8 s after pressing the sample miss on this slow connection, as on 2026-11-30: each file takes about 3 s to arrive here, a first visit 6–9 s); the desk's button hidden over a corrected read not added, the read kept; the four fallbacks; the candle p95 16.7 ms and no draws out of view; 6 threads, longest frame 50 ms.

One check found no word in flight on the live site. Measured locally to the millisecond, the reason was two of the review fixes together: the scroll to the certificate now waits for the progress panel to close, and a busy page (the read's details are first drawn in a frame of 150–230 ms) delayed it to about 0.8 s; but the check of which details can be followed ran at a fixed 0.6 s, before the scroll, so it found none in view and showed all of them, and the words then flew into text already shown. Now everything of the rise is timed from the certificate's arrival (the scroll's end; at once when there is nothing to scroll), and its CSS is paused until then (contract issue 5). A first version decided "nothing to scroll" by watching the scroll two frames later; a smooth scroll on this machine starts later than that, so it is decided before scrolling. Measured twice since: the scroll ends at 0.87–0.94 s, the nine details out of view show at once, the two in view (full name, sex) wait for their words, which land at 2.1 and 2.3 s.

## Found while recording the demo (2026-12-02)
A parent written on the certificate as "Not Known" (Kane 1912's mother) became a great-grandmother called "Not Known" in the tree. 4 of the 40 parents on the 20 test certificates say "Unknown" or "Not Known". `certificatePeople` now proposes no parent for a name that, letters only, is `unknown`, `notknown`, `dontknow`, `donotknow`, `notstated`, `nk` or `unk` (`PARENT_NOT_KNOWN`; family-record requirements R9.5–6; the Step 06 reference `ref06` changed the same way); a name that only contains such a word ("Unknown father") is still a name. Test: `certificate-people.test.ts`.
