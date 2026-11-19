# Step 03 — risk-rules: interface & acceptance criteria

> 中文说明：第 3 步"风险规则"。6 条"去问医生"规则 + 1 条"排雷"规则。每条的门槛和出处已由 Claude 对照指南核对过（见下方表格），Kiro 必须原样使用。做完由 Claude 跑 Kiro 的测试 + 一套 Kiro 看不到的验收测试，并逐个检查出处链接。

Pure TypeScript in `src/core/rules/` (no React/DOM, no new runtime dependencies). Uses the Step 02 graph API from `src/core/graph`. Must follow `.kiro/steering/medical-safety.md`.

## K — How Kiro must do it
| ID | Requirement |
|---|---|
| K1 | Kiro **spec workflow** → `.kiro/specs/risk-rules/` with `requirements.md` (EARS), `design.md` (with a **Correctness Properties** section), `tasks.md` (all checked). |
| K2 | Each rule in its own file (`src/core/rules/r1-colorectal.ts`, …) exporting its `citation`. |
| K3 | fast-check property tests (`*.property.test.ts`) for at least: P1 monotonicity — adding one more affected blood relative never removes an existing finding; P2 every finding has ≥ 1 triggering relative and a complete citation; P3 no banned phrase in any generated text for random families; P4 spouses/in-laws (degree `'unrelated'`) never trigger anything; P5 `evaluateRules` is deterministic and does not mutate its input. |
| K4 | Unit tests for every rule (trigger, non-trigger, and each age boundary: 49/50, 54/55, 59/60, 64/65). |
| K5 | Only touch `.kiro/specs/risk-rules/` and `src/core/rules/`. Do not modify `.kiro/steering`, `kickoff/`, or `src/core/graph`. Do not commit. |
| K6 | `npm run typecheck`, `npm test -- --run`, `npm run build` pass. Last action: create empty `STEP03_DONE` in the repo root. |

## Exact public API — export from `src/core/rules/index.ts`
```ts
import type { Condition, Degree, Family, PersonId } from '../graph';

export type ConditionCategory =
  | 'colorectal-cancer' | 'advanced-adenoma' | 'endometrial-cancer' | 'small-bowel-cancer'
  | 'ureter-cancer' | 'renal-pelvis-cancer' | 'breast-cancer' | 'ovarian-cancer' | 'other-cancer'
  | 'coronary-heart-disease' | 'sudden-cardiac-death' | 'heart-failure' | 'stroke'
  | 'diabetes' | 'kidney-disease' | 'infection' | 'injury' | 'other';
export const CONDITION_CATEGORIES: readonly ConditionCategory[];   // all 18, in this order

export type RuleId = 'R0' | 'R1' | 'R2' | 'R3' | 'R4' | 'R5' | 'R6';
export type FindingKind = 'ask-doctor' | 'reassurance';
export type FindingCertainty = 'high' | 'medium' | 'low';
export interface Citation { title: string; organization: string; year: number; url: string; section: string }
export interface TriggeringRelative { personId: PersonId; degree: Degree; conditionId: string }
export interface Finding {
  ruleId: RuleId;
  kind: FindingKind;            // 'reassurance' only for R0
  question: string;             // ask-doctor findings start with "Ask your doctor"
  explanation: string;
  relatives: TriggeringRelative[];
  certainty: FindingCertainty;
  certaintyReason: string;
  citation: Citation;
}
export const BANNED_PHRASES: readonly string[];  // exactly the list below
export const CITATIONS: Readonly<Record<RuleId, Citation>>;
export function effectiveAgeBelow(condition: Condition, limit: number): boolean;  // see "Age"
export function evaluateRules(family: Family): Finding[];
```
(`Condition` is the Step 02 type; a condition's `category` field holds a `ConditionCategory` string.)

## Shared definitions
- **Me.** If `family.meId` is `null`, `evaluateRules` returns `[]`.
- **Blood relative.** A person whose `relationshipDegree(family, meId, id)` is `1`, `2`, `3` or `'distant'`. `'self'` counts only where a rule says so. `'unrelated'` never counts.
- **First-degree relative (FDR).** Degree `1`.
- **Age.** `effectiveAgeBelow(c, limit)` is `true` iff `c.ageAtDiagnosis < limit`, or — when `ageAtDiagnosis` is missing — `c.ageAtDeath < limit` (a disease is diagnosed no later than death). Missing both → `false`.
- **Certainty of a finding** (from its triggering conditions): any condition `'possible'` → `low`; else any `'probable'` → `medium`; else `high`. Then, if any triggering person has `deathYear < 1950`, lower one level (`high→medium`, `medium→low`). `certaintyReason` explains every lowering in plain words, and must contain the text `1950` when the old-record rule was applied.
- **Output.** At most one finding per rule. Findings sorted by `ruleId` (`R0` … `R6`). `relatives` sorted by `personId`, then `conditionId`, no duplicates.
- **Banned phrases** (case-insensitive substring check on `question`, `explanation`, `certaintyReason`):
  `'you have'`, `'you will get'`, `'you are at high risk'`, `'diagnosis'`, `'% chance'`, `'guaranteed'`, `'safe'`.
  (Use "diagnosed", never "diagnosis".)

## Rules (thresholds verified 2026-11-19 — use exactly)

| Rule | Triggers when | Kind | Question must ask about |
|---|---|---|---|
| **R1** colorectal | Affected = FDRs with `colorectal-cancer` or `advanced-adenoma`. (a) ≥ 2 affected FDRs, or any affected FDR with `effectiveAgeBelow(c, 60)` → ask about colonoscopy every 5 years starting at 40 or 10 years before the youngest diagnosed relative, whichever is earlier (include that youngest age when known; the question text must contain `5 years` and `40`). (b) Otherwise exactly 1 affected FDR → ask about starting screening at 40 (text must contain `40` and must **not** contain `5 years`). | ask-doctor | colonoscopy / screening age |
| **R2** Lynch pattern (Amsterdam II "3-2-1") | Let A = blood relatives **and me** with a Lynch-associated cancer (`colorectal-cancer`, `endometrial-cancer`, `small-bowel-cancer`, `ureter-cancer`, `renal-pelvis-cancer`). Trigger iff |A| ≥ 3 AND some member of A is degree 1 to at least two other members of A AND some member of A is a recorded parent of another member of A (two successive generations) AND some condition in A has `effectiveAgeBelow(c, 50)`. | ask-doctor | genetic counseling about Lynch syndrome |
| **R3** breast/ovarian (Pedigree Assessment Tool) | Relatives = blood relatives of degree 1, 2 or 3 (not me). Points per qualifying condition: `breast-cancer` in a person with `sex === 'male'` → 8; other `breast-cancer` → 4 if `effectiveAgeBelow(c, 50)`, else 3; `ovarian-cancer` → 5. Score each **side** separately: one side per recorded parent of me, containing that parent and every relative with `relationshipCoefficient(family, parentId, id) > 0`. If me has no recorded parent, use one side with all relatives. Trigger iff the highest side score is ≥ 8. `relatives` = the contributors to the highest-scoring side. | ask-doctor | genetic counseling about BRCA |
| **R4** early heart disease | An FDR with `coronary-heart-disease` and `effectiveAgeBelow(c, 55)` if `sex !== 'female'`, or `effectiveAgeBelow(c, 65)` if `sex === 'female'`. | ask-doctor | cholesterol check and familial hypercholesterolemia |
| **R5** young sudden death | A blood relative of degree 1 or 2 with `sudden-cardiac-death` and `ageAtDeath < 50`. | ask-doctor | checking the family for inherited heart conditions |
| **R6** diabetes | An FDR with `diabetes`. | ask-doctor | diabetes screening |
| **R0** reassurance | A blood relative with a condition whose `heritability === 'not_a_family_risk'` or `category` is `infection` or `injury`. | reassurance | (explain: infections/injuries are not usually passed down in families) |

Known limitations to document (not bugs): FAP is not excluded in R2; Ashkenazi heritage and bilateral breast cancer are not recorded, so R3 can under-score; sex `'unknown'` uses the male threshold in R4.

## Citations — use exactly (all verified to resolve on 2026-11-19)
| Rule | title | organization | year | url | section |
|---|---|---|---|---|---|
| R1 | Colorectal Cancer Screening: Recommendations for Physicians and Patients from the U.S. Multi-Society Task Force on Colorectal Cancer | U.S. Multi-Society Task Force on Colorectal Cancer (Rex et al., Gastroenterology 153:307–323) | 2017 | https://doi.org/10.1053/j.gastro.2017.05.013 | Screening recommendations for persons with a family history of CRC or advanced adenoma |
| R2 | New clinical criteria for hereditary nonpolyposis colorectal cancer (HNPCC, Lynch syndrome) proposed by the International Collaborative Group on HNPCC | International Collaborative Group on HNPCC (Vasen et al., Gastroenterology 116:1453–1456) | 1999 | https://doi.org/10.1016/S0016-5085(99)70510-X | Amsterdam criteria II |
| R3 | BRCA-Related Cancer: Risk Assessment, Genetic Counseling, and Genetic Testing — Recommendation Statement (familial risk assessment with the Pedigree Assessment Tool, Hoskins et al., Cancer 2006, https://doi.org/10.1002/cncr.22202) | U.S. Preventive Services Task Force | 2019 | https://www.uspreventiveservicestaskforce.org/uspstf/recommendation/brca-related-cancer-risk-assessment-genetic-counseling-and-genetic-testing | Familial risk assessment tools |
| R4 | 2018 AHA/ACC/AACVPR/AAPA/ABC/ACPM/ADA/AGS/APhA/ASPC/NLA/PCNA Guideline on the Management of Blood Cholesterol | American Heart Association / American College of Cardiology | 2018 | https://doi.org/10.1161/CIR.0000000000000625 | Risk-enhancing factors: family history of premature ASCVD (males < 55, females < 65) |
| R5 | 2022 ESC Guidelines for the management of patients with ventricular arrhythmias and the prevention of sudden cardiac death | European Society of Cardiology | 2022 | https://doi.org/10.1093/eurheartj/ehac262 | Evaluation of relatives of sudden unexplained death victims (autopsy recommended in all sudden deaths under 50) |
| R6 | 2. Diagnosis and Classification of Diabetes: Standards of Care in Diabetes—2026 | American Diabetes Association | 2026 | https://doi.org/10.2337/dc26-S002 | Screening for prediabetes and type 2 diabetes: risk factors (Table 2.5) |
| R0 | Tuberculosis — Fact sheet | World Health Organization | 2026 | https://www.who.int/news-room/fact-sheets/detail/tuberculosis | Overview: TB is caused by bacteria and spreads through the air |

## Acceptance (Claude runs)
1. Spec files present and shaped as in K1.
2. `npm run typecheck`, `npm test -- --run`, `npm run build` pass.
3. Claude's hidden suite passes (rule triggers/non-triggers, all boundaries, sides in R3, certainty, ordering, banned phrases, citations exactly as above).
4. Diff only in `.kiro/specs/risk-rules/` and `src/core/rules/` (+ done marker).
