# Step 05 — certificate-reader: acceptance result

- Built by: Kiro (spec workflow), finished 2026-11-20 12:14 (Beijing time)
- Verified by: Claude. Steps:
  - read the diff and the spec files;
  - ran Kiro's tests, then two independent hidden acceptance suites;
  - compared `locateFields` with Claude's own reference implementation on 4000 random forms;
  - downloaded the default models again and compared hashes;
  - ran a real-browser check against `npm run build && npm run preview`, including a check with the contract's strict CSP.
- **Result: ACCEPTED.**
  - The code meets the contract.
  - Accuracy on real scans is poor, mostly because of contract issues found here (see "Real-scan findings"). It must be tuned before the demo.

## Contract checks

| Check | Result |
|---|---|
| K1 spec files | PASS — `.kiro/specs/certificate-reader/`: requirements.md (10 requirements, EARS), design.md (architecture, algorithms, Correctness Properties P1–P7, deviations, browser-check record), tasks.md (all tasks checked) |
| K2 pure core | PASS — `src/core/certificate/` has no React, DOM, `fetch`, `window`, `document` or SDK import; split into `types`, `phrases`, `tokens`, `labels`, `geometry`, `locate`, `edit`, `parse` |
| K3 property tests | PASS — `certificate.property.test.ts`, P1–P6 plus P7 (edits and crops) |
| K4 unit tests | PASS — one test file per module, layouts copied from the 1910s US standard, 1911 Pennsylvania and 1947 Pennsylvania forms; `copy.test.ts` checks `BANNED_PHRASES`; `MODULE_NAME` kept |
| K5 dependencies | PASS — only new dependency `@paddleocr/paddleocr-js` `0.4.2` (exact). An npm `overrides` entry pins its own `onnxruntime-web` to 1.24.3 (D2, verified) |
| K6 scope | PASS — only allowed paths changed; steering, kickoff, graph, rules, glossary, data, `public/samples`, `eval`, `main.tsx` untouched |
| K7 commands | PASS — typecheck; `npm test -- --run` (34 files, 546 tests); build; validate:glossary (135 entries) |
| O1 worker mode | PASS — `worker: true`, `backend: 'auto'` first (see D4) |
| O2 same origin | PASS — `/models/`, `/ort/` (only the JSEP `.mjs`/`.wasm` the worker names, D3), `/samples/`; no CDN |
| O3 registry | PASS — 4 variants, 7 archives, default `pp-ocrv5-mobile-en`, no imports in `models.ts` |
| O4 fetch script | PASS — runs from `predev`/`prebuild`, skips valid files ("already here and checked"); `.tar`, `.part` and `public/ort/` are gitignored, `.gitkeep` kept |
| O5 browser check of files | PASS — streamed download with byte progress, size check, `crypto.subtle` SHA-256, no fallback |
| O6 adapter | PASS — `toOcrLines` |
| O7 box re-read | PASS — `cropRect` → same engine → `applyBoxReading` |
| O8 CSP | PASS with explained deviation D1 (`'unsafe-eval'`); `connect-src 'self' blob: data:` exactly as written; preview sends the same headers as `vercel.json` |
| U1–U10 screen | PASS — see browser check |

## Independent checks

| Check | Result |
|---|---|
| Hidden suites | PASS — 81/81: certificate core 71 (main synthetic form, every rule, two-line labels, 1911 cell layout, 1947 numbered form with the cause chain, long cause stopping at a gap, shuffle/translate/scale/never-invent properties, re-read, typing, parsers); OCR layer 10 (registry, sizes, URLs, hash format, `toOcrLines`, copy) |
| Differential test | PASS — Kiro's `locateFields` and `orderLines` give exactly the same output as Claude's reference on 4000 / 2000 random forms (label words, OCR-damaged labels, two-line splits, item numbers, scores, all positions). The parsers agree on every year and age. Kiro also returns a month alone (`"Nov."` → `{ month: 11 }`), which the contract allows |
| Model hashes | PASS — `PP-OCRv5_mobile_det` and `en_PP-OCRv5_mobile_rec` downloaded again from bcebos: sizes and SHA-256 equal the registry and the files in `public/models/` |
| D1 `'unsafe-eval'` | CONFIRMED NEEDED — the worker bundle contains `new Function` (OpenCV.js embind). A preview with the contract's CSP exactly as written fails at start with *EvalError … 'unsafe-eval' is not an allowed source of script* and shows "The reader could not start in this browser… Try again" |
| D2 ORT 1.24.3 override | CONFIRMED — the SDK's worker bundle says `ONNX Runtime Web v1.24.3` and loads `ort-wasm-simd-threaded.jsep.{mjs,wasm}`; `node_modules/onnxruntime-web` is 1.24.3 |
| Network and code scan | PASS — only 3 `fetch` calls, all same-origin (`/models/`, `/samples/`); no `innerHTML`/`eval`; the sample source links use `rel="noopener noreferrer"` |

## Browser check (Chrome 156, `npm run preview`)

| Check | Result |
|---|---|
| `crossOriginIsolated` | `true`; COOP `same-origin`, COEP `require-corp`, CSP as in `vercel.json` |
| Requests | all to `localhost:4173`: `/`, `/assets/*`, `/samples/*`, `/models/*.tar`, the worker asset, `blob:` |
| Sample read end to end (1911 Walker) | download → "Starting the reader…" → "Reading the certificate…" → 12 fields, 56 boxes on the image (52 dashed), alt text set, "8 answers need checking" |
| WebGPU (D4) | **Reproduced Kiro's problem**: the GPU hung (`DXGI_ERROR_DEVICE_HUNG`, device lost), the engine waited the full 120 s, then read again on WebAssembly (about 40 s). Total ≈ 2 min 40 s on first use |
| Draw a box to re-read | works; the box is drawn where the pointer was dragged and the field becomes "Re-read from your box" |
| Esc while drawing | cancels drawing, field unchanged |
| Typing | value kept with spaces, "Typed by you", "Please check" removed, count of answers to check goes down |
| Glossary notes | "Carcinoma of rectum, dropsy" → both terms with modern meaning, source and year; "Xyzzy fever of the plover" → "We don't know this term. We never guess…"; both end with "This is not medical advice." |
| 375 px | no horizontal scroll; no control smaller than 44 px; image and fields stacked |

## Real-scan findings (1911 Walker sample, WASM)

The OCR lines of this run are saved for tuning, outside the repo.

| Field | Read | Why |
|---|---|---|
| Full name | empty | OCR put the printed "FULL NAME." and the handwritten name in one box and only recognised the printed words |
| Sex | `Mal` | correct position; OCR dropped the final "e" |
| Date of birth | `that I last saw h .alive on` | C3: the right-column line starts at x = 1665, 4 px left of the left-most marker line (`DATE OF DEATH`, x = 1669), so the column edge does not stop it |
| Father's name | `Unpnomn Guyf.Igsition.. by.p.r2n.noo..t` | "Unknown" read correctly as a position, then C3 again: right-column handwriting (x = 1648–1668) is left of the column edge |
| Cause of death | empty | C2: the printed label starts at x = 1739 but the handwritten cause lines start at x = 1648–1668, more than h to the left |
| Contributory | `450` | a large number written in the right column |

Handwriting recognition by `en_PP-OCRv5_mobile_rec` is weak on cursive. A box drawn around "Jachonah Walker" read as `Gaehona.k...Laler`. Typing remains the reliable fix for the user.

## Deviations (accepted)

- D1 `'unsafe-eval'` — needed, see above.
- D2 ORT 1.24.3 override — needed, see above.
- D3 only the JSEP runtime pair copied (25 MB instead of 81 MB) — fine.
- D4 WebGPU → WASM fallback after a failure, an empty result or 120 s — works, but too slow when the GPU hangs. **Decision for the next step:** use `backend: 'wasm'` outright. On both test runs WASM was faster (27–40 s) and never failed. That needs a contract change to O1.

## Contract issues to fix in the next contract (all confirmed)

- **C1** One-word stop labels (`COLOR`) match handwritten words by the 1-edit rule ("colon" → cause cut to "Carcinoma of"). Use exact match for one-word stop labels.
- **C2** Below-row left margin of h is too small on real scans. Allow handwriting that starts further left, measured on the real certificates.
- **C3** The medical-half edge is the exact left edge of OCR lines. It needs a tolerance, and a handwritten line that starts just left of the edge but lies mostly in the right column must count as right column.
- **New** A label line that also contains the value (OCR merged them, as with "FULL NAME.") gives an empty field. Nothing to read there, so no fix in the locator; the user re-reads or types.

## Small items for later

- The 12 "Draw a box to re-read" buttons share one accessible name. They should say which field (for example "Draw a box to re-read: Full name").
- design.md says model downloads use `cache: 'force-cache'`; the code uses `'no-cache'` (revalidate), which is the better choice. Fix the doc.
- Deployment: `prebuild` downloads the models from bcebos during the Vercel build. Check that this works on Vercel, or commit nothing and cache it, in the deploy step.
