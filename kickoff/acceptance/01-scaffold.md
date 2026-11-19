# Step 01 — Project scaffold: interface & acceptance criteria

> 中文说明：这是第 1 步"搭骨架"的验收标准。Kiro 照这个做，做完由 Claude 读 diff、自己跑命令逐条验收。

Goal: an empty but fully working project skeleton that follows `.kiro/steering/tech.md` and `.kiro/steering/structure.md`. **No product features yet.**

## Constraints
- Do **not** modify anything under `.kiro/` or `kickoff/`.
- Do **not** add: LLM/AI SDKs, AWS SDKs, analytics, or any code that sends data over the network.
- Must work on Windows 10 with Node 24 and npm 11.

## Interface (what must exist)

| ID | Item | Requirement |
|---|---|---|
| S1 | `package.json` | `"name": "ancestors-warning"`, `"private": true`, `"type": "module"`. Scripts: `dev`, `build`, `typecheck` (`tsc --noEmit` or `tsc -b`), `test` (Vitest), `validate:glossary`, `eval`. `validate:glossary` and `eval` may be placeholders but must exit 0. |
| S2 | Dependencies | runtime: `react`, `react-dom`, `dexie`. dev: `vite`, `@vitejs/plugin-react`, `typescript`, `tailwindcss` (+ its Vite/PostCSS integration), `vitest`, `fast-check`, `@types/react`, `@types/react-dom`. Nothing else unless needed to make these work. |
| S3 | TypeScript | `strict: true`. |
| S4 | App shell | `index.html`, `src/main.tsx`, `src/App.tsx` renders a heading with the text `Ancestors' Warning`. Tailwind is wired in (at least one Tailwind class used and present in the build output CSS). |
| S5 | Folders | `src/core/graph/`, `src/core/glossary/`, `src/core/rules/`, `src/core/certificate/` (each with an `index.ts` placeholder export), `src/ocr/`, `src/ui/`, `src/content/`, `src/storage/`, `src/data/archaic-terms.json` containing `[]`, `public/models/.gitkeep`, `eval/.gitkeep`, `demo/.gitkeep`. |
| S6 | Tooling proof | `src/core/sanity.test.ts` (one plain unit test) and `src/core/sanity.property.test.ts` (one fast-check property test), both passing. |
| S7 | `vercel.json` | Sets headers on all routes: `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`. |
| S8 | `LICENSE` | MIT License, year 2026, copyright holder `Ancestors' Warning contributors`. |
| S9 | `.gitignore` | Ignores `node_modules/`, `dist/`, `.env*`, coverage output. Must **not** ignore `.kiro` or `kickoff`. |
| S10 | `README.md` | Short English README: one-line pitch, how to run (`npm install`, `npm run dev`, `npm test`), license line. |

## Acceptance checks (Claude runs these)

| ID | Check | Pass when |
|---|---|---|
| A1 | `npm install` | exits 0 |
| A2 | `npm run typecheck` | exits 0 |
| A3 | `npm test -- --run` | exits 0, ≥ 2 tests, including the property test |
| A4 | `npm run build` | exits 0; `dist/index.html` exists; built CSS contains Tailwind output |
| A5 | `npm run validate:glossary` and `npm run eval` | both exit 0 |
| A6 | `git diff --cached --stat -- .kiro kickoff` and `git status -- .kiro kickoff` | no changes to `.kiro/` or `kickoff/` |
| A7 | `git check-ignore .kiro kickoff` | prints nothing (not ignored) |
| A8 | Dependency audit of `package.json` | only the packages in S2 (+ unavoidable peer/integration packages) |
| A9 | Network/AI scan of `src/` | no `fetch(`, `XMLHttpRequest`, `WebSocket`, `navigator.sendBeacon`, AI or AWS SDK imports |
| A10 | Files in S1–S10 | all present and as described |
