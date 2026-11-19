# Requirements Document

## Introduction

Old death certificates name causes of death in words nobody uses any more: *dropsy*, *apoplexy*, *consumption*. The archaic-glossary feature maps each such term to plain modern words, to the condition category used by the risk rules (Step 03), and to a heritability class (*may run in families* / *unclear* / *not a family risk*). Every entry cites one of four verified sources. A term that is not in the glossary is reported as unknown. Nothing is ever guessed beyond the tight fuzzy-matching rule below, and no AI is involved.

Data lives in `src/data/archaic-terms.json`, code in `src/core/glossary/` (pure TypeScript), and `npm run validate:glossary` checks the data. This step also softens the shared reassurance sentence of the risk rules (from "Most people" to "Many people").

Sources of truth:
- Exact API, normalization and lookup rules, must-have entries, allowed sources: #[[file:kickoff/acceptance/04-archaic-glossary.md]]
- Safety and language rules: #[[file:.kiro/steering/medical-safety.md]]

## Glossary

- **THE SYSTEM**: the glossary module in `src/core/glossary/` (used through its `index.ts`), its data file and the `validate:glossary` command.
- **Entry**: one glossary record: `term`, `variants`, `modernMeaning`, `category`, `heritability`, `source`, optional `notes`.
- **Normalized text**: the output of `normalizeTerm`.
- **Key**: the normalized form of an entry's term or of one of its variants.
- **Token**: one space-separated word of normalized text.
- **Allowed source**: one of the four sources listed in the contract (Dunglison 1903, Dunglison 1874, ICD-10 2019, MyHeritage 2024).
- **Must-have row**: one row of the contract's must-have table (term, required variants, category, heritability).

## Requirements

### Requirement 1: Glossary data

**User Story:** As a user reading an ancestor's certificate, I want old cause-of-death words translated into plain modern words with a trustworthy source, so that I understand what my relative died of and whether it matters for my family.

#### Acceptance Criteria

1. THE SYSTEM SHALL store at least 80 entries in `src/data/archaic-terms.json`.
2. THE SYSTEM SHALL include every must-have row with exactly its term, at least its required variants, and its category and heritability.
3. THE SYSTEM SHALL give every entry a non-empty term, an array of variants, at least one plain-words modern meaning, a category from `CONDITION_CATEGORIES`, a heritability class and a complete source.
4. THE SYSTEM SHALL use only an allowed source's url as `source.url`, with that source's exact title, author and year.
5. WHEN an entry cites a Dunglison dictionary, THE SYSTEM SHALL ensure that its term or one of its variants appears in the full text of the 1903 dictionary.
6. THE SYSTEM SHALL give every entry with category `infection` or `injury` the heritability `not_a_family_risk`.
7. THE SYSTEM SHALL give the entry "cancer of uterus" category `other-cancer` and a note explaining that old records may mean the cervix rather than the womb lining.
8. THE SYSTEM SHALL write modern meanings and notes in plain words, without any phrase from the risk rules' `BANNED_PHRASES` and without treatment or medication advice.
9. THE SYSTEM SHALL give every key to only one entry.

### Requirement 2: Normalization

**User Story:** As a user typing or reading a term in any spelling, I want "Bright’s Disease", "Brights disease." and "BRIGHT'S DISEASE" to be treated the same, so that small differences do not hide a match.

#### Acceptance Criteria

1. WHEN `normalizeTerm` is called, THE SYSTEM SHALL apply, in order: Unicode NFD with diacritics removed; lower-casing; deletion of apostrophes (`'` and `’`) and periods; replacement of every other character that is not a letter or digit by a space; splitting on whitespace; dropping the tokens `the`, `a`, `an`; expanding the tokens `ca` → `carcinoma` and `tb` → `tuberculosis`; joining with single spaces.
2. THE SYSTEM SHALL normalize `"Bright’s Disease"` to `"brights disease"`, `"Carcinoma of the Colon."` to `"carcinoma of colon"`, `"Ca. of rectum"` to `"carcinoma of rectum"` and `"T.B."` to `"tuberculosis"`.
3. THE SYSTEM SHALL return the same text when normalizing already normalized text (idempotence).
4. THE SYSTEM SHALL never throw from `normalizeTerm`, whatever the input string.

### Requirement 3: Exact lookup

**User Story:** As the review screen, I want the glossary entry for a cause of death exactly as transcribed, so that I can show its modern meaning, category, heritability and source.

#### Acceptance Criteria

1. IF the normalized text is empty, THEN THE SYSTEM SHALL return `{ status: 'unknown' }` from `lookupTerm`.
2. WHEN the normalized text is a key, THE SYSTEM SHALL return `{ status: 'exact', entry, matchedText }`, where `entry` is the key's entry and `matchedText` is the normalized text.
3. THE SYSTEM SHALL return `exact` with its own entry for every term and every variant in the data.

### Requirement 4: Fuzzy lookup (never guess)

**User Story:** As a user whose certificate was read by OCR, I want a one-letter OCR error in a long word still to be recognized, but only when there is exactly one sensible answer, so that the app never guesses.

#### Acceptance Criteria

1. WHEN the normalized text is not a key and has at least 6 characters, THE SYSTEM SHALL collect the keys whose Levenshtein distance to it is at most 1, or at most 2 when it has at least 12 characters.
2. WHEN all collected keys belong to exactly one entry, THE SYSTEM SHALL return `{ status: 'fuzzy', entry, matchedText }`, where `matchedText` is the closest collected key.
3. IF no key is collected, or the collected keys belong to more than one entry, THEN THE SYSTEM SHALL return `{ status: 'unknown' }`.
4. IF the normalized text has fewer than 6 characters and is not a key, THEN THE SYSTEM SHALL return `{ status: 'unknown' }`.
5. THE SYSTEM SHALL never return `exact` for text whose normalized form is not a key.
6. THE SYSTEM SHALL never throw from `lookupTerm`, whatever the input string.

### Requirement 5: Finding terms in free text

**User Story:** As the certificate reader, I want to find every glossary term inside a whole cause-of-death line, such as "Carcinoma of rectum, 2 years. Contributory: Senility", so that each cause can be translated.

#### Acceptance Criteria

1. WHEN `findTermsInText` is called, THE SYSTEM SHALL normalize the text and scan its tokens from left to right.
2. WHEN one or more keys match whole tokens at the current position, THE SYSTEM SHALL record the longest such key (counted in tokens) as an `exact` result and continue after it.
3. WHEN no key matches at the current position, THE SYSTEM SHALL move on by one token.
4. THE SYSTEM SHALL return the results in text order, never overlapping, and SHALL NOT use fuzzy matching while scanning.
5. THE SYSTEM SHALL return `[carcinoma of rectum → colorectal-cancer, senility → other]` for `"Carcinoma of rectum, 2 years. Contributory: Senility"`.
6. THE SYSTEM SHALL never throw from `findTermsInText`, whatever the input string.

### Requirement 6: Validation

**User Story:** As a maintainer adding glossary entries, I want a validator that names every problem, so that bad data never reaches users.

#### Acceptance Criteria

1. IF the data is not an array, THEN `validateGlossary` SHALL report a problem.
2. IF an entry's `term` is missing or empty, THEN `validateGlossary` SHALL report a problem.
3. IF an entry's `variants` is not an array of strings, THEN `validateGlossary` SHALL report a problem.
4. IF an entry's `modernMeaning` is missing or empty, THEN `validateGlossary` SHALL report a problem.
5. IF an entry's `category` is not in `CONDITION_CATEGORIES`, or its `heritability` is not one of the three classes, THEN `validateGlossary` SHALL report a problem.
6. IF any source field is missing or empty, `year` is not an integer, or `url` is not in `ALLOWED_SOURCE_URLS`, THEN `validateGlossary` SHALL report a problem.
7. IF a normalized key belongs to two entries, THEN `validateGlossary` SHALL report a problem naming both entries.
8. IF an entry with category `infection` or `injury` does not have heritability `not_a_family_risk`, THEN `validateGlossary` SHALL report a problem.
9. WHEN the data has no problem, `validateGlossary` SHALL return `[]`; otherwise it SHALL return one readable message per problem, naming the entry by index and term.
10. THE SYSTEM SHALL make `validateGlossary(getGlossary())` return `[]`.

### Requirement 7: The `validate:glossary` command

**User Story:** As a maintainer (and as the glossary hook), I want one command that checks the data file, so that problems are caught on save and before release.

#### Acceptance Criteria

1. WHEN `npm run validate:glossary` runs, THE SYSTEM SHALL read `src/data/archaic-terms.json` and run `validateGlossary` on it.
2. WHEN there is no problem, THE SYSTEM SHALL print a short success line and exit with code 0.
3. IF there are problems or the file is not valid JSON, THEN THE SYSTEM SHALL print one readable line per problem and exit with a non-zero code.
4. WHEN a file path is given as an argument, THE SYSTEM SHALL validate that file instead, so that a broken copy can be checked.
5. THE SYSTEM SHALL implement the command without any new dependency.

### Requirement 8: Public API and immutability

**User Story:** As a developer of the review screen, I want a small, stable API whose data cannot be changed by accident.

#### Acceptance Criteria

1. THE SYSTEM SHALL export `ALLOWED_SOURCE_URLS` with exactly the four allowed urls.
2. THE SYSTEM SHALL return the JSON data from `getGlossary()`, deeply frozen, so callers cannot change entries.
3. THE SYSTEM SHALL export exactly the contract's types and functions from `src/core/glossary/index.ts`.

### Requirement 9: Softer reassurance in the risk rules

**User Story:** As a user with a strong family history (for example a Lynch pattern), I want the reassurance to be honest rather than over-confident.

#### Acceptance Criteria

1. THE SYSTEM SHALL end every ask-doctor explanation of the risk rules with "Many people with a family history of a disease never get it, and screening helps find problems early."
2. THE SYSTEM SHALL check the exact sentence in the risk-rules tests.

### Requirement 10: Module boundaries

**User Story:** As the project team, I want the glossary to be deterministic, private and testable in Node.

#### Acceptance Criteria

1. THE SYSTEM SHALL be pure TypeScript using only the `src/core/graph` and `src/core/rules` public APIs, with no React, browser APIs or new dependencies.
2. THE SYSTEM SHALL NOT send any data over the network or call any AI model; a term that cannot be matched SHALL be reported as `unknown`, so the UI can show "Unknown term — please check".
