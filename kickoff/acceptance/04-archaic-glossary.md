# Step 04 — archaic-glossary: interface & acceptance criteria

> 中文说明：第 4 步"老病名词典"。把老死亡证明上的病名（dropsy、apoplexy、consumption…）对应到现代说法、第 3 步的病种类别和"会不会遗传"。每个词条必须有出处，出处只能从下面 4 个已核实的来源里选。查不到的词一律返回"不认识"，绝不猜。顺带把第 3 步那句安慰话从 "Most" 改成 "Many"。

## K — How Kiro must do it
| ID | Requirement |
|---|---|
| K1 | Kiro **spec workflow** → `.kiro/specs/archaic-glossary/` with `requirements.md` (EARS), `design.md` (with **Correctness Properties**), `tasks.md` (all checked). |
| K2 | Data in `src/data/archaic-terms.json` (≥ 80 entries, including every row of the must-have table below). Code in `src/core/glossary/`. |
| K3 | `npm run validate:glossary` runs `validateGlossary` on the JSON file: exit 0 when valid, non-zero with readable messages when not. No new dependencies. |
| K4 | fast-check property tests: P1 `normalizeTerm` is idempotent; P2 every term and variant in the data looks up `exact` to its own entry; P3 random strings that are not keys never return `exact`; P4 `findTermsInText` matches never overlap and appear in text order; P5 lookups never throw on any string. |
| K5 | Also change the reassurance sentence in `src/core/rules/copy.ts` from "Most people with a family history of a disease never get it, …" to **"Many people with a family history of a disease never get it, and screening helps find problems early."** and update any test that checks it. |
| K6 | Only touch `.kiro/specs/archaic-glossary/`, `src/core/glossary/`, `src/data/archaic-terms.json`, an optional `scripts/` validator, the `validate:glossary` line in `package.json`, and `src/core/rules/copy.ts` (+ its tests). Do not modify `.kiro/steering`, `kickoff/`, `src/core/graph`. Do not commit. |
| K7 | `npm run typecheck`, `npm test -- --run`, `npm run build`, `npm run validate:glossary` pass. Last action: create empty `STEP04_DONE` in the repo root. |

## Allowed sources — every entry's `source.url` must be one of these (all verified 2026-11-19)
| Use for | title | author | year | url |
|---|---|---|---|---|
| Archaic terms (preferred) | A Dictionary of Medical Science (23rd edition) | Robley Dunglison; revised by Thomas L. Stedman | 1903 | https://archive.org/details/dictionaryofmedi1903dung |
| Archaic terms | Medical Lexicon: A Dictionary of Medical Science | Robley Dunglison | 1874 | https://archive.org/details/medexdi00dung |
| Modern clinical terms | International Statistical Classification of Diseases and Related Health Problems, 10th Revision (ICD-10), Version 2019 | World Health Organization | 2019 | https://icd.who.int/browse10/2019/en |
| Genealogy usage notes | Understanding archaic medical terms for genealogy research | MyHeritage | 2024 | https://www.myheritage.com/wiki/Understanding_archaic_medical_terms_for_genealogy_research |

Full text of the 1903 dictionary (to look terms up): https://archive.org/stream/dictionaryofmedi1903dung/dictionaryofmedi1903dung_djvu.txt — an archaic entry citing a Dunglison edition must be a word that actually appears in that dictionary.

## Exact public API — export from `src/core/glossary/index.ts`
```ts
import type { Heritability } from '../graph';
import type { ConditionCategory } from '../rules';

export interface GlossarySource { title: string; author: string; year: number; url: string }
export interface GlossaryEntry {
  term: string;
  variants: string[];
  modernMeaning: string[];      // plain words, at least one
  category: ConditionCategory;
  heritability: Heritability;
  source: GlossarySource;
  notes?: string;
}
export type LookupStatus = 'exact' | 'fuzzy' | 'unknown';
export interface LookupResult { status: LookupStatus; entry?: GlossaryEntry; matchedText?: string }

export const ALLOWED_SOURCE_URLS: readonly string[];          // exactly the 4 urls above
export function getGlossary(): readonly GlossaryEntry[];        // the JSON data
export function normalizeTerm(text: string): string;
export function lookupTerm(text: string): LookupResult;
export function findTermsInText(text: string): LookupResult[];
export function validateGlossary(data: unknown): string[];      // [] when valid, else one message per problem
```

## Behaviour
**Normalization** (`normalizeTerm`), in this order: Unicode NFD and drop diacritics → lower-case → delete apostrophes (`'` and `’`) and periods → replace every other non-letter, non-digit character with a space → split on whitespace → drop the tokens `the`, `a`, `an` → expand tokens `ca` → `carcinoma`, `tb` → `tuberculosis` → join with single spaces. Examples: `"Bright’s Disease"` → `"brights disease"`; `"Carcinoma of the Colon."` → `"carcinoma of colon"`; `"Ca. of rectum"` → `"carcinoma of rectum"`; `"T.B."` → `"tuberculosis"`.

**Keys.** Every entry's term and variants, normalized, are its keys. A key may belong to only one entry.

**`lookupTerm(text)`**: `n = normalizeTerm(text)`. Empty → `unknown`. If `n` is a key → `{ status: 'exact', entry, matchedText: n }`. Otherwise **fuzzy**: collect keys whose Levenshtein distance to `n` is ≤ 1 (when `n` has ≥ 6 characters) or ≤ 2 (when `n` has ≥ 12 characters); if all those keys belong to exactly one entry → `{ status: 'fuzzy', entry, matchedText: <closest key> }`; otherwise (none, or more than one entry) → `unknown`. Never guess beyond this.

**`findTermsInText(text)`**: normalize the whole text, then scan the tokens left to right; at each position take the **longest** key (in tokens) that matches whole tokens there, record it as `exact`, skip past it; otherwise move one token. Returns matches in text order; no fuzzy matching here. Example: `"Carcinoma of rectum, 2 years. Contributory: Senility"` → `[carcinoma of rectum → colorectal-cancer, senility → other]`.

**`validateGlossary(data)`** reports a problem for: not an array; an entry missing/empty `term`; `variants` not an array of strings; empty `modernMeaning`; `category` not in `CONDITION_CATEGORIES`; `heritability` not one of the three values; any source field missing/empty, a non-integer `year`, or a `url` not in `ALLOWED_SOURCE_URLS`; a normalized key shared by two entries; an entry with category `infection` or `injury` whose heritability is not `not_a_family_risk`.

## Must-have entries (term → required variants, category, heritability)
| term | must include variants | category | heritability |
|---|---|---|---|
| consumption | phthisis; phthisis pulmonalis; pulmonary tuberculosis | infection | not_a_family_risk |
| la grippe | grippe; influenza | infection | not_a_family_risk |
| typhoid fever | typhoid; enteric fever | infection | not_a_family_risk |
| diphtheria | membranous croup | infection | not_a_family_risk |
| lockjaw | tetanus | infection | not_a_family_risk |
| cholera infantum | summer complaint | infection | not_a_family_risk |
| pneumonia | lung fever | infection | not_a_family_risk |
| scarlet fever | scarlatina | infection | not_a_family_risk |
| smallpox | variola | infection | not_a_family_risk |
| scrofula | king's evil | infection | not_a_family_risk |
| accident | accidental injury | injury | not_a_family_risk |
| drowning | — | injury | not_a_family_risk |
| apoplexy | apoplectic stroke | stroke | unclear |
| cerebral hemorrhage | cerebral haemorrhage | stroke | unclear |
| softening of the brain | cerebral softening | other | unclear |
| dropsy | hydrops; anasarca | other | unclear |
| bright's disease | — | kidney-disease | unclear |
| nephritis | chronic nephritis | kidney-disease | unclear |
| angina pectoris | — | coronary-heart-disease | may_run_in_families |
| coronary thrombosis | coronary occlusion; myocardial infarction; heart attack | coronary-heart-disease | may_run_in_families |
| carcinoma of colon | cancer of colon; cancer of bowels; carcinoma of sigmoid | colorectal-cancer | may_run_in_families |
| carcinoma of rectum | cancer of rectum | colorectal-cancer | may_run_in_families |
| carcinoma of breast | cancer of breast | breast-cancer | may_run_in_families |
| carcinoma of ovary | cancer of ovary | ovarian-cancer | may_run_in_families |
| carcinoma of corpus uteri | cancer of body of uterus; carcinoma of endometrium | endometrial-cancer | may_run_in_families |
| cancer of uterus | cancer of womb; carcinoma of uterus | other-cancer | unclear |
| carcinoma | cancer | other-cancer | unclear |
| diabetes mellitus | diabetes; sugar diabetes | diabetes | may_run_in_families |
| sudden heart failure | sudden cardiac death | sudden-cardiac-death | may_run_in_families |
| heart failure | cardiac failure; cardiac insufficiency | heart-failure | unclear |
| senility | old age; senile debility | other | unclear |

("cancer of uterus" stays `other-cancer` because in old records it may mean the cervix, not the womb lining; add a note saying so.)

## Acceptance (Claude runs)
1. Spec files present and shaped as in K1.
2. `npm run typecheck`, `npm test -- --run`, `npm run build`, `npm run validate:glossary` pass; `validate:glossary` fails on a deliberately broken copy of the data.
3. Claude's hidden suite passes (normalization examples, every must-have row and variant, fuzzy/unknown behaviour, text scanning, validator negatives, ≥ 80 entries, copy change).
4. Every entry citing a Dunglison edition: its term (or a variant) appears in the 1903 dictionary's full text.
5. Diff only in the paths listed in K6 (+ done marker).
