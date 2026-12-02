# Devpost submission text

Copy each section into the matching field of the Kiroween 2026 submission form.

## Project name

Ancestors' Warning

## Elevator pitch (under 200 characters)

Old death certificates hold your family's health history in dead handwriting and dead words. Read them in your browser and get the questions to ask your doctor.

## Categories

Resurrection (main). Also entered: Costume Contest.

## Links

- Try it: https://ancestors-warning.vercel.app
- Code: https://github.com/y407460986-dev/ancestors-warning
- Video: (the YouTube URL)

## About the project

### Inspiration

Almost everyone agrees family health history matters; few people ever write it down (96 % vs about 30 % in a CDC survey). And when a hereditary condition is found, relatives rarely follow up: in one study only 11.7 % of patients had a relative come in for screening.

Yet many families already hold the record. Early 20th-century US death certificates give the cause of death and the names of both parents. They sit in archives and shoeboxes, handwritten in cursive, in a medical language nobody reads any more: *dropsy*, *apoplexy*, *consumption*. Families once kept these deaths on the record page of the family Bible. We wanted to bring that page back, and make the dead words speak again.

### What it does

- **Reads an old death certificate in your browser.** PaddleOCR (PP-OCRv5) runs in a Web Worker through PaddleOCR.js and ONNX Runtime Web. The app finds the printed labels on the form and suggests each detail beside its box on the picture. You check each one, draw a box round the right words to read them again, or type them.
- **Translates the dead words.** A glossary of 135 archaic causes of death, each with a source, gives the modern meaning and whether the illness may run in families, is unclear, or is not a family risk (an infection or an injury). Unknown terms are shown as unknown, never guessed.
- **Rebuilds the family.** The parents' names on each certificate become the parents in your tree.
- **Warns, without diagnosing.** Seven rules, each citing a guideline (WHO, US Multi-Society Task Force, Amsterdam II, USPSTF, AHA/ACC, ESC, ADA), turn the family into questions to ask your doctor, each naming the relatives behind it. Consumption gets a reassurance: tuberculosis is an infection, not a family risk.
- **Keeps it in the family.** A family tree, a printable Family Record Page, questions to ask your elders while they can still answer, and letters to living relatives who share a risk.
- **Nothing leaves your device.** No server, no account, no analytics; the Content Security Policy stops the page sending data anywhere else. No language model reads or writes anything.

The costume is a haunted archive lit by one candle: your pointer. A real 1912 certificate lies on a dark desk under raking light (WebGL 2, the paper's relief baked once, then lit every frame); after a read, each word rises off the paper and flies into its place in the form; threads run down the family tree from the ancestors to you; portraits are old photographic plates in velvet cases. Every effect has a plain fallback for daylight, reduced motion, no WebGL and print.

### How we built it

Spec-driven development in Kiro. Each feature was a Kiro spec (requirements in EARS, a design with correctness properties, tasks); steering files held the product, tech, structure, medical-safety, privacy and visual-style rules; Kiro wrote the code for Steps 01–12. Before each step, we wrote an acceptance contract (interfaces and checks, in `kickoff/acceptance/`) and gave Kiro the prompt; after it, the step was checked against hidden acceptance tests, in a real browser, and with a code review.

- React 19, TypeScript, Vite, Tailwind, Dexie (IndexedDB), PaddleOCR.js + ONNX Runtime Web, WebGL 2, the View Transitions API; a static site on Vercel with cross-origin isolation headers.
- A pure, deterministic core (`src/core/`: family graph, rules, glossary, certificate reading, family record, tree layout, insights) with property-based tests (fast-check). 1,227 tests.
- Seven Kiro hooks: typecheck and core tests when the agent stops, repository hygiene, a medical-safety review and banned-phrase tests when interface text is saved, a glossary check, a citation review when a rule changes, and a guard on protected paths.

### Challenges we ran into

- **Old handwriting.** General OCR on 100-year-old cursive is hard. We hand-checked 20 public-domain certificates and tuned the field-locating rules against them; the reader now finds 103 of 225 handwritten answers (46 %) at least half right, and flags most of its wrong ones for checking (50 of 69). So the reader is a draft, with every detail beside its box, never the record.
- **WebGL that does not cost the first paint.** The first version of the desk froze the page for over a second on our laptop's Intel HD 5500; decoding off the main thread, compiling shaders in parallel and baking the relief at half size, a step a frame, brought the longest task under 100 ms.
- **Saying nothing that sounds like a diagnosis.** Every sentence the app generates is checked by tests and by a Kiro hook for phrases such as "you have" or "you will get".

### Accomplishments that we're proud of

- It reads a real 1912 certificate privately, in a browser, with nothing sent anywhere.
- Every question it asks has a citation and names the relatives behind it; reassurance is a first-class answer.
- A haunting interface that still works for screen readers, reduced motion, daylight and print.

### What we learned

Specs and steering kept a large AI-written codebase consistent across thirteen steps; hidden acceptance tests and real-browser measurements caught what unit tests could not (frame drops, layout shifts, a lost context, a read pushed out by a button on another page).

### What's next

Better handwriting recognition (a model fine-tuned on old certificates), more certificate layouts (other states, other countries), and a way to share a read-only family record with relatives.

## How Kiro was used (write-up)

- **Specs:** 12 specs in `.kiro/specs/` (family graph, risk rules, archaic glossary, certificate reader, family record, tree and record page, family insights, Kiro hooks, motion, haunting, ease, reading room), each with EARS requirements, a design with correctness properties, and tasks. Kiro implemented Steps 01–12 from them.
- **Steering:** `.kiro/steering/` (product, tech, structure, medical safety, privacy, visual style) kept every step inside the hard rules: no diagnosis, no data leaving the device, no language model reading text, cited sources only.
- **Hooks:** seven in `.kiro/hooks/`, on Stop, PostFileSave and PreToolUse (see above). They check interface text for diagnostic wording as it is saved and keep the repository requirements (tracked `.kiro`, licence, headers) true at every step.
- **Property-based testing:** correctness properties from the specs became fast-check tests in the core.
- **MCP:** the official PaddleOCR MCP server (PP-OCRv6) is configured in `.kiro/settings/mcp.json` as a reference reader for comparing models during development (off by default).
- **Honest note on authorship:** acceptance contracts, hidden tests and verification were done with Claude Code (Anthropic). Kiro wrote Steps 01–12. When Kiro stopped working during Step 12b, Claude Code finished Step 12b's review fixes, built Step 13 (the reading room) from its Kiro spec, and wrote the accuracy evaluation (`npm run eval`). Each step's result is recorded in `kickoff/acceptance/*.result.md`.

## Built with

kiro, react, typescript, vite, tailwindcss, paddleocr, onnxruntime-web, webgl, indexeddb, dexie, vitest, fast-check, vercel
