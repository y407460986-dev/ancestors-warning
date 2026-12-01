---
inclusion: always
---

# Project structure

```
/                      repo root (Kiroween requires /.kiro here — never gitignore it)
├─ .kiro/              steering, specs, hooks, settings (mcp.json)
│  └─ hooks/           agent hooks H1–H7 (one JSON file each, shown in the Agent Hooks panel)
├─ kickoff/            project brief and eval label template (planning docs)
├─ src/
│  ├─ core/            pure TypeScript, no React or browser-API imports
│  │  ├─ graph/        people, parent links, relationship degree, cycle checks, export/import
│  │  ├─ glossary/     archaic-term lookup (variants, normalization)
│  │  ├─ rules/        R0–R6, each in its own file with a `citation` object
│  │  ├─ tree/         family tree layout (rows, order, parent groups) and Family Record Page generations
│  │  ├─ insights/     questions for elders, letters to relatives, "when to ask" timeline, illness groups
│  │  └─ certificate/  map OCR lines → certificate fields (printed-label anchors + geometry)
│  ├─ data/
│  │  └─ archaic-terms.json   glossary entries (each with a source)
│  ├─ demo/            the fictional example family (plain data, every person invented)
│  ├─ ocr/             Web Worker wrapping PaddleOCR.js (model config, progress, crop re-read)
│  ├─ ui/              React components and pages
│  │  ├─ motion/       the motion language: tokens in numbers, pure helpers, Disclosure, ChangingText, CheckMark, Chevron, Fade, CrossFade, usePresence
│  │  ├─ flow/         the pure flow of the app (Step 12): relation words, living or died from years, undo, view addresses, what is still to check, the ledger that holds the latest record
│  │  ├─ haunt/        the haunted house: pure face/cloth/paper maths, baking worker, the one WebGL renderer, the stage loop, Portrait, CoveredFace, PaperFace, LampSwitch
│  │  └─ reading-room/ the reading room (Step 13): pure lift order and thread routes, the candle, the desk's WebGL 2 shaders and renderer, ReadingDesk, TreeThreads
│  ├─ motion.css       motion tokens and every transition/animation rule (imported by index.css)
│  ├─ content/         all user-facing copy (so hooks can review it)
│  │  └─ haunting.ts   the words of the haunted house (Step 11)
│  └─ storage/         IndexedDB (Dexie) wrapper
├─ public/models/      PaddleOCR ONNX model archives (.tar), served as static files
├─ vercel.json         static hosting config incl. COOP/COEP headers
├─ eval/               labelled certificates (public domain), eval scripts, results
├─ demo/               fictional family data + synthetic certificate templates (watermarked FICTIONAL)
├─ scripts/            plain Node scripts (ESM, no dependencies)
│  ├─ check-repo.mjs   repo hygiene check: `npm run check:repo` (hook H2)
│  ├─ run-vitest.mjs   starts Vitest from the folder's real path: `npm test`, `npm run check:copy` (hooks H1, H4)
│  └─ hooks/
│     └─ guard-paths.mjs   blocks agent writes to protected paths (hook H7)
└─ tests/              cross-module tests if needed (unit tests sit next to code as *.test.ts)
```

Naming: files `kebab-case.ts`, React components `PascalCase.tsx`, tests `*.test.ts`, property tests `*.property.test.ts`.
