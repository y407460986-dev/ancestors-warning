# Step 06 — family-record: acceptance result

> 中文说明：第 6 步"家族记录"**验收通过**（2026-11-23 Beijing）。
> - 从证书到家族、再到"给医生的问题"，整条路在真实浏览器里走通了。
> - 正式测试 749 个全过；我的隐藏测试 170 个全过：Step 06 有 47 个，另外 123 个是 Step 05/05b 的回归测试。
> - 在随机家族、随机添加亲人和随机证书上，Kiro 的代码和我的参考实现结果完全一致。

**Verdict: ACCEPTED.** Kiro finished at 10:52 Beijing; verified against baseline `d2387a3`.

## K — how it was built
| ID | Result | Evidence |
|---|---|---|
| K1 | PASS | `.kiro/specs/family-record/`: `requirements.md` (EARS, 118 WHEN/SHALL/IF/WHILE lines), `design.md` (Correctness Properties P1–P6, "Contract issues found" C1–C20, Decisions D1–D5, Verification), `tasks.md` (42 checked, 0 open). |
| K2 | PASS | `src/core/record/` imports only graph, glossary, certificate (no React, DOM, `window`, `indexedDB`, `crypto` or Dexie). Storage in `src/storage/record-store.ts`; screens in `src/ui/`; copy in `src/content/family-record.ts`. |
| K3 | PASS | `record.property.test.ts`: P1–P5 as specified, plus P6 (only exact drafts carry glossary data). Generators reach every error path, including placeholder replacement and `__proto__` ids. |
| K4 | PASS | One `describe` per rule R1–R11; full `kinshipLabel` table; banned-phrases test over `familyRecordCopy`; `MODULE_NAME = 'core/record'` kept. |
| K5 | PASS | `package.json` and `package-lock.json` unchanged; storage uses the existing `dexie`. |
| K6 | PASS | Changed: `src/App.tsx`, `src/index.css`, `src/ui/CertificateReader.tsx` (only adds an optional `renderActions` prop; the reader is otherwise byte-for-byte as before). New files only under `.kiro/specs/family-record/`, `src/core/record/`, `src/storage/`, `src/ui/`, `src/content/family-record.ts`. Nothing in graph, rules, glossary, certificate, ocr, data, `public/`, `scripts/`, `eval/`, `kickoff/`, package files, `vite.config.ts` or `vercel.json`. No files under `.claude/` changed after the contract was written. No commit. |
| K7 | PASS | `npm run typecheck` ✓; `npx vitest --run` 45 files, **749 tests** ✓ (642 before); `npm run build` ✓; `npm run validate:glossary` 135 entries ✓. `STEP06_DONE` created last. |

## Hidden suites (copied in only while verifying, then removed)
| Suite | Tests | Result |
|---|---|---|
| `acc06.record.acceptance.test.ts`: exact R1–R11, `kinshipLabel` table, copy | 39 | PASS |
| `acc06.diff.test.ts`: differential against my reference `__ref06.ts` | 8 | PASS |
| `acc05b.certificate` / `acc05b.real` / `acc05b.ocr` (regression) | 84 / 22 / 14 | PASS |
| `acc05.diff.test.ts` against `__ref05.ts` (regression) | 3 | PASS |
| **Total** | **170** | **170 / 170** |

Differential runs (all identical to the reference):

| Function | Runs |
|---|---|
| `kinshipOf`, every pair, families of up to 10 people | 1500 |
| `attachParent` | 3000 |
| `addRelative` | 3000 |
| `certificatePeople` and `proposeFromCertificate` | 1500 |
| `applyCertificate`, plus an export/import round trip | 3000 |
| `draftConditions` | 3000 |
| `parseSex` | 3000 |
| `importRecord` on damaged files | 500 |

## Browser check (Claude, `npm run preview`, built-in browser)
1. **Start, then add relatives.**
   - Opened on "My family" (`aria-current="page"`) with an empty database.
   - Started as "Sam Fictional"; the living reminder was shown.
   - Added a mother (living), a father (died 2015), a maternal grandmother, a brother, and the grandmother's sister.
   - The grandmother's sister created "Unknown father" and "Unknown mother" as shared placeholder parents.
   - Labels: "mother", "father", "brother", "grandmother (mother's side)", "great-aunt (mother's side)", "great-grandfather (mother's side)".
   - List order: down − up, then name. All matched the contract.
2. **Conditions.**
   - "Carcinoma of colon" was an exact match: category "Bowel cancer" pre-selected, with meaning, heritability and source shown. Default certainty was "Family memory"; the picker has 18 categories plus "Not sure".
   - "apoplexi" showed "Did you mean ‘apoplexy’? Please check." with the category left at "Not sure" until "Yes, use this" was clicked, which then gave "Stroke".
   - "carcinoma of corpus uteri" was exact: "Cancer of the womb lining".
   - "bowel trouble" showed "Unknown term — please check".
3. **Kane certificate.**
   - The sample read gave exactly the 05b values ("Koargane Buske", "Female", "March 15th 1832", "80 2", …).
   - Corrected the fields as on the image, then "Add to my family".
   - The review had three parts: who died, father and mother, and causes. Age at death was 80. Both causes were checked, with categories pre-selected from the glossary.
   - Saved as "parent of Edith Older" with a new father and mother. Kane **replaced "Unknown mother"** and shows as "great-grandmother (mother's side)". Her parents show as great-great-grandparents.
   - The view switched to "My family" with "Margaret W. Kane was added to your family record."
4. **Questions page.**
   - The not-advice line is first.
   - The R1 colonoscopy question is shown with "Because of: Tom Fictional (father): Carcinoma of colon (colorectal cancer…)".
   - Certainty is medium, with its reason.
   - The citation shows title, organization, year and section, with a link opening with `target="_blank" rel="noopener noreferrer"`.
   - The reassurance line is shown.
5. **Reload.**
   - All 10 people and their conditions came back.
   - IndexedDB `ancestors-warning` / `records` holds one row with keys `{id: 'family', json}`.
   - It has one source: kind `certificate`, 12 fields, no image. The condition carries a `sourceId`.
6. **Export, delete, import.**
   - Export produced `family-record-2026-11-23.json`, equal to the stored JSON. The blob was captured in the page; no file was saved to disk.
   - "Delete everything" opened a `<dialog>` with the exact delete sentence, and focus was on "Cancel". Confirming removed the database and returned to the start form.
   - An invalid file gave "This file is not a family record that this page can read. Nothing was changed."
   - The exported file asked "Replace … with 10 people", and afterwards the stored JSON equalled the file.
7. **Network and console.**
   - Every request went to `localhost:4173`: app files, `samples.json`, the Kane image, the OCR worker and engine, the two model `.tar` files, and `blob:`.
   - The console showed only the existing ONNX Runtime "Removing initializer" warnings, and no exceptions.
8. **375 px.**
   - Checked "My family" (with the add-relative and condition forms open), "Questions" and the reader.
   - No horizontal scroll, no touch target under 44 px (other than radio buttons and checkboxes), and no unlabeled input.

## Notes (not failures)
- **Apostrophes.** The certainty label is "On a record (certificate or doctor’s letter)" and the review offers "Don’t add". Both use a typographic apostrophe, while the contract text has an ASCII one. Only `kinshipLabel` requires ASCII, and the exact-sentence list in U11 does not include these, so this is accepted.
- **Sample file name.** For a sample, the stored `fileName` is its title ("Margaret W. Kane, 1912"), because the Step 05 reader names samples that way (Kiro's C17). For a user's own image it is the real file name. Accepted.
- **Bundle size.** The main bundle is now 506 kB (147 kB gzipped), just over Vite's 500 kB warning. The build still passes. Step 07 could load the reader or the dialogs on demand.
- **No R2 finding in the demo.** Endometrial cancer in a great-aunt did not trigger R2, as the Step 03 rules intend for a third-degree relative. The Step 07 demo family should put the R2 trigger on a first- or second-degree relative.
- **Contract issues.** Kiro's C1–C20 are all literal readings of the rules; none changes behaviour on the declared types. C5 is worth keeping: `applyCertificate` returns `invalid-schema` instead of building a record that `importRecord` would later reject.
