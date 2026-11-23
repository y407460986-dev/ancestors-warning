# Ancestors' Warning — Project Brief

> Kiroween 2026 · Category: **Resurrection**
> One line: *The dead left us warnings. We help families read them.*

## 1. The problem (with evidence)

Many serious diseases run in families. Knowing your family history changes what your doctor recommends: for example, a parent diagnosed with colorectal cancer before 60 moves your first colonoscopy from age 45 to age 40. But this knowledge dies with the elders who carried it.

- 96.3% of Americans say family health history is important, but only 29.8% have actively collected it (CDC, 2004 survey, MMWR 53(44)). A 2014 survey found 37%.
- Up to 90% of people with familial hypercholesterolemia (about 1 in 250 people) are never diagnosed.
- When one person is diagnosed with a hereditary condition, relatives rarely follow up: in one 12-month study only 11.7% of patients had a relative enroll for cascade screening (PMC10356068).
- Existing tools exist but are not working for most people: the free CDC *My Family Health Portrait* has existed for ~20 years; an assessment chatbot (ItRunsInMyFamily) had only 38.9% of users finish (PMC10187455).
- The industry has tried and walked away: AncestryHealth was discontinued in 2021; 23andMe went bankrupt in 2025.

Why the existing tools fail: they assume **you already know** your family's history and are willing to fill in a form. Most people don't, and the relatives who knew are gone.

## 2. The dead technology we resurrect

1. **The family record page.** For generations, families wrote births, marriages, deaths — and causes of death — on the record pages of the family Bible and passed them down. That habit died in the 20th century.
2. **The old death certificate and its dead medical language.** Early-20th-century US death certificates record the cause of death, the duration of illness, *and the names of the deceased's father and mother*. But the causes are written in cursive, in a vocabulary nobody reads anymore: *dropsy* (fluid swelling, usually heart or kidney failure), *apoplexy* (stroke), *consumption* (tuberculosis — an infection, not a family risk).

Ancestors' Warning brings both back: it reads old certificates, translates the dead vocabulary, rebuilds the family tree from the parents' names on each certificate, and turns it into a modern family record page that every relative can keep.

## 3. Who it is for

- **Primary:** an adult (25–55) who wants to know "what runs in my family?" — often prompted by a diagnosis in the family, a doctor's question they couldn't answer, or a new baby.
- **Secondary:** family historians/genealogists who already hold scans of ancestors' certificates (Ancestry, FamilySearch, state archives).

## 4. What the user does (core flow)

1. **Upload** a photo or scan of an old death certificate (or add a relative by hand / by interviewing an elder).
2. **Read:** PaddleOCR reads the certificate **inside the user's browser** — the image never leaves their computer. The app suggests where each field is (by finding the printed labels on the form), shows the original image side by side with the extracted fields, highlights low-confidence lines, and lets the user draw a box around any field to re-read just that part. The user confirms or corrects every field.
3. **Translate:** each cause of death is looked up in our archaic-terms glossary → modern meaning, disease category, and heritability class (*may run in families* / *unclear* / *not a family risk: infection or injury*). Terms not in the glossary are shown as **"Unknown term — please check"**. Nothing is guessed.
4. **Link:** the father's and mother's names on the certificate create (or match) the parents in the family tree. The user confirms each link.
5. **Warn:** guideline rules scan the tree and produce **"Questions to ask your doctor"**, each with the guideline it comes from, the relatives that triggered it, and a certainty level.
6. **Keep:** a printable "Family Record Page" (old-style design) and a read-only share link for relatives.

## 5. Hard rules (non-negotiable)

- **No AI transcription.** Large language models must never read, transcribe, or fill in text from a document. Text comes only from OCR (PaddleOCR) and from the user. (LLMs hallucinate plausible words on degraded historical scans — see arXiv 2607.24077.)
- **No diagnosis.** The app never says "you have" / "you will get" / risk percentages. It only produces questions to bring to a doctor, each with a citation.
- **Every rule and every glossary entry has a source.**
- **Everything stays on the user's device:** family data lives in browser storage, and certificate images are read by OCR running in the browser. There is no server and no upload.
- Demo and tests use **public-domain historical certificates** or a **clearly labelled fictional family** — never real living people's records.

## 6. Scope

### Must have (MVP, by Dec 3)
- Certificate image → in-browser PaddleOCR → automatic field suggestions from the printed form labels → review/confirm screen with low-confidence lines highlighted and "draw a box to re-read".
- Archaic-terms glossary (start with ~80 well-sourced terms) with lookup that tolerates spelling variants.
- Family graph: people, biological parent links, relationship degree to "me", no cycles, JSON export/import.
- Rules engine with 6 rules (below) + "not a family risk" reassurance.
- Family tree view + "Questions to ask your doctor" list + printable Family Record Page.
- Eval: accuracy of PaddleOCR model variants (plus the Python PaddleOCR reference via MCP) on ~20 hand-labelled public-domain certificates.

### Nice to have (only if time remains)
- Guided "interview an elder" flow (typed answers; optional browser speech input).
- Read-only share link.
- Chinese UI.

### Out of scope
- Genetic test interpretation, risk percentages, any treatment advice, accounts/login, any server-side processing or storage.

## 7. Rules (v1) — each must cite its source; verify thresholds against the source before shipping

| ID | Trigger (summary) | Output: question to ask your doctor | Source to cite & verify |
|---|---|---|---|
| R1 Colorectal | One first-degree relative (FDR) with colorectal cancer or advanced adenoma diagnosed < 60, or ≥ 2 FDRs at any age | "Should my colonoscopy start at 40, or 10 years before the youngest diagnosis in my family?" | US Multi-Society Task Force on Colorectal Cancer, 2017 |
| R2 Lynch pattern | Amsterdam II "3-2-1": ≥ 3 relatives with Lynch-associated cancers (colorectal, endometrial, small bowel, ureter, renal pelvis), one an FDR of the other two, ≥ 2 successive generations, ≥ 1 diagnosed < 50 | "Should I talk to a genetic counselor about Lynch syndrome?" | Vasen et al., Gastroenterology 1999 (Amsterdam II) |
| R3 Breast/ovarian | Family pattern scored with a brief familial risk tool (e.g., Pedigree Assessment Tool) above its referral threshold | "Should I be referred for genetic counseling about BRCA?" | USPSTF 2019, BRCA-related cancer: risk assessment |
| R4 Early heart disease | FDR with coronary heart disease / heart attack: male < 55, female < 65 | "Should I get my cholesterol checked, and could familial hypercholesterolemia run in my family?" | 2018 AHA/ACC Blood Cholesterol Guideline (risk-enhancing factor) |
| R5 Sudden death | A relative died suddenly and unexpectedly < 50 | "Should my family be checked for inherited heart rhythm conditions?" | 2022 ESC Guidelines on ventricular arrhythmias and prevention of sudden cardiac death |
| R6 Type 2 diabetes | FDR with diabetes | "Should I be screened for diabetes?" | ADA Standards of Care (current year) |
| R0 Reassurance | Cause is an infection or injury (e.g., consumption/TB, typhoid, influenza, accident) | "This was an infection/injury — it is not usually a family risk." | Glossary source for the term |

Old records (roughly pre-1950) are less reliable: rules that use them must show a lower certainty and say why.

## 8. Architecture (proposal — refine in the specs)

- **Web app:** Vite + React + TypeScript + Tailwind CSS. Family tree drawing with our own pure layout (`src/core/tree`) rendered as HTML + SVG, so there is no chart dependency (decided in Step 07).
- **Storage:** IndexedDB in the browser (e.g., Dexie). Export/import as JSON.
- **No backend.** Static site on Vercel. Nothing the user adds leaves the browser.
- **OCR:** the official PaddleOCR.js SDK (`@paddleocr/paddleocr-js`, ONNX Runtime Web) in a Web Worker; WebGPU when available, else WASM (COOP/COEP headers in `vercel.json`). Self-hosted model archives in `public/models/`; start with PP-OCRv5 mobile detection + English/Latin recognition; the model is a config value so we can compare variants. Output: lines with polygon, text and score.
- **Field locating (our own code, no AI):** find the printed labels of the US Standard Certificate of Death (1910–1949 revisions) by fuzzy matching — FULL NAME · DATE OF DEATH · AGE · BIRTHPLACE · NAME OF FATHER · BIRTHPLACE OF FATHER · MAIDEN NAME OF MOTHER · BIRTHPLACE OF MOTHER · CAUSE OF DEATH · CONTRIBUTORY · DURATION — then take the handwritten lines to the right of / below each label inside its cell. If a label isn't found, the field stays empty and needs review. The user can draw a box around any field to re-read just that crop.
- **Core logic is pure TypeScript** (graph, glossary lookup, field locating, rules) so it can be tested in Node without a browser.
- **Tests:** Vitest + property-based tests (fast-check or Kiro's correctness feature).

## 9. Data model (draft)

- **Person:** id, name, sex, birth year (optional), death year (optional), birthplace, living?, conditions[], sources[]
- **ParentLink:** parentId → childId (biological). No person may become their own ancestor.
- **Condition:** original text (e.g., "dropsy"), modern term, category, heritability class, age at diagnosis/death, certainty (confirmed / probable / possible), sourceId
- **Source:** type (certificate / interview / manual), image reference (local), extracted fields with confidence, user-confirmed values
- **Relationship degree** to the "me" person: first (parents, siblings, children), second (grandparents, aunts/uncles, grandchildren, half-siblings), third (great-grandparents, first cousins).

## 10. Evaluation plan

- Collect ~20 public-domain death certificates (Missouri State Archives, Wikimedia Commons), mixed decades (1910s–1960s) and handwriting quality. Hand-label the key fields in `kickoff/eval-labels-template.csv`.
- Run our exact pipeline (same models + field locator, in Node via onnxruntime-node) with several model variants (e.g. PP-OCRv5 mobile vs server, PP-OCRv6 if an ONNX export is available), and the Python PaddleOCR PP-OCRv6 reference through its official MCP server inside Kiro.
- Report field-level exact-match and character accuracy for: name, cause of death, contributory cause, father's name, mother's maiden name. Report how many errors were caught by the confirm screen.
- Put the numbers in the README and the submission write-up.

## 11. Demo plan (video < 3 minutes)

A **fictional** four-generation family (clearly labelled), with synthetic certificates rendered in the style of 1920s–1960s forms:
- Great-grandfather, d. 1923, "dropsy" → heart/kidney failure, *may run in families*.
- Great-grandmother, d. 1931, "consumption" → tuberculosis, *not a family risk* (R0 reassurance).
- Grandfather, d. 1968 at 52, "carcinoma of colon"; his sister, d. 1971 at 47, "cancer of uterus"; father (living) diagnosed with colon cancer at 49 → **R1** and **R2 (Lynch pattern)** fire.
- An uncle, d. 1979 at 34, "sudden heart failure" → **R5**.
Plus one real public-domain certificate to show PaddleOCR reading genuine 1910s handwriting — offline, in the browser (we can even switch Wi-Fi off on camera).

## 12. How we use Kiro (for the "Technological Implementation" score)

- **Steering:** product, tech, structure, medical-safety, privacy, visual-style.
- **Specs** (requirements-first, EARS acceptance criteria so Kiro can extract correctness properties): family-graph, risk-rules, archaic-glossary, certificate-reader, review-and-link, tree-and-record-page, eval-harness, (stretch) elder-interview.
- **Property-based tests:** relationship degree is symmetric; no cycles can be created; adding an affected relative never removes a warning; age thresholds behave at the boundary; every glossary term maps to a modern term + heritability class; export → import round-trips exactly; generated text never contains diagnostic phrases.
- **Hooks:** run core tests on save; medical-language review of UI text; glossary schema + source check; citation check on rules; repo hygiene (`.kiro` not ignored, LICENSE present).
- **MCP:** PaddleOCR (official `paddleocr-mcp`) as the Python reference reader in the eval, so Kiro can compare it with our in-browser pipeline.

## 13. Sources

- CDC family history survey (2004): https://www.cdc.gov/mmWR/preview/mmwrhtml/mm5344a5.htm
- University of Utah (2014 survey summary): https://healthcare.utah.edu/healthfeed/postings/2015/05/050815_family-health-histories.php
- FH undiagnosed: https://ambrygen.com/patient/blog/245/finding-the-missing-link-of-heart-disease-in-families-familial-hypercholesterolemia-fh
- Cascade screening uptake 11.7%: https://pmc.ncbi.nlm.nih.gov/articles/PMC10356068
- ItRunsInMyFamily completion 38.9%: https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10187455/
- CDC hereditary colorectal cancer algorithm: https://www.cdc.gov/colorectal-cancer-hereditary/php/algorithm/index.html
- AncestryHealth discontinued (2021): https://www.infobae.com/en/2021/01/14/ancestry-pulling-health-dna-test-just-over-a-year-after-launch
- 23andMe acquisition after bankruptcy: https://www.mobihealthnews.com/news/anne-wojcicki-will-acquire-23andme-305m-following-bankruptcy
- Archaic causes of death: https://www.genealogyexplained.com/blog/10-diseases-on-death-certificates-that-dont-exist-anymore-and-what-they-really-were/
- VLM hallucination on historical documents: https://arxiv.org/pdf/2607.24077
- PaddleOCR.js browser SDK: https://www.paddleocr.ai/latest/en/version3.x/inference_deployment/cross_platform/browser.html
- PP-OCRv6: https://www.paddleocr.ai/latest/en/version3.x/algorithm/PP-OCRv6/PP-OCRv6.html
- PaddleOCR MCP server: https://www.paddleocr.ai/latest/en/version3.x/integrations/mcp_server.html
