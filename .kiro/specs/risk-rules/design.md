# Design Document: risk-rules

## Overview

`src/core/rules/` evaluates a `Family` (from `src/core/graph`) against seven rules and returns `Finding[]`. Six rules (R1–R6) produce "Ask your doctor …" questions backed by a guideline; R0 produces reassurance for infections and injuries. The public API, thresholds and citations are fixed by the Step 03 contract (#[[file:kickoff/acceptance/03-risk-rules.md]]); the language rules come from #[[file:.kiro/steering/medical-safety.md]].

Design goals, in priority order:

1. **Medically safe output.** Questions only, no diagnosis, no percentages, no treatment advice. Every finding carries its citation, its triggering relatives and a certainty with a plain-words reason. Text is built only from fixed templates and numbers, never from names or record text, so no user data can introduce a banned phrase.
2. **Exactly the contract's rules.** Each rule is one small pure function in its own file, with its thresholds as named constants next to its `citation`, so a reviewer (or the planned citation-check hook) can compare code and source line by line.
3. **Deterministic and immutable.** Same family in, same findings out; the family is only read.

## Architecture

```mermaid
flowchart TD
  index[index.ts<br/>public API] --> evaluate[evaluate.ts<br/>evaluateRules, CITATIONS]
  evaluate --> context[context.ts<br/>me, degrees, blood relatives]
  evaluate --> r0[r0-reassurance.ts]
  evaluate --> r1[r1-colorectal.ts]
  evaluate --> r2[r2-lynch.ts]
  evaluate --> r3[r3-breast-ovarian.ts]
  evaluate --> r4[r4-early-heart-disease.ts]
  evaluate --> r5[r5-sudden-death.ts]
  evaluate --> r6[r6-diabetes.ts]
  r0 & r1 & r2 & r3 & r4 & r5 & r6 --> finding[finding.ts<br/>buildFinding, certainty]
  r0 & r1 & r2 & r3 & r4 & r5 & r6 --> copy[copy.ts<br/>all user-facing text]
  r1 & r2 & r3 & r4 --> age[age.ts<br/>effectiveAgeBelow]
  context --> graph[(src/core/graph<br/>relationshipDegree, relationshipCoefficient, parentsOf)]
  r2 & r3 --> graph
```

| File | Contents |
|---|---|
| `types.ts` | `ConditionCategory`, `RuleId`, `FindingKind`, `FindingCertainty`, `Citation`, `TriggeringRelative`, `Finding` (exactly as in the contract). |
| `categories.ts` | `CONDITION_CATEGORIES` (18, contract order) and `hasCategory(condition, categories)`. |
| `banned-phrases.ts` | `BANNED_PHRASES` (exact list) and `findBannedPhrases(text)` (case-insensitive). |
| `age.ts` | `effectiveAgeBelow(condition, limit)`. |
| `context.ts` | `createRuleContext(family)`: me, a degree for every person, and the blood relatives sorted by id; `null` when there is no me. |
| `finding.ts` | `buildFinding(...)`: certainty and reason, de-duplicated and sorted relatives, a copy of the citation. |
| `copy.ts` | Every user-facing sentence (questions, explanations, certainty reasons, the shared reassurance). One file so the medical-language review can read all wording at once. |
| `r0-reassurance.ts` … `r6-diabetes.ts` | One rule each: `export const citation`, threshold constants, and `evaluateR<n>(ctx): Finding \| null`. |
| `evaluate.ts` | The ordered rule list, `CITATIONS` (built from the rule files), `evaluateRules`. |
| `index.ts` | Public API re-exports (plus the scaffold's `MODULE_NAME`, used by `src/core/sanity.test.ts`). |

The steering file names the citation field `quote_or_section`; the contract (which defines the exact API) names it `section`. The contract wins.

## Components and Interfaces

Public API (exact, from the contract):

```ts
export type ConditionCategory = /* 18 values */;
export const CONDITION_CATEGORIES: readonly ConditionCategory[];
export type RuleId = 'R0' | 'R1' | 'R2' | 'R3' | 'R4' | 'R5' | 'R6';
export type FindingKind = 'ask-doctor' | 'reassurance';
export type FindingCertainty = 'high' | 'medium' | 'low';
export interface Citation { title: string; organization: string; year: number; url: string; section: string }
export interface TriggeringRelative { personId: PersonId; degree: Degree; conditionId: string }
export interface Finding { ruleId; kind; question; explanation; relatives; certainty; certaintyReason; citation }
export const BANNED_PHRASES: readonly string[];
export const CITATIONS: Readonly<Record<RuleId, Citation>>;
export function effectiveAgeBelow(condition: Condition, limit: number): boolean;
export function evaluateRules(family: Family): Finding[];
```

Internal interfaces:

```ts
interface RuleContext {
  family: Family;
  meId: PersonId;
  me: Person;
  degreeOf(id: PersonId): Degree;          // cached relationshipDegree(family, meId, id)
  bloodRelatives: readonly Person[];        // degree 1 | 2 | 3 | 'distant', excluding me, sorted by id
}
interface Trigger { person: Person; condition: Condition }
type Rule = (ctx: RuleContext) => Finding | null;
```

`CITATIONS`, `CONDITION_CATEGORIES`, `BANNED_PHRASES` and each citation object are frozen. Each finding gets its own copy of the citation, so a caller that edits a finding can never change `CITATIONS`.

## Data Models

The rules read the family-graph types unchanged: `Family`, `Person` (`sex`, `deathYear`, `conditions`), `Condition` (`id`, `category`, `heritability`, `ageAtDiagnosis`, `ageAtDeath`, `certainty`). A condition's `category` is a free string in the graph; the rules only act on the 18 `ConditionCategory` values, in this order:

`colorectal-cancer`, `advanced-adenoma`, `endometrial-cancer`, `small-bowel-cancer`, `ureter-cancer`, `renal-pelvis-cancer`, `breast-cancer`, `ovarian-cancer`, `other-cancer`, `coronary-heart-disease`, `sudden-cardiac-death`, `heart-failure`, `stroke`, `diabetes`, `kidney-disease`, `infection`, `injury`, `other`.

## Algorithms

### Context (`context.ts`)

1. If `meId` is `null` (or not a person), return `null` → `evaluateRules` returns `[]`.
2. Compute `relationshipDegree(family, meId, id)` once for every person and keep it in a `Map`.
3. Blood relatives = people other than me with degree `1`, `2`, `3` or `'distant'`, sorted by id (plain string order). Spouses and in-laws (`'unrelated'`) are never in the list, so no rule can count them.

### Age (`age.ts`)

`effectiveAgeBelow(c, limit)` = `c.ageAtDiagnosis !== undefined ? c.ageAtDiagnosis < limit : c.ageAtDeath !== undefined ? c.ageAtDeath < limit : false`. The age at death stands in only when the age at diagnosis is missing (a disease is found no later than death). An inconsistent record (diagnosed at 61, died at 58) uses 61.

### Certainty (`finding.ts`)

From the triggering conditions: any `'possible'` → `low`; else any `'probable'` → `medium`; else `high`. Then, if any triggering person has `deathYear < 1950` (`OLD_RECORD_YEAR = 1950`), lower one level (`high → medium`, `medium → low`, `low` stays `low`).

`certaintyReason` is built from fixed sentences in `copy.ts`: one for the base level, plus, for old records, either "… so certainty is lowered from X to Y" or (already low) a sentence that still names 1950. 1950 is mentioned exactly when an old record is among the triggers.

### Finding assembly (`finding.ts`)

`buildFinding(ctx, { ruleId, kind, question, explanation, citation, triggers })`:
- `relatives` = one `{ personId, degree: ctx.degreeOf(personId), conditionId }` per trigger, de-duplicated on `(personId, conditionId)` and sorted by `personId`, then `conditionId` (plain string order);
- certainty and reason as above, over all triggers;
- `citation` = a shallow copy of the rule's frozen citation.

Rules call it only with at least one trigger, so every finding has at least one triggering relative.

### Rules

All thresholds below are named constants in the rule's file, with a comment pointing to the citation section.

**R1 colorectal (`r1-colorectal.ts`).** Affected = FDRs with `colorectal-cancer` or `advanced-adenoma`. Triggers = every qualifying condition of every affected FDR. If there is no affected FDR → `null`. If affected FDRs ≥ 2 or any trigger has `effectiveAgeBelow(c, 60)` → the "every 5 years from 40 or 10 years before the youngest" question. The youngest age is the smallest `ageAtDiagnosis ?? ageAtDeath` over the triggers. When known, it is added ("diagnosed at age N", or "by age N" when only the age at death is known), with the earlier start `min(40, N − 10)` when `N ≥ 10`. Otherwise (exactly one affected FDR, none under 60, or ages unknown) → the "start screening at age 40" question, which never contains "5 years".

**R2 Lynch (`r2-lynch.ts`).** A = me plus blood relatives with a Lynch-associated condition. It fires iff `|A| ≥ 3`, some member has degree 1 (`relationshipDegree` between members) to at least two other members, some `parentLinks` entry has both ends in A, and some Lynch-associated condition of a member has `effectiveAgeBelow(c, 50)`. Triggers = every Lynch-associated condition of every member, including me (degree `'self'`).

**R3 breast/ovarian (`r3-breast-ovarian.ts`).** Scored relatives = blood relatives of degree 1–3. Points per condition: male breast cancer 8; other breast cancer 4 if `effectiveAgeBelow(c, 50)` else 3; ovarian cancer 5. Sides: for each `parentsOf(family, meId)` (recorded order), the scored conditions of people with `relationshipCoefficient(family, parentId, id) > 0` (the parent itself has r = 1). With no recorded parent there is one side with everything. The best side is the first with the highest total. It fires iff that total ≥ 8, and triggers = that side's contributors. Full siblings and my children belong to both sides, as the contract defines.

**R4 early heart disease (`r4-early-heart-disease.ts`).** Triggers = FDR `coronary-heart-disease` conditions with `effectiveAgeBelow(c, 65)` for `sex === 'female'`, else `effectiveAgeBelow(c, 55)`.

**R5 young sudden death (`r5-sudden-death.ts`).** Triggers = `sudden-cardiac-death` conditions of blood relatives with degree 1 or 2 whose `ageAtDeath < 50` (age at death only).

**R6 diabetes (`r6-diabetes.ts`).** Triggers = every FDR `diabetes` condition.

**R0 reassurance (`r0-reassurance.ts`).** Triggers = every condition of a blood relative with `heritability === 'not_a_family_risk'` or category `infection` or `injury`. Kind `'reassurance'`.

### Evaluation (`evaluate.ts`)

`evaluateRules(family)`: build the context; run the rules in the order R0…R6; drop `null`s; sort by `ruleId` (already in order, sorted again as a guarantee). `CITATIONS` is `{ R0: r0.citation, …, R6: r6.citation }`, frozen.

### Wording (`copy.ts`)

- Questions for R1–R6 start with "Ask your doctor whether …".
- Medical terms are explained in brackets the first time they appear: colonoscopy (a camera check of the large bowel), advanced adenoma (a large or worrying growth in the bowel lining that can turn into cancer), genetic counselor, Lynch syndrome, BRCA, coronary heart disease, familial hypercholesterolemia.
- Every ask-doctor explanation ends with the shared reassurance: "Most people with a family history of a disease never get it, and screening helps find problems early."
- Texts mention only fixed words and numbers (ages, the R3 score). No names, no record text, no percentages. "Diagnosed" is used, never "diagnosis".
- R0 says that infections and injuries are not usually passed down in families.

Because `src/core/rules` must not depend on `src/content` (and this step may only change `src/core/rules`), the copy lives in `src/core/rules/copy.ts`. The planned medical-language hook should include this file in its pattern.

## Error Handling

The rules cannot fail. They assume a valid family, which is what the graph API guarantees: every link refers to people, and there are no cycles. A family without me returns `[]`. Unknown categories, missing ages and missing sexes are handled by the definitions (ignored, `false`, and "not female"). Nothing throws for expected input.

## Correctness Properties

*A property is a characteristic or behaviour that should hold true across all valid executions of a system: a formal statement about what the system should do. Properties are the bridge between human-readable requirements and machine-verifiable correctness guarantees.*

Random families for these properties are built with the graph API. Each person can have up to two parents chosen among earlier people, so the graph is always acyclic. People get random sexes, death years (around 1950) and up to two conditions. Categories are mostly from `CONDITION_CATEGORIES`, plus some unknown strings. Ages are random, with extra weight on the boundary ages 49/50, 54/55, 59/60 and 64/65. Certainties and heritability are random too. Names and original texts deliberately contain banned phrases ("You Have Safe", "diagnosis guaranteed") to prove they never reach the output. Me is a random person.

### Property 1: Monotonicity (P1)

*For any* family and *any* new affected person attached as a child of me or of a blood relative, or as a parent of me or of a blood relative who has fewer than two parents, and who is a blood relative of me after linking, every rule id that had a finding before still has one after.

Adding a person only adds upward paths, so no coefficient decreases and no degree moves further away. Every rule condition is monotone in its affected set.

**Validates: Requirements 1.2, 3.2, 3.4, 4.2, 5.5, 6.1, 6.2, 7.1, 8.1, 9.1**

### Property 2: Every finding is grounded and cited (P2)

*For any* family, every finding has at least one triggering relative. Each relative names a person in the family and a condition that person has, and has `degree` equal to that person's degree from me. Every finding's citation has a non-empty title, organization, url (https) and section and an integer year, and equals `CITATIONS[ruleId]`.

**Validates: Requirements 1.5, 1.6, 11.1, 11.2**

### Property 3: No banned phrase in any text (P3)

*For any* family, including names and record text full of banned phrases, no `question`, `explanation` or `certaintyReason` contains any entry of `BANNED_PHRASES` (case-insensitive), and every ask-doctor explanation ends with the shared reassurance.

**Validates: Requirements 10.1, 10.3, 10.6**

### Property 4: Spouses and in-laws never trigger anything (P4)

*For any* family, no triggering relative has degree `'unrelated'`. Adding a spouse of me (optionally recorded as the other parent of my child) and the spouse's parent, both with any conditions at all, leaves `evaluateRules` deep-equal to before.

**Validates: Requirements 1.9**

### Property 5: Deterministic and non-mutating (P5)

*For any* deep-frozen family, `evaluateRules` does not throw, returns deep-equal results when called twice, and leaves the family deep-equal to a snapshot taken before.

**Validates: Requirements 1.12, 12.1**

### Property 6: Output shape and certainty (P6)

*For any* family, the following all hold:

- findings have strictly increasing `ruleId`s (so at most one per rule);
- `kind` is `'reassurance'` exactly for R0;
- ask-doctor questions start with "Ask your doctor";
- `relatives` are strictly sorted by `(personId, conditionId)`;
- `certainty` equals an independent recomputation from the relatives' conditions and death years;
- `certaintyReason` contains `1950` exactly when a triggering person died before 1950.

**Validates: Requirements 1.3, 1.4, 1.7, 1.8, 2.4–2.8**

### Property 7: Age boundary (P7)

*For any* integer limit L, and any ages around it: a condition diagnosed at L is not below L, and one diagnosed at L − 1 is. The age at death decides only when the age at diagnosis is missing, and a condition with neither age is never below.

**Validates: Requirements 2.1–2.3**

## Testing Strategy

- **Framework:** Vitest and fast-check (existing dev dependencies; nothing new).
- **Fixtures (`test-fixtures.ts`, test-only):**
  - a standard four-generation family built through the graph API, with known degrees: parents, siblings and children are 1; grandparents, aunt, uncle and grandson are 2; the first cousin is 3; the first cousin's child is `'distant'`; the spouse and mother-in-law are `'unrelated'`;
  - `cond(category, overrides)`, plus helpers to fetch one rule's finding and to check for banned phrases.
- **Unit tests, one file per rule** (`r0-reassurance.test.ts` … `r6-diabetes.test.ts`). Each covers trigger, non-trigger, every age boundary (R1 59/60, R2 49/50, R3 49/50, R4 54/55 and 64/65, R5 49/50), the degree limits (which degrees count), spouses and in-laws, and the question wording requirements.
- **Shared-definition tests (`shared.test.ts`):** `effectiveAgeBelow`; certainty levels and the 1949/1950 boundary; ordering; me `null`; the exact `CONDITION_CATEGORIES`, `BANNED_PHRASES` and `CITATIONS`; and the fixture's degrees.
- **Property tests (`rules.property.test.ts`):** one `it` per property P1–P7, each tagged with the requirements it validates. They use fast-check's default 100 runs; P1 uses 400 and P4 uses 200.
  - A seeded check confirms that the generator triggers every rule R0–R6 across 1,000 sampled families, so no property passes only because rules never fire.
  - In P1, the newcomer often copies an existing person's conditions and is attached next to me (as a child or parent), so patterns that already fire get extended.
- **Mutation check (done once by hand):** each of these planted bugs makes the named property fail:
  - putting a person's name into the R6 question → P3;
  - counting `'unrelated'` people as blood relatives → P4;
  - making R1 stop firing at 2 or more affected FDRs, or at 3 or more → P1. The first version of P1 missed the "3 or more" bug, which is why the generator was strengthened.
- **Citation check:** the exact citation strings were also compared once, by script, with the contract's table, to catch typos in en dashes and em dashes.

## Decisions and known limitations

- **Known limitations (from the contract):**
  - R2 does not exclude FAP, and does not check that tumours were confirmed by pathology.
  - R3 cannot score Ashkenazi heritage or bilateral breast cancer, which are not recorded, so it can under-score.
  - R4 uses the male threshold for sex `'unknown'`.
- **D1 R1 triggers** list every qualifying condition of every affected FDR, not only the youngest, so the user sees the whole pattern and certainty reflects all of it.
- **D2 R1 youngest age** uses `ageAtDiagnosis`, else `ageAtDeath`, and the text says "by age N" for the latter, because the age at death is only an upper bound.
- **D3 R2 includes me** as a triggering relative with degree `'self'` when my own condition is part of the pattern, because my record is part of what triggered it.
- **D4 R3 ties** go to the side of the parent recorded first (`parentsOf` order), so the result is deterministic.
- **D5 Copy location:** user-facing text is in `src/core/rules/copy.ts`, not `src/content/`, because this step may only touch `src/core/rules/`. The medical-language hook should watch this file too.
- **D6 Threshold verification:** the contract states that the thresholds and citations were verified against the sources on 2026-11-19. Each rule file repeats its thresholds as constants, with the citation section in a comment, for the planned citation-check hook.
