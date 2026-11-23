# Spec prompts — paste these into Kiro, one spec at a time

How to use (中文说明): 在 Kiro 左侧面板 **Specs** 点 **+**（或在聊天框选 **Spec**）→ 选 **Feature** → 选 **Requirements-First** → 把下面对应的英文整段粘贴进去。Kiro 会依次生成 requirements.md → design.md → tasks.md，每一步你都可以点 **Review** 提意见，满意了再进入下一步。**按顺序做**：前面的是后面的地基。

Every prompt below assumes the steering files are loaded. Each asks for EARS-style acceptance criteria so Kiro can extract correctness properties for property-based tests.

---

## Spec 1 — family-graph  (Day 3–4)

```
Create a feature spec "family-graph" for src/core/graph (pure TypeScript, no React or browser APIs).

People have: id, name, sex, optional birth year, optional death year, birthplace, living flag, conditions[], sources[]. Biological parent links go parent → child. One person is marked as "me".

Requirements (write acceptance criteria in EARS form, e.g. "WHEN … THE SYSTEM SHALL …"):
- Add/update/remove people and parent links; a child has at most two biological parents.
- Reject any link that would make a person their own ancestor (no cycles).
- Compute the relationship degree between "me" and anyone: first degree (parents, full siblings, children), second (grandparents, aunts/uncles, half-siblings, grandchildren), third (great-grandparents, first cousins), else "distant/unknown". Degree must be symmetric.
- Export the whole family to JSON and import it back with no loss.
- Suggest possible duplicates when two people share a normalized name and birth year (±2) and birthplace; never merge without user confirmation.

In design.md, list correctness properties we will test with property-based tests: degree symmetry, cycle prevention under any sequence of operations, export→import round-trip equality, removing a person removes all their links.
```

## Spec 2 — risk-rules  (Day 4–5)

```
Create a feature spec "risk-rules" for src/core/rules, using #[[file:kickoff/project-brief.md]] section 7 (rules R0–R6) and #medical-safety.md.

Each rule is a pure function (family graph + "me") → zero or more Findings. A Finding has: ruleId, question for the doctor (plain words), triggering relatives with their relationship degree, certainty (high/medium/low) with a reason, and a citation object {title, organization, year, url, section}.

Requirements in EARS form, including:
- Age thresholds exactly as the cited sources state (flag any threshold you could not verify).
- Records dated before 1950 lower certainty and the reason says so.
- R0 reassurance for infections/injuries.
- Output text never contains diagnostic phrases listed in medical-safety.md.

In design.md, list correctness properties: monotonicity (adding an affected relative never removes an existing finding), threshold boundary behaviour (e.g. 59 vs 60), every finding has a non-empty citation and at least one triggering relative, no banned phrases in any generated text for randomly generated families.
```

## Spec 3 — archaic-glossary  (Day 5)

```
Create a feature spec "archaic-glossary": src/data/archaic-terms.json + src/core/glossary lookup.

Entry fields: term, variants[] (spellings/abbreviations, e.g. "apoplexy", "apoplectic"), modernMeaning[], category (cancer, heart, stroke, kidney, lung, infection, injury, birth/infancy, old age, other), heritability (may_run_in_families | unclear | not_a_family_risk), source {title, author, year, url}, notes.

Requirements (EARS): lookup is case-insensitive and tolerant of punctuation, common OCR confusions and abbreviations (e.g. "ca." for carcinoma); returns "unknown" when no entry matches — never a guess; a validation script (npm run validate:glossary) fails if any entry lacks a source, a modernMeaning, or a heritability class. Seed ~80 terms from public-domain historical medical dictionaries and reputable genealogy references, each with its source.

Correctness properties: every variant resolves to its entry; lookup of any string not in the glossary returns "unknown"; normalization is idempotent.
```

## Spec 4 — certificate-reader  (Day 6–7)

```
Create a feature spec "certificate-reader" (src/ocr + src/core/certificate).

Flow: the user picks a JPG/PNG (or one PDF page) of an old US death certificate. Everything runs in the browser — no upload. A Web Worker runs the official PaddleOCR.js SDK (@paddleocr/paddleocr-js on ONNX Runtime Web, backend "auto": WebGPU when available, else WASM). Models are self-hosted under public/models/ as plain .tar archives; start with PP-OCRv5 mobile detection + an English/Latin recognition model, and make the model choice a config value so the eval harness can compare variants. OCR returns lines {poly, text, score}.

Field locating (src/core/certificate, pure TypeScript, no AI): fuzzy-match the printed labels of the US Standard Certificate of Death (1910–1949 revisions) — FULL NAME, DATE OF DEATH, AGE, BIRTHPLACE, NAME OF FATHER, BIRTHPLACE OF FATHER, MAIDEN NAME OF MOTHER, BIRTHPLACE OF MOTHER, CAUSE OF DEATH, CONTRIBUTORY, DURATION — then take the value lines to the right of / below each label inside its cell, using geometry. Output CertificateFields, each {value, score, region, needsReview, source: "auto" | "user-box" | "typed"}.

Re-read: the user can draw a box on the image for any field; only that crop is recognized again and only that field changes.

Requirements (EARS): no network request ever carries the image; show progress while models download (first visit) and while OCR runs; any field with score below a configurable threshold (start at 0.85) or with no value is needsReview; when a label cannot be found the field stays empty and needsReview — never guessed; NO language model reads or fills any field; vercel.json sets the COOP/COEP headers needed for threaded WASM/WebGPU.

Correctness properties for the pure mapper: output always contains every field (empty allowed); needsReview is true iff score < threshold or value empty; regions stay within the image bounds; label matching is case-insensitive and tolerates a few OCR character errors; re-reading a region changes exactly one field.
```

## Spec 5 — review-and-link  (Day 7–8)

```
Create a feature spec "review-and-link": the certificate review screen and linking into the family graph.

Screen: original image on the left with each field's region outlined (dashed for low-confidence lines) and a "draw a box to re-read" tool; fields on the right; user confirms or edits each field; cause-of-death fields show the glossary result (modern meaning, category, heritability, source) or "Unknown term — please check". On save: create/update the deceased person, create parents from father's/mother's names (or suggest matches with existing people), record a Condition with certainty and the Source.

Requirements in EARS form; follow #visual-style.md and #medical-safety.md. Fully keyboard-accessible.
```

## Spec 6 — tree-and-record-page  (Day 8–9)

```
Create a feature spec "tree-and-record-page": family tree view (own pure layout in src/core/tree, HTML + SVG), the "Questions to ask your doctor" panel (findings from risk-rules with citations and triggering relatives highlighted in the tree), a printable Family Record Page (old family-register design, print CSS), and JSON export / delete-everything buttons. Follow #visual-style.md, #medical-safety.md, #privacy.md.
```

## Spec 7 — eval-harness  (Day 2 data, Day 9–10 code)

```
Create a feature spec "eval-harness" under eval/.

Input: eval/labels.csv (hand-labelled ground truth for ~20 public-domain certificates) and the image files. For each image, run our exact pipeline in Node (onnxruntime-node, same field locator) with each model variant we want to compare (e.g. PP-OCRv5 mobile, PP-OCRv5 server, PP-OCRv6 if an ONNX export is available), and also read it with the Python PaddleOCR PP-OCRv6 reference via the "paddleocr" MCP server (apply the same field locator to its lines).

Output eval/results.md: per-field exact match and character error rate for name, cause of death, contributory cause, father's name, mother's maiden name; a model-vs-model table; how many wrong fields were flagged needsReview (i.e. would be caught by the review screen); and average seconds per page on an ordinary laptop CPU.
```

## (Stretch) Spec 8 — elder-interview

```
Create a feature spec "elder-interview": a guided, gentle question flow to record a living or deceased relative's health history from an elder's memory (typed answers; optional browser speech-to-text). Questions are fixed and written by us (no AI-generated questions). Each answer becomes a Condition with certainty "possible" unless confirmed by a document.
```
