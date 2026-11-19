# Step 03 — risk-rules: acceptance result

- Built by: Kiro (spec workflow), finished 2026-11-19 14:49 (Beijing time)
- Verified by: Claude — read the diff, spec files and all user-facing wording; ran Kiro's tests; ran an independent hidden acceptance suite Kiro never saw
- **Result: ACCEPTED** (one wording follow-up below)

| Check | Result |
|---|---|
| K1 spec files | PASS — `.kiro/specs/risk-rules/`: requirements.md (64 EARS SHALL criteria), design.md (Correctness Properties, 7 properties), tasks.md (37/37 checked) |
| K2 one file per rule | PASS — `r0-reassurance.ts` … `r6-diabetes.ts`, each exporting its citation |
| K3 property tests | PASS — `rules.property.test.ts` (monotonicity, citations, banned phrases, unrelated never trigger, determinism/no mutation) |
| K4 unit tests | PASS — every rule incl. boundaries 49/50, 54/55, 59/60, 64/65 |
| K5 scope | PASS — only `.kiro/specs/risk-rules/` and `src/core/rules/` changed; graph, steering, kickoff, package files untouched; no React/DOM/network/random APIs |
| K6 commands | PASS — typecheck, `npm test -- --run` (18 files, 260 tests), build |
| Hidden suite | PASS — 43 tests incl. ~600 random-family property runs: constants, citation urls/years, effective-age rule, R1 variants (a)/(b) and all boundaries, R2 positive/negative patterns incl. "me", R3 per-side scoring (no cross-side sums, male breast = 8, per-condition points, 3rd-degree relatives, own cancer excluded, sibling on both sides), R4/R5/R6 thresholds and degrees, R0 blood-relatives only, certainty levels + 1950 rule, ordering, banned phrases, monotonicity, unrelated never trigger |
| Wording review | PASS with note — plain words, every medical term explained in brackets, every ask-doctor question starts "Ask your doctor", no names/record text inserted into sentences, limitations of the Pedigree Assessment Tool stated honestly |

Follow-up (wording, not a defect in Kiro's work):
- The reassurance line "Most people with a family history of a disease never get it" came from our own `medical-safety.md` steering. It is too strong for high-penetrance syndromes such as Lynch. Change to: "Many people with a family history of a disease never get it, and screening helps find problems early." — fix the steering and `src/core/rules/copy.ts` in the next step.
