# Design Document: archaic-glossary

## Overview

The glossary is plain JSON data plus a few pure functions. Old certificate text goes through one normalizer, so that the same word in any spelling becomes the same key. A lookup is either an exact key, a tightly limited fuzzy match (one or two typing or OCR errors in a long term, and only when there is a single possible entry), or `unknown`. A scanner finds whole terms inside a longer cause-of-death line. A validator guards the data and runs from `npm run validate:glossary`.

Contract: #[[file:kickoff/acceptance/04-archaic-glossary.md]]. Language rules: #[[file:.kiro/steering/medical-safety.md]].

Design goals, in priority order:

1. **Never guess.** Every result is either an exact key, a fuzzy match that the contract's thresholds allow and that points to exactly one entry, or `unknown`.
2. **Every entry is sourced honestly.** An entry cites a Dunglison edition only when its term or a variant really appears in the 1903 full text (checked by script). Modern clinical terms cite ICD-10 and name the code in `notes`. MyHeritage is cited only for terms its page actually lists.
3. **One normalizer, one index.** The validator, the lookup and the scanner all use `normalizeTerm` and the same key rules, so "valid data" and "lookups that work" cannot drift apart.

## Architecture

```mermaid
flowchart TD
  index[index.ts<br/>public API] --> data[data.ts<br/>getGlossary: imports JSON, deep-freezes]
  index --> lookup[lookup.ts<br/>lookupTerm, findTermsInText]
  index --> validate[validate.ts<br/>validateGlossary]
  index --> sources[sources.ts<br/>ALLOWED_SOURCES, ALLOWED_SOURCE_URLS]
  lookup --> data
  lookup --> normalize[normalize.ts<br/>normalizeTerm, tokens]
  lookup --> lev[levenshtein.ts<br/>bounded distance]
  validate --> normalize
  validate --> sources
  validate --> rules[(src/core/rules<br/>CONDITION_CATEGORIES)]
  json[(src/data/archaic-terms.json)] --> data
  script[scripts/validate-glossary.mjs] --> validate
  script --> json
```

| File | Contents |
|---|---|
| `types.ts` | `GlossarySource`, `GlossaryEntry`, `LookupStatus`, `LookupResult` (exactly as in the contract). |
| `sources.ts` | `ALLOWED_SOURCES` (the four sources with title, author, year, url) and `ALLOWED_SOURCE_URLS` (frozen, the four urls). |
| `normalize.ts` | `normalizeTerm(text)` and `tokensOf(text)`. |
| `levenshtein.ts` | `levenshtein(a, b, max)`: edit distance over code points, stopping early once the distance must exceed `max`. |
| `validate.ts` | `validateGlossary(data: unknown): string[]`. It does not import the JSON file, so the Node script can load it on its own. |
| `data.ts` | Imports `archaic-terms.json`, deep-freezes it, `getGlossary()`. |
| `lookup.ts` | Lazily built index (key → entry, keys grouped by first token), `lookupTerm`, `findTermsInText`. |
| `index.ts` | Public API re-exports (plus the scaffold's `MODULE_NAME`, used by `src/core/sanity.test.ts`). |
| `scripts/validate-glossary.mjs` | The `validate:glossary` command (see below). |

## Components and Interfaces

Public API (exact, from the contract):

```ts
export interface GlossarySource { title: string; author: string; year: number; url: string }
export interface GlossaryEntry {
  term: string; variants: string[]; modernMeaning: string[];
  category: ConditionCategory; heritability: Heritability; source: GlossarySource; notes?: string;
}
export type LookupStatus = 'exact' | 'fuzzy' | 'unknown';
export interface LookupResult { status: LookupStatus; entry?: GlossaryEntry; matchedText?: string }
export const ALLOWED_SOURCE_URLS: readonly string[];
export function getGlossary(): readonly GlossaryEntry[];
export function normalizeTerm(text: string): string;
export function lookupTerm(text: string): LookupResult;
export function findTermsInText(text: string): LookupResult[];
export function validateGlossary(data: unknown): string[];
```

`unknown` results are `{ status: 'unknown' }`, with no `entry` and no `matchedText`.

## Data Models

`archaic-terms.json` is an array of `GlossaryEntry`. Conventions:

- `term` is written as on old records, in lower case (for example `bright's disease`). Must-have terms use exactly the contract's spelling.
- `variants` hold spellings, synonyms and abbreviations. Each one has to normalize to a non-empty key that no other entry uses.
- `modernMeaning`: one to three short plain-words phrases, each understandable by a 12-year-old.
- `category`: one of the 18 `ConditionCategory` values. The specific categories are used only when the term is specific (for example `carcinoma of colon` → `colorectal-cancer`). Vague terms use `other` or `other-cancer`.
- `heritability`:
  - `not_a_family_risk` for every infection and injury;
  - `may_run_in_families` only where the contract says so, or for the Lynch-associated cancer sites (small bowel, ureter, renal pelvis);
  - otherwise `unclear`. This is deliberately conservative: a wrong "unclear" does less harm than a wrong "runs in families".
- `source`: exactly one of the four allowed sources:
  - Dunglison 1903 (preferred for archaic words, used only after the full-text check);
  - ICD-10 2019 (for modern clinical terms, with the ICD-10 code in `notes`);
  - MyHeritage (only for terms listed on its page, such as palsy and rheumatism).
- `notes` (optional): caveats in plain words, for example that old records used "apoplexy" for any sudden death, or that "cancer of uterus" may mean the cervix.

## Algorithms

### Normalization (`normalize.ts`)

```
text.normalize('NFD').replace(/\p{M}/gu, '')      // 1. drop diacritics
    .toLowerCase()                                // 2.
    .replace(/['’.]/g, '')                        // 3. apostrophes and periods
    .replace(/[^\p{L}\p{N}]/gu, ' ')              // 4. everything else → space
    .split(/\s+/).filter(Boolean)                 // 5.
    .filter(t => !['the','a','an'].includes(t))   // 6.
    .map(t => ({ ca: 'carcinoma', tb: 'tuberculosis' })[t] ?? t)  // 7.
    .join(' ')                                    // 8.
```

The output contains only lower-case letters, digits and single spaces, with no `the`/`a`/`an`/`ca`/`tb` tokens. Running it again therefore changes nothing (P1).

### Index (`lookup.ts`)

The index is built once, on first use, from `getGlossary()`:

- `keyToEntry: Map<string, GlossaryEntry>`, holding every normalized term and variant (the first entry wins if the data were ever invalid; the validator and the tests keep the data valid);
- `keyOrder: string[]`, in data order (each entry's term, then its variants), for deterministic tie-breaking;
- `keysByFirstToken: Map<string, string[][]>`, holding token arrays sorted longest first, for the scanner.

### `lookupTerm`

1. `n = normalizeTerm(text)`. If it is empty, return `unknown`.
2. If `keyToEntry.has(n)`, return `exact`.
3. `len = [...n].length`, counted in code points. Set `max` to 2 if `len ≥ 12`, to 1 if `len ≥ 6`, and otherwise return `unknown`.
4. For each key in `keyOrder` whose length differs from `len` by at most `max`, compute the bounded distance; keep the keys with `d ≤ max`.
5. If the kept keys belong to exactly one entry, return `fuzzy` with `matchedText` = the kept key with the smallest distance (ties: first in `keyOrder`). Otherwise return `unknown`.

### `findTermsInText`

`tokens = normalizeTerm(text).split(' ')`. At position `i`, try the keys starting with `tokens[i]`, longest first, and take the first one whose tokens all match. Record `{ status: 'exact', entry, matchedText: key }` and jump past it; with no match, move to `i + 1`. Because the scan only moves forward and jumps past each match, results are in text order and never overlap (P4).

### `validateGlossary`

The checks for each entry run in this order, and every problem is reported (not only the first):

1. object;
2. `term` is a non-empty string;
3. `variants` is an array of strings;
4. every key (the term and each variant) normalizes to non-empty text;
5. `modernMeaning` is a non-empty array of non-empty strings;
6. `category` is in `CONDITION_CATEGORIES`;
7. `heritability` is one of the three classes;
8. `source` is an object with a non-empty `title`, `author` and `url`, and an integer `year`;
9. `url` is in `ALLOWED_SOURCE_URLS`;
10. `notes` is a string when present;
11. an `infection` or `injury` entry has `not_a_family_risk`.

A final pass maps every normalized key to the first entry that owns it, and reports each later entry that reuses it. Messages look like `Entry 12 ("dropsy"): category "swelling" is not one of the 18 condition categories.`

The validator does not insist that title, author and year match the url's allowed source. The tests check that for the shipped data.

### The `validate:glossary` command

`package.json`: `"validate:glossary": "node --disable-warning=ExperimentalWarning scripts/validate-glossary.mjs"`.

Node 24 can run TypeScript files directly, because it strips the types at load time. Our source files use extensionless imports (`'./normalize'`, `'../rules'`), which Node's ESM loader cannot resolve. So the script registers a tiny synchronous resolve hook (`module.registerHooks`). When a relative import is not found, the hook retries it with `.ts` and `/index.ts`. The script then dynamically imports `src/core/glossary/validate.ts`, reads and parses the JSON file (`process.argv[2]` or the default path), and runs `validateGlossary`. It prints `✓ N entries, no problems` and exits 0, or prints each problem and exits 1. No dependencies are added. Type stripping works here because `verbatimModuleSyntax` already forces `import type` everywhere.

### Reassurance (risk rules)

The text of `REASSURANCE` in `src/core/rules/copy.ts` becomes "Many people with a family history of a disease never get it, and screening helps find problems early." `shared.test.ts` asserts the exact sentence.

The risk-rules spec documents and the medical-safety steering file still say "Most people". This step is not allowed to edit them, so they are listed as follow-ups.

## Error Handling

- No public function throws for any string input: normalization only uses string operations, lookups only read the frozen index, and the scanner bounds every index access (P5).
- `validateGlossary` accepts `unknown` and never throws. Wrong shapes become messages.
- The command exits 1 on unreadable or unparsable files, with the reason.

## Correctness Properties

*A property is a characteristic or behaviour that should hold true across all valid executions of a system: a formal statement about what the system should do. Properties are the bridge between human-readable requirements and machine-verifiable correctness guarantees.*

Inputs are arbitrary strings (full Unicode, including lone surrogates), strings built from glossary words, punctuation and noise words, and mutations of real keys.

### Property 1: Normalization is idempotent (P1)

*For any* string `s`, `normalizeTerm(normalizeTerm(s)) === normalizeTerm(s)`. The output contains only letters, digits and single spaces, with no leading or trailing space and no `the`/`a`/`an`/`ca`/`tb` token.

**Validates: Requirements 2.1, 2.3**

### Property 2: Every term and variant looks up exactly to its own entry (P2)

*For every* entry and *every* one of its terms and variants, and also for that text after punctuation, case and spacing changes that normalize to the same key, `lookupTerm` returns `exact` with that entry.

**Validates: Requirements 3.2, 3.3, 1.9**

### Property 3: Non-keys never return exact (P3)

*For any* string whose normalized form is not a key, `lookupTerm` does not return `exact`.

**Validates: Requirements 4.5**

### Property 4: Text matches never overlap and appear in text order (P4)

*For any* text, including text built from glossary terms, the results of `findTermsInText` are all `exact`. Each one's `matchedText` is a key of its entry, and the matches occupy increasing, non-overlapping token ranges of the normalized text (checked by re-locating each match in the token list). Joining text made of glossary terms separated by non-matching filler words finds each of those terms. A term in the middle may instead be swallowed by a longer key that starts earlier, which is the longest-match rule.

**Validates: Requirements 5.1–5.4**

### Property 5: Lookups never throw (P5)

*For any* string, `normalizeTerm`, `lookupTerm` and `findTermsInText` return without throwing, and `lookupTerm` returns one of the three statuses with an `entry` exactly when the status is not `unknown`.

**Validates: Requirements 2.4, 4.6, 5.6**

### Property 6: Fuzzy matches stay within the contract's limits (P6)

*For any* string (including real keys with one or two random edits), whenever `lookupTerm` returns `fuzzy`, all of the following hold:

- the normalized input has at least 6 characters;
- `matchedText` is a key of the returned entry;
- the distance between the normalized input and `matchedText` is at most 1, or at most 2 when the input has 12 or more characters;
- no key of any other entry is within that limit (checked by brute force in the test).

**Validates: Requirements 4.1–4.4**

### Property 7: The validator finds every injected problem (P7)

*For any* entry of the real data and *any* single corruption, the validator returns at least one message and leaves the input unchanged. The corruptions are: empty term, non-array variants, empty modern meaning, unknown category, unknown heritability, missing source field, non-integer year, url not allowed, a key duplicated in another entry, and an infection whose heritability is not `not_a_family_risk`. The unchanged data stays valid.

**Validates: Requirements 6.1–6.10**

## Testing Strategy

- **Unit tests:**
  - `normalize.test.ts`: the contract examples, each step, the order of the steps.
  - `lookup.test.ts`:
    - exact lookups, plus every must-have row (term, required variants, category, heritability);
    - fuzzy boundaries: lengths 5/6 and 11/12, distances 1 and 2, ambiguous cases resolved to `unknown`;
    - the scanner's example, the longest-match rule and the `the` in the middle of keys.
  - `validate.test.ts`: every negative case from the contract, plus a valid minimal glossary.
  - `data.test.ts`:
    - entry count ≥ 80, frozen data, a clean validator run on the shipped data;
    - each source's title, author and year match its url;
    - no banned phrase in modern meanings or notes;
    - the note on "cancer of uterus";
    - an ICD-10 code in the notes of every ICD-10-cited entry.
- **Property tests:** `glossary.property.test.ts` covers P1–P7 with fast-check:
  - P2 also runs exhaustively over every key;
  - P4 has a second part, P4b, that separates terms with filler words;
  - P6 also checks every computed "near collision" (a string within the fuzzy limit of keys of two different entries, such as "araemia" between "uraemia" and "anaemia"), which must return `unknown`.
- **Mutation check (done once by hand):** sorting candidate keys shortest-first makes P4b fail, and dropping the "exactly one entry" rule makes P6 fail. The first version of P6 missed that second bug, which is why the near-collision inputs were added.
- **Dunglison check (one-off script, not committed):** download the 1903 full text, normalize it with `normalizeTerm`, and confirm that every Dunglison-cited entry's term or one of its variants appears in it as whole tokens. Entries that fail move to another allowed source or are dropped.
- **Command check:** run `npm run validate:glossary` on the real file (exit 0) and on a deliberately broken temporary copy (exit 1).

## Decisions and open questions

- **D1 Fuzzy tie-break:** among keys of the single matching entry, the closest key wins; equal distances go to the earlier key in data order (the term before its variants).
- **D2 Diacritics:** step 1 removes all Unicode combining marks (`\p{M}`), as the family-graph duplicate finder does. The ligature `æ` (as in "hæmorrhage") is a letter, not a diacritic, so it is kept. "cerebral hæmorrhage" therefore only matches if it is added as a variant. It is not handled automatically, because the contract fixes the normalization steps.
- **D3 Conservative heritability:** cancers outside the rules' categories (stomach, liver, lung, prostate and others) are `unclear`, even where family history plays some role. The glossary is a dictionary, not a risk tool.
- **D4 Data-loading boundary:** `validate.ts` never imports the JSON file, so the Node command can run it without a JSON import attribute.
- **Follow-ups (outside this step's allowed paths):**
  - update "Most people" to "Many people" in `.kiro/steering/medical-safety.md`;
  - make the same change in `.kiro/specs/risk-rules/requirements.md` (10.3) and `design.md`;
  - widen the planned medical-language hook to cover `src/core/rules/copy.ts`, and the glossary's `modernMeaning` and `notes`.
