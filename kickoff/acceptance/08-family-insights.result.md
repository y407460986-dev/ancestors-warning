# Step 08 — family-insights: acceptance result

> 中文说明：第 8 步"死因还能告诉我们什么"**验收通过**（2026-11-23 Beijing）。
> - 正式测试 862 个全过。我的隐藏测试 224 个全过：Step 08 新增 27 个，另外 197 个是 Step 05b/06/07 的回归测试。
> - 在随机家族上，Kiro 的四个功能和我的参考实现结果完全一致。
> - 打包后主程序 370 kB，没有 500 kB 警告。
> - 浏览器里四个功能都走通了：
>   - 问长辈：三个问题，附词典说明，能打印成带答题横线的问题单。
>   - 什么时候问：肠镜那条是 39 岁（2029 年）开始，之后每 5 年一次。
>   - 给亲戚的信：写给 Arthur 和 Lily，称呼从收信人的角度来写，可以复制、单独打印或全部打印。
>   - 家族树：按病类上色，可以只看某一类。
> - 读证书功能仍然正常。

**Verdict: ACCEPTED.** Kiro finished at 15:06 Beijing; verified against baseline `1251c19` plus the staged contract and `.gitignore`.

## K — how it was built
| ID | Result | Evidence |
|---|---|---|
| K1 | PASS | `.kiro/specs/family-insights/`: `requirements.md` (EARS, 91 WHEN/SHALL/IF/WHILE lines), `design.md` (Correctness Properties Q1–Q6, "Contract issues found" C1–C34, Decisions, Verification), `tasks.md` (30 checked, 0 open). |
| K2 | PASS | `src/core/insights/` (`elder-questions.ts`, `letters.ts`, `timeline.ts`, `groups.ts`, `shared.ts`, `types.ts`, `index.ts`) imports only graph, rules, glossary and tree through their `index.ts`. No React, DOM or `Date`. Screens in `src/ui/`: `ElderQuestionsView`, `LettersView`, `GroupChip`, pure `elder-question-text.ts` and `letter-text.ts`, plus changes to the tree and questions screens. Copy in the new `src/content/family-insights.ts`. |
| K3 | PASS | `insights.property.test.ts`: Q1–Q5 as specified, plus Q6 (equal to a plain reading of I1–I4) and a generator-coverage test (every question kind, distant letters, R1 due and not due, every group). |
| K4 | PASS | `insights.test.ts`: one `describe` per I1–I4 and one for the example family's exact results. `family-insights-copy.test.ts` covers the U6 tables and banned phrases. `MODULE_NAME = 'core/insights'`. |
| K5 | PASS | No new dependencies. `structure.md` gains the `insights/` line. `tech.md`'s OCR backend line now says WASM only (since Step 05b). |
| K6 | PASS | Changed: the two steering lines, `src/App.tsx`, `src/index.css`, `src/ui/FamilyTreeView.tsx`, `QuestionsPage.tsx`, `TreePersonButton.tsx`, `tree-geometry.ts` and its test. New files only under the allowed paths. Nothing in the other cores, demo, ocr, storage, data, other content files, `public/`, `scripts/`, `eval/`, `index.html`, package files, `vite.config.ts`, `vercel.json` or `.gitignore`. No file under `.claude/` or `.vercel/` changed after the contract was written. No commit. |
| K7 | PASS | `npm run typecheck` ✓; `npm test -- --run` 55 files, **862 tests** ✓ (804 before); `npm run build` ✓ with **no 500 kB warning**; `npm run validate:glossary` 135 entries ✓. `STEP08_DONE` created last. |

Build chunks:

| Chunk | Size | Note |
|---|---|---|
| `index` (main) | 369.59 kB (was 487 kB) | |
| `record` | 131.98 kB | shared chunk Vite split out |
| `ElderQuestionsView` | 2.64 kB | on demand |
| `LettersView` | 6.63 kB | on demand |
| `FamilyTreeView` | 11.93 kB | on demand |
| `ReaderView` | 30.03 kB | on demand |

## Hidden suites (copied in only while verifying, then removed)
| Suite | Tests | Result |
|---|---|---|
| `acc08.insights.acceptance.test.ts`: API, exact I1–I4, the example family, properties | 20 | PASS |
| `acc08.diff.test.ts`: differential against my reference `__ref08.ts` | 3 | PASS |
| `acc08.copy.acceptance.test.ts`: required strings, exact question/why/title/when/label tables, banned phrases | 4 | PASS |
| `acc07.*` (regression) | 27 | PASS |
| `acc06.*` (regression) | 47 | PASS |
| `acc05b.*` / `acc05.diff` (regression) | 123 | PASS |
| **Total** | **224** | **224 / 224** |

Differential runs, all identical to the reference:

| What was compared | Runs |
|---|---|
| `elderQuestions` + `familyLetters` + `doctorTimeline` | 2000 random families |
| `doctorTimeline` | 300 families × 29 years |
| `conditionGroup` / `personGroups` | 1000 families |

The Step 08 suites type-check against Kiro's types with 0 errors. Before Kiro started, the suites passed on my reference and caught all 12 planted bugs.

## U — screens
| ID | Result | Evidence |
|---|---|---|
| U1 | PASS | Five nav buttons in the contract's order; "Ask your elders" is last. Picking a nav view clears the tree group filter. |
| U2 | PASS | **Example family:** exactly three cards. (1) Margaret · mother: "Who were the parents of Margaret Ashdown? …". (2) Ruth · grandmother (father's side): "What was behind Ruth Ashdown’s “Apoplexy”, …" with "Note from our glossary: Old records also used apoplexy …". (3) Josiah · great-grandfather (father's side): dropsy question with its note. Each card has its why line.<br>**Own record:** "Who were your parents?" for a lone me. After adding a mother with no cause of death, cards appear in this order: me's parents → "What did Test Mother die of, and how old were they?" → her parents.<br>**Print (rules emulated):** only the heading, intro and questions; three ruled answer lines under each question; white page. |
| U3 | PASS | "Write to your relatives" opens two letters, Arthur then Lily. Each has the FICTIONAL EXAMPLE mark, "Dear Arthur," and the opening sentence.<br>**Questions** come from the recipient's own place, with labels from Arthur: "Walter Ashdown, father", "Edna Ashdown, aunt (father's side)", "Thomas Ashdown, brother". Each has its citation with the full URL. After the questions: the reassurance line, Hannah (his grandmother) under "Not a family risk", the not-advice line, and "With love, Alex Ashdown".<br>**Copy:** puts a 37-line plain-text letter on the clipboard and says it was copied. Captured in the page, the real clipboard was not touched. A failing clipboard shows the "select and copy by hand" alert.<br>**Print:** "Print this letter" hides every other letter in print; "Print all letters" puts a page break before each later letter. `window.print` was captured, so no dialog opened.<br>**Empty state:** works for a family with no letters. |
| U4 | PASS | "When to ask" sits above the questions: "At your next check-up" lists Lynch, heart and diabetes; then "From age 39 (2029), then every 5 years" for the colonoscopy. Each title links to its card and focuses it. The section is hidden when there are no ask-doctor findings. |
| U5 | PASS | Every card shows chips with a colour mark and the label (Walter, Edna, Arthur "Cancer and growths"; Ruth and Thomas "Heart and blood vessels"; and so on). The "Colour by illness" legend has five toggles (`aria-pressed`) and "Show everyone". "Cancer and growths" highlights Walter, Edna and Arthur, fades the rest (still readable), and the status says "Cancer and growths: 3 people in the tree". |
| U6 | PASS | Exact strings (hidden copy suite). |
| U7 | PASS | Both new views are lazy, and no 500 kB warning. The Kane sample still reads "Koargane Buske", "Female", "March 15th 1832", "80 2" (the 05b values). |
| U8 | PASS | **Requests:** all go to `localhost:4173`. The new chunks load only when their view opens.<br>**375 px:** no page overflow and no touch target under 44 px on "Ask your elders", the tree, the questions page or the letters.<br>**Storage:** a reload keeps the record.<br>**Console:** no errors. |

The test data was deleted afterwards. The preview browser is back to an empty record.

## Notes
- **Literal readings.** Contract issues C1–C34 are literal readings and match the reference. Three are worth knowing:
  - C28: Kiro chose the letter closing "With love,".
  - C29: "At your next check-up" is left out when nothing is due.
  - C34: `src/core/insights` sits in the main chunk, because the questions page needs the timeline.
- **"Arthur Ashdown, you".** In a letter to Arthur, the Lynch question lists him as "Arthur Ashdown, you: Cancer of colon". This is correct, because his own cancer counts, but it reads a little oddly in a letter. Possible polish: "you (Arthur Ashdown)".
- **Dark mode.** The preview pane showed the app in its dark ("candle-light") theme this time. Chips and legend colours have dark-theme versions.
- **Print preview.** As before, print was checked by switching the `@media print` rules on in the page. A real print preview is still worth one look before the video.
