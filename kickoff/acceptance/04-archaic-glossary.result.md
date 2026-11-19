# Step 04 — archaic-glossary: acceptance result

- Built by: Kiro (spec workflow), finished 2026-11-19 15:58 (Beijing time)
- Verified by: Claude — read the diff and spec files, reviewed all 135 entries, ran Kiro's tests, ran an independent hidden acceptance suite, broke the data on purpose to test the validator, and checked every dictionary-cited term against the 1903 dictionary's full text
- **Result: ACCEPTED**

| Check | Result |
|---|---|
| K1 spec files | PASS — `.kiro/specs/archaic-glossary/`: requirements.md (50 EARS SHALL criteria), design.md (Correctness Properties, 7 properties), tasks.md (29/29 checked) |
| K2 data | PASS — `src/data/archaic-terms.json`: 135 entries (≥ 80), all 31 must-have rows with their variants, categories and heritability |
| K3 validator | PASS — `npm run validate:glossary` reports "135 entries, no problems"; on a deliberately broken copy (disallowed url + infection marked `unclear`) it printed both problems in plain words and exited 1. It reuses the app's own `validateGlossary` via a Node resolve hook — no new dependencies |
| K4 property tests | PASS — `glossary.property.test.ts` (P1–P5) |
| K5 wording fix | PASS — `src/core/rules/copy.ts` now says "Many people with a family history of a disease never get it…", test added |
| K6 scope | PASS — only the allowed paths changed; graph, steering, kickoff and lockfile untouched |
| K7 commands | PASS — typecheck, `npm test -- --run` (23 files, 401 tests), build, validate:glossary |
| Hidden suite | PASS — 64 tests: allowed-source list, ≥ 80 valid entries, every must-have term + variant, 8 normalization examples (curly apostrophes, `Ca.` → carcinoma, `T.B.` → tuberculosis, diacritics, articles), fuzzy OCR matches (`apoplexv`, `drapsy`, `consumptlon`, `carcinoma of the colan`), unknown-never-guessed, exact-only-for-real-keys property, text scanning (longest match, order, no overlap), 11 validator negative cases |
| Sources | PASS — 105 entries cite Dunglison's *Dictionary of Medical Science* (1903) and **all 105 terms were found in its full text**; 30 modern terms cite WHO ICD-10 (2019) |
| Medical review | PASS — infections (incl. TB forms, syphilis sequelae, polio, rabies, tetanus) are `not_a_family_risk`; site-specific carcinomas map to the rule categories; "cancer of uterus" stays `other-cancer` with a cervix/womb-lining note; vague terms (dropsy, softening of the brain, senility) are `unclear` |

Note on verification: while restoring the deliberately broken data file I first restored it from the git index (which still held the Step 01 `[]` placeholder); I immediately restored Kiro's original file from the backup taken just before the test and re-ran `validate:glossary` (135 entries, no problems) and the full test suite (401 passed).
