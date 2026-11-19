# Requirements Document

## Introduction

The risk-rules feature turns the family graph into "Questions to ask your doctor". Six guideline rules (R1–R6) can each produce one question for a doctor, and one reassurance rule (R0) explains when a death came from an infection or an injury. Every finding names its guideline, the relatives that triggered it, and how certain it is and why.

The rules are pure TypeScript in `src/core/rules/`, built on the family-graph API (`src/core/graph`). They never diagnose, never give risk percentages and never give treatment advice; they only suggest questions.

Sources of truth:
- Exact API, rule definitions, thresholds and citations: #[[file:kickoff/acceptance/03-risk-rules.md]]
- Language and safety rules: #[[file:.kiro/steering/medical-safety.md]]

## Glossary

- **THE SYSTEM**: the risk-rules module in `src/core/rules/`, used through `src/core/rules/index.ts`.
- **Me**: the person `family.meId` points to.
- **Degree**: `relationshipDegree(family, meId, id)` from the family-graph module.
- **Blood relative**: a person whose degree is `1`, `2`, `3` or `'distant'`. Me (`'self'`) counts only where a rule says so; `'unrelated'` never counts.
- **First-degree relative (FDR)**: a person of degree `1` (parent, full sibling, child).
- **Condition category**: the `category` string of a Condition; the rules use the 18 `ConditionCategory` values and ignore anything else.
- **Effective age below (limit)**: `effectiveAgeBelow(c, limit)`: the age at diagnosis is below the limit, or, when that age is missing, the age at death is below it.
- **Finding**: one rule's output: rule id, kind, question, explanation, triggering relatives, certainty with reason, citation.
- **Triggering relative**: `{ personId, degree, conditionId }`, one per condition that made the rule fire.
- **Old record**: a triggering person whose `deathYear` is before 1950.
- **Side (R3)**: the relatives scored together for one recorded parent of me.
- **Banned phrase**: one of `'you have'`, `'you will get'`, `'you are at high risk'`, `'diagnosis'`, `'% chance'`, `'guaranteed'`, `'safe'`.

## Requirements

### Requirement 1: Evaluating a family

**User Story:** As a user who has recorded my family, I want one clear list of questions for my doctor, so that I know what to bring up and why.

#### Acceptance Criteria

1. IF `family.meId` is `null`, THEN THE SYSTEM SHALL return `[]` from `evaluateRules`.
2. WHEN `evaluateRules` is called, THE SYSTEM SHALL return at most one finding per rule.
3. THE SYSTEM SHALL sort findings by `ruleId` (`R0`, `R1`, … `R6`).
4. THE SYSTEM SHALL sort each finding's `relatives` by `personId` and then `conditionId`, with no duplicate pairs.
5. THE SYSTEM SHALL set each triggering relative's `degree` to that person's degree from me.
6. THE SYSTEM SHALL give every finding at least one triggering relative.
7. THE SYSTEM SHALL use kind `'reassurance'` for R0 and kind `'ask-doctor'` for R1–R6.
8. THE SYSTEM SHALL start the `question` of every `'ask-doctor'` finding with "Ask your doctor".
9. THE SYSTEM SHALL never count a person whose degree is `'unrelated'` (spouses, in-laws) in any rule.
10. THE SYSTEM SHALL count me (degree `'self'`) only in R2.
11. WHEN a condition's `category` is not one of the 18 condition categories, THE SYSTEM SHALL ignore it in every rule except where R0 uses `heritability`.
12. WHEN `evaluateRules` is called twice with the same family, THE SYSTEM SHALL return deep-equal results, and THE SYSTEM SHALL never mutate the family.

### Requirement 2: Ages and certainty

**User Story:** As a user, I want to know how sure each question is and why, so that I can tell my doctor how reliable the old records are.

#### Acceptance Criteria

1. WHEN a condition has `ageAtDiagnosis`, THE SYSTEM SHALL make `effectiveAgeBelow(c, limit)` true iff `ageAtDiagnosis < limit`.
2. WHEN a condition has no `ageAtDiagnosis` but has `ageAtDeath`, THE SYSTEM SHALL make `effectiveAgeBelow(c, limit)` true iff `ageAtDeath < limit`.
3. WHEN a condition has neither age, THE SYSTEM SHALL make `effectiveAgeBelow(c, limit)` false.
4. THE SYSTEM SHALL set a finding's base certainty from its triggering conditions: `low` if any is `'possible'`, else `medium` if any is `'probable'`, else `high`.
5. WHEN any triggering person has `deathYear < 1950`, THE SYSTEM SHALL lower the certainty one level (`high` → `medium`, `medium` → `low`; `low` stays `low`).
6. THE SYSTEM SHALL explain every lowering of certainty in `certaintyReason` in plain words.
7. WHEN any triggering person has `deathYear < 1950`, THE SYSTEM SHALL include the text `1950` in `certaintyReason` and say that older records of causes of death were often imprecise.
8. WHEN no triggering person has `deathYear < 1950`, THE SYSTEM SHALL NOT mention 1950 in `certaintyReason`.

### Requirement 3: R1 colorectal cancer screening

**User Story:** As a user whose parent, brother, sister or child had bowel cancer or an advanced adenoma, I want to ask whether my screening should start earlier, so that problems can be found early.

#### Acceptance Criteria

1. THE SYSTEM SHALL treat as affected every FDR with a `colorectal-cancer` or `advanced-adenoma` condition.
2. WHEN there are at least 2 affected FDRs, or any affected FDR's qualifying condition has `effectiveAgeBelow(c, 60)`, THE SYSTEM SHALL return an R1 finding whose question asks about a colonoscopy every 5 years starting at age 40 or 10 years before the youngest affected relative was diagnosed, whichever is earlier, and contains the texts `5 years` and `40`.
3. WHEN R1.2 applies and the youngest affected age is known, THE SYSTEM SHALL include that age in the question.
4. WHEN exactly 1 FDR is affected and R1.2 does not apply, THE SYSTEM SHALL return an R1 finding whose question asks about starting screening at age 40, contains `40` and does not contain `5 years`.
5. IF no FDR is affected, THEN THE SYSTEM SHALL NOT return an R1 finding.
6. THE SYSTEM SHALL list every qualifying condition of every affected FDR as a triggering relative.

### Requirement 4: R2 Lynch syndrome pattern (Amsterdam II "3-2-1")

**User Story:** As a user with several relatives who had bowel or womb cancer, I want to ask about genetic counseling for Lynch syndrome, so that my family can get the right checks.

#### Acceptance Criteria

1. THE SYSTEM SHALL form the set A of me and every blood relative who has a Lynch-associated cancer (`colorectal-cancer`, `endometrial-cancer`, `small-bowel-cancer`, `ureter-cancer`, `renal-pelvis-cancer`).
2. WHEN A has at least 3 members AND some member of A is degree 1 to at least two other members of A AND some member of A is a recorded parent of another member of A AND some Lynch-associated condition of a member has `effectiveAgeBelow(c, 50)`, THE SYSTEM SHALL return an R2 finding whose question asks about genetic counseling about Lynch syndrome.
3. IF any part of R2.2 does not hold, THEN THE SYSTEM SHALL NOT return an R2 finding.
4. WHEN R2 fires, THE SYSTEM SHALL list every Lynch-associated condition of every member of A as a triggering relative, with degree `'self'` for me.
5. THE SYSTEM SHALL NOT exclude familial adenomatous polyposis (FAP) (documented known limitation).

### Requirement 5: R3 breast and ovarian cancer (Pedigree Assessment Tool)

**User Story:** As a user with breast or ovarian cancer in my family, I want to ask about BRCA genetic counseling when the family pattern reaches the referral score, so that I am referred when the guideline suggests it.

#### Acceptance Criteria

1. THE SYSTEM SHALL score only blood relatives of degree 1, 2 or 3 (not me, not `'distant'`).
2. THE SYSTEM SHALL give each qualifying condition points: `breast-cancer` in a person with `sex === 'male'` → 8; any other `breast-cancer` → 4 if `effectiveAgeBelow(c, 50)`, else 3; `ovarian-cancer` → 5.
3. WHEN me has recorded parents, THE SYSTEM SHALL score one side per recorded parent, containing that parent and every scored relative with `relationshipCoefficient(family, parentId, id) > 0`.
4. WHEN me has no recorded parent, THE SYSTEM SHALL score one side containing all scored relatives.
5. WHEN the highest side score is at least 8, THE SYSTEM SHALL return an R3 finding whose question asks about genetic counseling about BRCA; otherwise it SHALL NOT.
6. WHEN R3 fires, THE SYSTEM SHALL list exactly the contributors (scored conditions) of the highest-scoring side as triggering relatives. WHEN two sides tie for the highest score, THE SYSTEM SHALL use the side of the parent recorded first.
7. THE SYSTEM SHALL NOT score Ashkenazi heritage or bilateral breast cancer, because they are not recorded (documented known limitation; R3 can under-score).

### Requirement 6: R4 early heart disease

**User Story:** As a user whose close relative had heart disease young, I want to ask about a cholesterol check and familial hypercholesterolemia, so that an inherited cholesterol problem is not missed.

#### Acceptance Criteria

1. WHEN an FDR with `sex !== 'female'` has `coronary-heart-disease` with `effectiveAgeBelow(c, 55)`, THE SYSTEM SHALL return an R4 finding.
2. WHEN an FDR with `sex === 'female'` has `coronary-heart-disease` with `effectiveAgeBelow(c, 65)`, THE SYSTEM SHALL return an R4 finding.
3. THE SYSTEM SHALL ask in the R4 question about a cholesterol check and familial hypercholesterolemia.
4. THE SYSTEM SHALL list only the qualifying conditions as triggering relatives.
5. THE SYSTEM SHALL use the male threshold (55) for sex `'unknown'` (documented known limitation).

### Requirement 7: R5 young sudden death

**User Story:** As a user whose close relative died suddenly and young, I want to ask whether my family should be checked for inherited heart conditions.

#### Acceptance Criteria

1. WHEN a blood relative of degree 1 or 2 has a `sudden-cardiac-death` condition with `ageAtDeath < 50`, THE SYSTEM SHALL return an R5 finding whose question asks about checking the family for inherited heart conditions.
2. IF the condition has no `ageAtDeath`, THEN THE SYSTEM SHALL NOT use it for R5 (R5 uses age at death only).
3. THE SYSTEM SHALL list only the qualifying conditions as triggering relatives.

### Requirement 8: R6 diabetes

**User Story:** As a user whose parent, brother, sister or child had diabetes, I want to ask about diabetes screening.

#### Acceptance Criteria

1. WHEN an FDR has a `diabetes` condition, THE SYSTEM SHALL return an R6 finding whose question asks about diabetes screening.
2. THE SYSTEM SHALL list every FDR `diabetes` condition as a triggering relative.

### Requirement 9: R0 reassurance for infections and injuries

**User Story:** As a user whose ancestor died of consumption or an accident, I want to be told that this is not usually a family risk, so that I am not worried for no reason.

#### Acceptance Criteria

1. WHEN a blood relative has a condition with `heritability === 'not_a_family_risk'` or category `infection` or `injury`, THE SYSTEM SHALL return an R0 finding of kind `'reassurance'`.
2. THE SYSTEM SHALL explain in R0 that infections and injuries are not usually passed down in families.
3. THE SYSTEM SHALL list every such condition of every blood relative as a triggering relative.

### Requirement 10: Safe, plain language

**User Story:** As a user reading about my relatives' illnesses, I want plain, kind wording that never sounds like a diagnosis, so that I am informed without being frightened.

#### Acceptance Criteria

1. THE SYSTEM SHALL NOT include any banned phrase (case-insensitive substring) in any `question`, `explanation` or `certaintyReason`.
2. THE SYSTEM SHALL export `BANNED_PHRASES` containing exactly the seven banned phrases.
3. THE SYSTEM SHALL end the explanation of every `'ask-doctor'` finding with the reassurance that most people with a family history of a disease never get it and that screening helps find problems early.
4. THE SYSTEM SHALL explain each medical term in plain words the first time it appears in a finding.
5. THE SYSTEM SHALL NOT include risk percentages, treatment, medication or dosage advice in any finding.
6. THE SYSTEM SHALL NOT copy names or record text (such as a condition's original wording) into finding text, so user data can never add a banned phrase.

### Requirement 11: Citations and constants

**User Story:** As a user and as a reviewer, I want every question to cite the exact guideline it comes from, so that the advice can be checked.

#### Acceptance Criteria

1. THE SYSTEM SHALL export `CITATIONS` with exactly the title, organization, year, url and section given for each rule in the contract.
2. THE SYSTEM SHALL set every finding's `citation` equal to `CITATIONS[finding.ruleId]`.
3. THE SYSTEM SHALL keep each rule in its own file that exports its `citation`.
4. THE SYSTEM SHALL export `CONDITION_CATEGORIES` with all 18 categories in the contract's order.
5. THE SYSTEM SHALL use exactly the contract's thresholds: R1 under 60, R2 under 50, R3 score at least 8 with points 8/4/3/5 and age under 50, R4 under 55 (not female) and under 65 (female), R5 age at death under 50, old records before 1950.

### Requirement 12: Module boundaries

**User Story:** As the project team, I want the rules to be deterministic, private and testable in Node.

#### Acceptance Criteria

1. THE SYSTEM SHALL be pure TypeScript using only the `src/core/graph` public API, with no React, browser APIs or new dependencies.
2. THE SYSTEM SHALL NOT send any data over the network or call any AI model.
