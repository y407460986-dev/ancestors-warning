---
inclusion: always
---

# Tech stack and conventions

- **Language:** TypeScript everywhere (strict mode). Node.js LTS.
- **Web app:** Vite + React + Tailwind CSS. Family tree rendering: our own pure layout in `src/core/tree/`, drawn with HTML and SVG (no chart library). Keep UI components thin; business logic lives in `src/core/`.
- **No backend.** The app is a static site. Nothing the user adds ever leaves their browser.
- **OCR in the browser:** the official PaddleOCR.js SDK (`@paddleocr/paddleocr-js`) on ONNX Runtime Web, running in a Web Worker.
  - Backend: always WASM (since Step 05b; WebGPU hung on a common Intel GPU and was slower). Threaded WASM needs COOP/COEP headers → set them in `vercel.json`.
  - Models are self-hosted under `public/models/` as plain `.tar` archives (`inference.onnx` + `inference.yml`; `.tar.gz` does not work). Start with PP-OCRv5 mobile detection + an English/Latin recognition model. The model choice is a config value so the eval harness can compare variants (mobile vs server, v5 vs v6).
  - OCR output is lines `{ poly, text, score }`. Field locating is our own pure TypeScript in `src/core/certificate/` (printed-label anchors + geometry), plus "draw a box to re-read" on a crop.
  - Show a progress indicator while models download (first visit) and while OCR runs.
- **Browser storage:** IndexedDB (Dexie). All family data is local. Provide JSON export/import.
- **Hosting:** Vercel (static).
- **Testing:** Vitest. Property-based tests with fast-check (or Kiro's correctness feature) for everything in `src/core/`.
- **OCR reference (dev only):** Python PaddleOCR (PP-OCRv6) through the `paddleocr` MCP server, used by the eval harness as a reference reader — never in the shipped app.
- **No LLM APIs in the shipped app.** (Kiro is our AI; the product itself is deterministic.)
- Prefer small, well-known dependencies. Every new dependency needs a one-line reason in the commit message.
- Commands: `npm run dev`, `npm test`, `npm run build`, `npm run validate:glossary`, `npm run eval`.
