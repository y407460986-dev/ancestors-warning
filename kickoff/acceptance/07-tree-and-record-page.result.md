# Step 07 — tree-and-record-page: acceptance result

> 中文说明：第 7 步"家族树 + 可打印的家族记录页 + 虚构示例家庭"**验收通过**（2026-11-23 Beijing）。
> - 正式测试 804 个全过。我的隐藏测试 197 个全过：Step 07 新增 27 个，另外 170 个是 Step 05b/06 的回归测试。
> - 在随机家族和很深的家族上，Kiro 的排版结果和我的参考实现完全一致。
> - 打包后主程序 487 kB，不再有 500 kB 警告。
> - 浏览器里完整走了一遍演示流程：示例家庭 → 家族树 → 在树上标出某个问题涉及的亲人 → 家族记录页（含打印样式）→ 刷新 → 清除示例 → 建自己的家族。证书读取器还能正常读 Kane 样本，切换页面后结果也还在。

**Verdict: ACCEPTED.** Kiro finished at 12:45 Beijing; verified against baseline `b6ebcfd` plus the staged contract.

## K — how it was built
| ID | Result | Evidence |
|---|---|---|
| K1 | PASS | `.kiro/specs/tree-and-record-page/`: `requirements.md` (EARS, 79 WHEN/SHALL/IF/WHILE lines), `design.md` (Correctness Properties P1–P8, "Contract issues found" C1–C23, Decisions, Verification), `tasks.md` (35 checked, 0 open). |
| K2 | PASS | `src/core/tree/` (`compare.ts`, `layout.ts`, `register.ts`, `types.ts`, `index.ts`) imports only `../graph` types; no React or DOM. `src/demo/fictional-family.ts` is plain data. Screens in `src/ui/` (`FamilyTreeView`, `TreePersonButton`, `PersonDetails`, `FamilyRecordPage`, `FictionalBanner`, `ReaderView`, pure `tree-geometry.ts`). Copy in the new `src/content/family-tree.ts`; the nav label is `familyTreeCopy.nav`, so `family-record.ts` is unchanged. |
| K3 | PASS | `tree.property.test.ts`: P1–P6 as specified, plus P7 (`comparePeople` is a total order) and P8 (equal to a literal recursive reading of T1–T5), on random and deep families. |
| K4 | PASS | One `describe` per T0–T6 in `tree.test.ts`; `fictional-family.test.ts` (data, rules, labels, rows); `family-tree-copy.test.ts` (required strings, `generationHeading` table, banned phrases); `MODULE_NAME = 'core/tree'`. |
| K5 | PASS | No new dependencies: `package.json` and `package-lock.json` unchanged. `tech.md` tree line and the `structure.md` tree updated (`core/tree/`, `demo/`). |
| K6 | PASS | Changed: `.kiro/steering/tech.md`, `.kiro/steering/structure.md`, `src/App.tsx`, `src/index.css`, `src/ui/FamilyPage.tsx`, `src/ui/QuestionsPage.tsx`, `src/ui/StartForm.tsx`. New files only under the allowed paths. Nothing in graph, rules, record, certificate, glossary, ocr, storage, data, `public/`, `scripts/`, `eval/`, `index.html`, `vite.config.ts` or `vercel.json`. No file under `.claude/` changed after the contract was written. No commit. |
| K7 | PASS | `npm run typecheck` ✓; `npm test -- --run` 50 files, **804 tests** ✓ (749 before); `npm run build` ✓ with **no 500 kB warning**; `npm run validate:glossary` 135 entries ✓. `STEP07_DONE` created last. |

Build chunks:

| Chunk | Size | Loaded |
|---|---|---|
| `index` (main) | 487.47 kB (was 506 kB) | at start |
| `ReaderView` | 29.97 kB | on the first visit to "Read a certificate" |
| `FamilyTreeView` | 8.38 kB | on demand |
| `FamilyRecordPage` | 5.30 kB | on demand |
| `tree` (shared layout core) | 2.89 kB | with the tree view or the record page |

## Hidden suites (copied in only while verifying, then removed)
| Suite | Tests | Result |
|---|---|---|
| `acc07.tree.acceptance.test.ts`: API, T0–T6 exact layouts, properties | 14 | PASS |
| `acc07.diff.test.ts`: differential against my reference `__ref07.ts` | 3 | PASS |
| `acc07.demo.acceptance.test.ts`: the Ashdown family, rules, labels, rows, copy | 10 | PASS |
| `acc06.record` / `acc06.diff` (regression) | 39 / 8 | PASS |
| `acc05b.certificate` / `acc05b.real` / `acc05b.ocr` (regression) | 84 / 22 / 14 | PASS |
| `acc05.diff.test.ts` against `__ref05.ts` (regression) | 3 | PASS |
| **Total** | **197** | **197 / 197** |

Differential runs (all identical to the reference): `layoutTree` + `registerGenerations` on random families, 3000; `comparePeople` sign, 500; deep chains, 800. The Step 07 suites also type-check against Kiro's types.

## U — screens
| ID | Result | Evidence |
|---|---|---|
| U1 | PASS | Nav "My family", "Family tree", "Read a certificate", "Questions for your doctor"; `aria-current="page"` on the current one; opens on "My family". |
| U2 | PASS | Tree in four rows (Josiah, Hannah / Ruth, Walter, Edna / Margaret, Arthur, Thomas / Alex, Lily). Buttons in DOM order row by row. Each shows name, kinship label, years and the original text of conditions. Alex has the bold border; the dead have the ghost accent. 15 connector lines in an `aria-hidden` SVG. Region `role="region"`, "Family tree drawing", `tabindex="0"`. Clicking Edna opens details (great-aunt, 1924–1971, birthplace "not recorded", condition, modern term, age at death 47, certainty) and moves focus to the details heading. |
| U3 | PASS | 4 "Show these relatives in the tree" buttons (R1, R2, R5, R6). On R2: Walter, Edna and Arthur get a warning outline **and** the text "Behind this question". The banner names the question, with the not-advice and reassurance lines and "Stop highlighting". Picking a nav view clears the highlight. |
| U4 | PASS | "Open the Family Record Page" on the tree and questions views. Title "Family Record", "Alex Ashdown" under it, FICTIONAL EXAMPLE mark and banner sentence. Four sections: Great-grandparents', Grandparents', Parents', Your generation, with entries on ruled lines. Footer "Questions for our doctor": 4 questions with relatives, certainty, citation and full URLs as text; reassurance; R0 under "Not a family risk"; not-advice sentence last. Print rules emulated: header, nav, buttons and the banner hidden; white page, dark ink, CSS double border with corner diamonds; `break-inside: avoid` on entries and questions. "Print this page" calls `window.print()` (not clicked, so no print dialog opened). |
| U5 | PASS | The offer appears only on an empty record and disappears once used. The banner shows on every view. "Clear the example" opens the Step 06 "Delete everything?" dialog with the same sentence, then returns to the start form with "Your family record was deleted from this browser." The example is never loaded unless asked. |
| U6 | PASS | Required strings word for word; `generationHeading` table exact (hidden test). |
| U7 | PASS | Reader loaded with `React.lazy` ("Opening the certificate reader…"); no 500 kB warning; `vite.config.ts` unchanged. Kane read gave exactly the 05b values ("Koargane Buske", "Female", "March 15th 1832", "80 2", …). It was kept after switching to the tree and questions views and back. |
| U8 | PASS | All requests to `localhost:4173` (app chunks, samples, the Kane image, worker, engine, the two model `.tar` files, `blob:`). At 375 px: no page overflow (tree region 341 px wide scrolls a 648 px tree inside it), record page has no overflow, no button under 44 px. Storage and schema unchanged. Console: only the known ONNX "Removing initializer" warnings. |

## Browser path (`npm run preview`)
1. **Example family.** Started from an empty record; "Show a fictional example family" stored 10 people, with the banner.
2. **Tree.** Four rows with connectors; Edna's details as above.
3. **Questions.** R1, R2, R5, R6, with R0 under "Not a family risk". R2 → Walter, Edna and Arthur marked "Behind this question".
4. **Record page.** Four generation headings and the questions footer with full URLs. With print rules emulated, only the page shows, in its border.
5. **Reload.** All 10 people and the banner are still there.
6. **Own record.** "Clear the example" → confirmation → start form. Started "Test Person" (1985), added a mother → the tree shows two rows joined by a line.
7. **Reader.** Kane read as in 05b, kept across a view switch.
8. **Network and 375 px.** As in U8.

The test data was deleted afterwards, so the preview browser is back to an empty record.

## Notes
- **Contract issues C1–C23 are literal readings** and match the reference. Two of them matter in practice:
  - C19: "Clear the example" deletes everything, including anything the user added to the example.
  - C23: the tree view and the record page are lazy too. Lazy-loading only the reader still left the main bundle at 503 kB.
- **Card height.** Tree cards have a fixed height (196 px) so the connectors meet them exactly. Cards with one condition have empty space at the bottom. This is cosmetic.
- **"born 1955 · died".** A relative added without "Still living" and without a death year shows "died" with no year. This is the Step 06 `yearsText`, unchanged here. It could be polished later (for example "died, year not recorded").
- **Print preview.** Print media was emulated by switching the page's `@media print` rules on in the browser. A real print preview should be checked once before the video.
