# Step 05b — reader tuning on real scans: acceptance result

- Built by: Kiro (spec workflow, existing spec `.kiro/specs/certificate-reader/`), finished 2026-11-20 15:49 (Beijing time).
- Verified by: Claude. Steps:
  - read the diff and the spec files;
  - ran the four project commands;
  - ran three hidden acceptance suites, including an exact comparison on all 20 real OCR fixtures;
  - compared `locateFields` with Claude's reference implementation on 4000 random forms;
  - read the Kane sample in a real browser with `npm run preview`, and the Burke sample with `npm run dev`.
- **Result: ACCEPTED.**
  - The code follows the 05b rules exactly. On the 20 real fixtures it gives the same text, line indexes and labels as Claude's reference for every field.
  - So the measured accuracy carries over unchanged: 106 of 225 answers found (Step 05: 40), and 43 fields with text from the wrong place (Step 05: 77).

## Contract checks

| Check | Result |
|---|---|
| K1 spec | PASS — the existing spec was updated, not a new one. requirements.md: Requirements 2–4 and 7.1 replaced (old text kept in a history section), new 1.6, 10.12–10.14 and Requirement 11 (EARS). design.md: section "Revision 05b" (why, phrase lists, rules 1–15 table, engine, screen, contract issues C4–C13, browser check), D4 closed, `cache` wording fixed to `'no-cache'`, Step 05 algorithm sections marked as replaced, P8 added. tasks.md: new group "05b" (tasks 10–16), all checked |
| K2 pure core | PASS — no DOM or SDK import in `src/core/certificate/`; `NUMBERED_NAME_LABEL = 'NAME'` exported from `index.ts`. No fixture names or fixture-specific code in the core |
| K3 properties | PASS — P1–P7 still pass; P8 (sideways lines inserted anywhere change no text) added in `certificate.property.test.ts` |
| K4 unit tests | PASS — one `describe` per rule in `tokens.test.ts` (1–5), `labels.test.ts` (6–11) and `locate.test.ts` (12–15). `real-forms.test.ts` reads all 20 fixtures with `node:fs`. It checks: no throw, every output word comes from an input line, valid ascending `lineIndexes`, the same text after five seeded shuffles (with `lineIndexes` mapped back), and the exact Kane 1912 values with the contributory label found |
| K5 dependencies | PASS — `package.json` and `package-lock.json` unchanged |
| K6 scope | PASS — changed files are only in `.kiro/specs/certificate-reader/`, `src/core/certificate/`, `src/ocr/engine.ts`, `src/ui/FieldCard.tsx`, `src/ui/copy.test.ts` and `src/content/certificate-reader.ts`. `eval/`, `public/`, `kickoff/`, steering, other cores and build files are untouched. Nothing committed |
| K7 commands | PASS — typecheck; `npx vitest --run` (35 files, 642 tests); build; validate:glossary (135 entries) |
| O1' WebAssembly only | PASS — `backend: ORT_BACKEND` with `ORT_BACKEND = 'wasm' as const`. The WebGPU attempt, fallback, `WEBGPU_STALL_MS` and WebGPU check are removed. `worker: true`, `DETECTION_MAX_SIDE = 1920`, the verified download, the read queue and `dispose()` are kept |
| O9 absolute `/ort/` URL | PASS — `ortWasmPaths()` = `new URL(ORT_WASM_PATH, location.origin).href`; `npm run dev` now reads end to end |
| U11 re-read buttons | PASS — all 12 have `aria-label` "Draw a box to re-read: <field title>" (while drawing: "Cancel drawing: <field title>"); the visible text is unchanged |
| U12 progress text | PASS — "Reading the certificate… This takes about half a minute."; the samples keep the order of `samples.json` (Kane 1912 first) |

## Independent checks

| Check | Result |
|---|---|
| Hidden suites | PASS — 120/120: certificate core 84 (constants and phrase lists, every 05b rule, the Step 05 layouts with the updated expectations, properties); real fixtures 22 (exact `text`, `lineIndexes` and label presence for all 12 fields of all 20 fixtures, shuffle check on 6); OCR and screen 14 (registry, adapter, copy, O1', O9, U11, U12) |
| Differential test | PASS — `locateFields` gives exactly the same output as Claude's reference on 4000 random forms, and `orderLines` on 2000. The date and age parsers (unchanged in 05b) agree on every year and age for 4000 strings |
| Browser, `npm run preview` | PASS — `crossOriginIsolated`. Kane read end to end: download 12.7 MB → "Starting the reader…" → "Reading the certificate… This takes about half a minute." → 12 fields in under 50 s on the first visit. All 12 values on screen equal the contract's table. All page requests went to the preview origin; no GPU messages in the console |
| Browser, `npm run dev` | PASS — Burke 1919 read end to end in about 50 s, no `?import` error. Its 12 values equal the reference output for the Burke fixture (same image, same engine) |

### Notes on Claude's own checks

- Two checks in the hidden OCR suite were stricter than the contract and were corrected before they counted:
  - O1' expected the literal text `backend: 'wasm'`; Kiro uses a constant whose value is `'wasm'`.
  - U11 only called top-level copy functions; Kiro's label function is `copy.fields.drawBoxLabel`.
  - The fixed checks still fail on the Step 05 code.
- The differential test file in the scratchpad was the version from before the Step 05 fixes. It was brought back in line: a 10-minute timeout; dates compared by year only, and only for strings with spaces or commas. These are the month-only and glued-string differences the Step 05 contract allows; the parser did not change in 05b.

## Contract issues Kiro found (C4–C13)

All ten are recorded in design.md. In each case Kiro followed the literal wording. On every one, the result on the 20 fixtures is the same as Claude's reference, as the exact-match suite shows.

- C4, C5: extra tie-breaks for two-line labels and for the bare BIRTHPLACE rule, by reading order.
- C6: a lone item-number line must be exactly `17` or `17.`, with no padding.
- C7, C12: "within" is read as a gap, and empty tokens count in the beside walk.
- C8: "after its last label token" means after this label's own last token on that line.
- C9: sideways lines are also left out of the reading-order positions used in tie-breaks. Without this, P8 would fail.
- C10, C11: whole-piece and UTF-16 readings of rules 3.3 and 2.
- C13: empty tokens (a line of dots) count as candidate lines, so they form a row with no word. On the 1939 Lindauer form, the date of death stops at such a row. Without it, the date would run on into the next paragraph. Also noted: the lone-item test uses a fixed 1 px, which is not scale-free; this does not matter in practice.

Kiro also notes that the SDK worker calls `navigator.gpu.requestAdapter()` once at start-up to fill in an availability flag. With `backend: 'wasm'` no GPU device or session is created, and the probe cannot be turned off without patching the pinned SDK. Not a problem: the read on the Intel GPU machine finished normally.

## Observations for later steps

- The Burke 1919 sample reads only partly:
  - full name: empty;
  - sex: "a";
  - place of birth: "land";
  - date of death: "O 29 1919Ye";
  - cause of death: empty.

  Kane 1912 remains the strong demo sample. For the video, show Kane, and use Burke to show the "draw a box to re-read" and typing fixes.
- Remaining errors mostly come from the OCR misreading cursive. The rules cannot fix this. The eval step can compare other recognition models (the registry already has four variants) using the same fixtures and Claude's truth labels.
