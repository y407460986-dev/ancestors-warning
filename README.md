# Ancestors' Warning

**The dead left us warnings. We help families read them.**

Old death certificates and elders' memories become a family health record and a list of questions to ask your doctor. The certificate is read inside your browser; nothing you add leaves your device. This is not medical advice: the app never diagnoses, it tells you what to ask.

**Try it:** https://ancestors-warning.vercel.app (desktop Chrome or Edge works best; the first certificate read downloads the reading models, about 50 MB, once).

Built for [Kiroween 2026](https://kiroween.devpost.com) with [Kiro](https://kiro.dev), in the **Resurrection** category (and entered in the Costume Contest).

## Why

- 96 % of Americans say family health history matters, but only about 30 % have ever collected it ([CDC, MMWR 53(44)](https://www.cdc.gov/mmWR/preview/mmwrhtml/mm5344a5.htm)).
- When one person is diagnosed with a hereditary condition, relatives rarely follow: in one study only 11.7 % of patients had a relative come in for screening ([PMC10356068](https://pmc.ncbi.nlm.nih.gov/articles/PMC10356068)).
- The record already exists for many families: early 20th-century death certificates give the cause of death **and the names of both parents**. But they are handwritten, in a medical language nobody reads any more: *dropsy*, *apoplexy*, *consumption*.

## What it resurrects

Two dead things: the **family record page** that families once kept in the family Bible, and the **dead medical vocabulary** of old certificates.

## What it does

1. **Read a certificate.** PaddleOCR (PP-OCRv5, through PaddleOCR.js and ONNX Runtime Web) reads the scan in a Web Worker in your browser. The app finds the printed labels on the form and suggests each detail beside its box on the picture. You check each detail and correct it: draw a box round the right words to read them again, or type them.
2. **Translate the dead words.** Each cause of death is looked up in a glossary of 135 archaic terms with sources: modern meaning, illness group, and whether it *may run in families*, is *unclear*, or is *not a family risk* (an infection or an injury). An unknown term is shown as unknown, never guessed.
3. **Rebuild the family.** The father's and mother's names on the certificate become (or replace) the parents in your family; you confirm the links before anything is saved.
4. **Warn.** Seven rules, each citing its guideline, look at the whole family and produce **questions for your doctor**: R0 reassurance for infections and injuries (WHO), R1 colorectal cancer screening (US Multi-Society Task Force), R2 the Lynch syndrome pattern (Amsterdam II), R3 breast and ovarian cancer (Pedigree Assessment Tool, USPSTF), R4 early heart disease (AHA/ACC), R5 sudden death before 50 (ESC), R6 diabetes (ADA). Every question names the relatives behind it and how sure the record is.
5. **Keep and share.** A family tree, a printable Family Record Page, questions to ask your elders, and letters to living relatives who share the same risk.

The look is a haunted archive lit by one candle (your pointer): a 1912 certificate on a dark desk under raking light (WebGL 2), words that rise from the paper into the form, threads that run down the tree to you, and ancestors' portraits as old photographic plates. Every effect has a plain fallback: daylight, reduced motion, no WebGL, and print.

## Privacy and safety

- No server, no account, no analytics. The scan, the OCR and the family record stay in the browser (IndexedDB). The site's Content Security Policy (`connect-src 'self'`) stops the page from sending data to any other host.
- No language model reads or writes anything in the shipped app. Reading is OCR plus fixed rules; meanings come from the glossary; questions come from cited rules.
- The words "you have" or "you will get" never appear: a hook and tests block diagnostic phrases in the interface text.

## How well it reads

Measured with `npm run eval` on 20 public-domain death certificates from 1906–1955 (`eval/certificates/`), against what a person reads on each page (`eval/truth.json`). Full table: [`eval/RESULTS.md`](eval/RESULTS.md).

| handwritten answers | found | wrong | missed | wrong, but marked "check this" |
|---|---|---|---|---|
| 225 | 103 (46 %) | 69 (31 %) | 53 (24 %) | 50 of 69 |

Old cursive is hard for a general OCR model that runs on a laptop's CPU. So the reader is a first draft, never the record: a person confirms every detail, with the box on the picture beside it.

## How it was built with Kiro

Every feature started as a **Kiro spec** (`.kiro/specs/`): requirements in EARS, a design with correctness properties, and tasks. Kiro wrote the code for Steps 01–12 from those specs.

- **Steering** (`.kiro/steering/`): product, tech, structure, medical safety, privacy, visual style.
- **12 specs:** family graph, risk rules, archaic glossary, certificate reader, family record, tree and record page, family insights, Kiro hooks, motion, haunting, ease, reading room.
- **Property-based tests** (fast-check) for the pure core: relationship degrees are symmetric, no cycles, export and import round-trip exactly, adding an affected relative never removes a warning, every glossary term has a meaning and a heritability, no diagnostic phrases in generated text. 1,227 tests in all.
- **7 agent hooks** (`.kiro/hooks/`): typecheck and core tests when the agent stops; repository hygiene (`.kiro` tracked, licence, no secrets, the security headers); a medical-safety review and banned-phrase tests when interface text is saved; a glossary check; a citation review when a rule is saved; and a guard that stops the agent writing to protected paths.
- **MCP:** the official PaddleOCR MCP server (PP-OCRv6) is configured in `.kiro/settings/mcp.json` as a reference reader for comparing models during development (off by default).

**Who did what.** The author planned the product and wrote each step's acceptance contract (`kickoff/acceptance/`) with Claude Code (Anthropic), which also checked each step Kiro delivered: hidden acceptance tests, measurements in a real browser, and code reviews. Kiro wrote Steps 01–12. Kiro stopped working during Step 12b, so **Claude Code finished Step 12b** (its review fixes), **built Step 13**, the reading room, from its Kiro spec, and wrote the accuracy evaluation. Each step's result, with what was checked, is in `kickoff/acceptance/*.result.md`.

## Run it

Requires Node.js 24 (LTS) and npm.

```sh
npm install
npm run dev     # start the dev server (downloads the OCR models once)
npm test        # run the tests (add -- --run for a single pass)
```

Other commands: `npm run typecheck`, `npm run build`, `npm run validate:glossary`, `npm run check:repo`, `npm run eval`.

## Credits

- Certificates: Wikimedia Commons, public domain (`eval/certificates/SOURCES.md`).
- OCR: [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) (Apache 2.0) through PaddleOCR.js and ONNX Runtime Web.
- Font: IM Fell English by Igino Marini (SIL Open Font License), `public/fonts/im-fell-english/`.
- The example family in the app is fictional.

## License

MIT. See [LICENSE](LICENSE).
