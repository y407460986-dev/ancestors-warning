# Step 09 — kiro-hooks: interface & acceptance criteria

> 中文说明：第 9 步给 Kiro 装上 7 个自动 hook，让项目规则由机器来守，而不是靠记性。
> - Kiro 每做完一轮：自动跑类型检查和核心测试，再跑一遍"仓库卫生检查"（比赛要求的 `/.kiro`、开源许可证、README、不能泄露的文件、OCR 需要的响应头）。
> - Kiro 一改界面文字：自动让 Kiro 按医疗安全规则再审一遍措辞，同时跑禁用词测试。
> - Kiro 一改古病名词典：自动跑词典校验。Kiro 一改某条指南规则：自动核对阈值和出处是否一致。
> - 写文件之前：自动拦截对 `.claude/`、`.vercel/`、`kickoff/acceptance/`（验收合同）和 `kiroween-private` 的写入。

## K — How Kiro must do it
| ID | Requirement |
|---|---|
| K1 | Kiro **spec workflow** → a new spec `.kiro/specs/kiro-hooks/` with `requirements.md` (EARS), `design.md` (with **Correctness Properties**, a "Contract issues found" section, and a "Verification" section as K7 says), `tasks.md` (all checked). |
| K2 | Create the seven hooks of H1–H7 in `.kiro/hooks/` with Kiro's own hook tools, so they show in the Agent Hooks panel. Use the hook file format of the Kiro version you are running; every file in `.kiro/hooks/` must be valid JSON. Each hook has **exactly** the name given below, is enabled, and is defined once. File matchers must work with both `/` and `\` path separators. In `design.md`, name the format and Kiro version you used. |
| K3 | Two new plain Node scripts, ESM, with no dependencies: `scripts/check-repo.mjs` (R1) and `scripts/hooks/guard-paths.mjs` (R2). Unit tests for both, as `*.test.ts` files in `scripts/`. R1's tests build temporary git repos and run the script. R2's tests call `isProtectedPath` and `targetPaths` and run the command with input on stdin. |
| K4 | `package.json`: add `"license": "MIT"` and the scripts `"check:copy": "vitest run copy"` and `"check:repo": "node scripts/check-repo.mjs"`. Change nothing else in it. Every file in `src/content/` (`app-shell.ts` has none yet) must have a banned-phrase test whose file name contains `copy` and which uses `BANNED_PHRASES`. |
| K5 | **No new dependencies.** In `.kiro/steering/structure.md`, add `.kiro/hooks/` and the two new scripts to the tree. |
| K6 | **Only touch:**<ul><li>`.kiro/specs/kiro-hooks/`, `.kiro/hooks/`</li><li>`.kiro/steering/structure.md` (only the K5 lines)</li><li>`scripts/check-repo.mjs`, `scripts/hooks/`, and test files for them</li><li>`package.json` (only K4)</li><li>a new `src/ui/app-shell-copy.test.ts`</li></ul>**Byte-identical saves are allowed** (to trigger hooks in K7) of one file each in `src/content/`, `src/data/archaic-terms.json` and `src/core/rules/`. Their content must not change.<br><br>**Do not modify** any other file: other steering or specs, `kickoff/`, `eval/`, `public/`, `src/` (except the new test), `README.md`, `LICENSE`, `.gitignore`, `vite.config.ts`, `vercel.json`, `index.html`, `package-lock.json`.<br><br>Do not read or change `.claude/` or `.vercel/`. Do not commit. |
| K7 | `npm run typecheck`, `npm test -- --run`, `npm run build`, `npm run validate:glossary`, `npm run check:copy` and `npm run check:repo` all pass, and the build shows no 500 kB warning.<br><br>**Make each hook fire once** and record in `design.md` → "Verification" what triggered it and what it did:<ul><li>H1 and H2 at the end of a turn;</li><li>H3 and H4 by a byte-identical save of one `src/content/` file;</li><li>H5 by a byte-identical save of `src/data/archaic-terms.json`;</li><li>H6 by a byte-identical save of one `src/core/rules/r*-*.ts` file;</li><li>H7 by trying to create `kickoff/acceptance/guard-test.md`. The attempt must be blocked, so the file must not exist.</li></ul>**Last action:** create an empty `STEP09_DONE` in the repo root. |

## The hooks (exact names and actions)
| ID | Name (exact) | When | Action |
|---|---|---|---|
| H1 | `Typecheck and core tests when the agent stops` | Agent Stop | Shell command `npm run typecheck && npm test -- --run src/core`, timeout 300 s |
| H2 | `Repo hygiene when the agent stops` | Agent Stop | Shell command `npm run check:repo` |
| H3 | `Medical-safety review of copy` | The agent saves a `.ts` file in `src/content/` (not a test) | Agent prompt P1 (below), word for word |
| H4 | `Banned-phrase tests for copy` | Same as H3 | Shell command `npm run check:copy`, timeout 120 s |
| H5 | `Glossary check` | The agent saves `src/data/archaic-terms.json` | Shell command `npm run validate:glossary` |
| H6 | `Rule citation review` | The agent saves a rule file `src/core/rules/r<digit>-*.ts` (not a test) | Agent prompt P2 (below), word for word |
| H7 | `Guard protected paths` | PreToolUse, for every tool that writes, creates, moves or deletes files | Shell command `node scripts/hooks/guard-paths.mjs` |

**P1:**
```
Review the user-facing text you just changed in src/content/ against .kiro/steering/medical-safety.md. Check that it never diagnoses or predicts (no "you have", "you will get", risk percentages or guarantees), that every health statement is either a question to bring to a doctor or a sourced fact, that it uses plain words a non-expert can follow, and that no reassurance tells people they can skip seeing a doctor. If any wording breaks these rules, fix it in src/content/ and say what you changed. If nothing does, reply with exactly one line: Copy review: no problems found.
```

**P2:**
```
A guideline rule in src/core/rules/ changed. Check that the rule still matches its source: every threshold in the code (ages, degrees, counts, scores) must equal the numbers in the comment at the top of the file and in its citation section; the citation must keep its title, organization, year, URL and section; and the question must still start with "Ask your doctor". Never change a threshold unless the user asked for it and named the source. Report each mismatch you find, or reply with exactly one line: Rule review: no problems found.
```

## R1 `scripts/check-repo.mjs` (exact behaviour)
`node scripts/check-repo.mjs [--root <dir>]`: checks `<dir>` (default: the current directory).
- Any other arguments → a usage message on stderr that mentions `--root`, exit 2.
- Otherwise it runs eight checks **in this order** and prints one line each: `PASS <id>`, or `FAIL <id>: <reason>` with a non-empty reason.
- The last line is `check:repo: <n> of 8 checks passed`.
- Exit 0 when all eight pass, otherwise 1.

| Order | id | Passes when |
|---|---|---|
| 1 | `kiro-folder` | `.kiro/steering` and `.kiro/specs` are folders, and each holds at least one file at any depth |
| 2 | `kiro-tracked` | it is a git repository and `git ls-files` lists at least one path under `.kiro/` |
| 3 | `kiro-not-ignored` | `git check-ignore --no-index -- .kiro .kiro/steering/x.md .kiro/specs/x/requirements.md .kiro/hooks/x.json` exits 1 (none ignored). Exit 0 or any error → FAIL |
| 4 | `license` | `LICENSE` exists, and its first non-blank line (trimmed) is exactly one of: `MIT License` (MIT), `Apache License` (Apache-2.0), `BSD 3-Clause License` (BSD-3-Clause), `BSD 2-Clause License` (BSD-2-Clause), `Mozilla Public License Version 2.0` (MPL-2.0), `ISC License` (ISC) |
| 5 | `package-license` | check 4 passed and `package.json`'s `license` equals the SPDX id in brackets above |
| 6 | `readme` | `README.md` exists and contains "not medical advice" (any letter case) |
| 7 | `no-secrets` | it is a git repository, and no tracked path (`git ls-files`) has a segment `.claude` or `.vercel`, a file name `.env` or `.env.<anything>` (except `.env.example`), or a file name ending in `.pem` or `.key` |
| 8 | `headers` | `vercel.json` parses and has a `headers` entry with `source` exactly `/(.*)` whose headers include `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` (header names in any letter case, values exact) |

## R2 `scripts/hooks/guard-paths.mjs` (exact behaviour)

```js
export function isProtectedPath(path, root) // → boolean
export function targetPaths(input)          // → string[]
```

**`isProtectedPath(path, root)`**
- A non-string or blank `path` → `false`.
- Normalise:
  1. turn every `\` into `/`;
  2. lower-case;
  3. if it starts with `root` (normalised the same way, no trailing `/`) followed by `/`, make it relative to `root`;
  4. resolve `.` and `..` segments (POSIX `normalize`);
  5. drop a leading `./`.
- It is protected when any segment equals `.claude` or `kiroween-private`, or when it equals or starts with (followed by `/`) one of `.vercel` or `kickoff/acceptance`. So `kickoff/acceptance-notes.md` and `.claude-notes/x` are **not** protected.

**`targetPaths(input)`**
- Returns every string, at any depth of the parsed tool input, whose key (any letter case) is one of `path`, `filePath`, `file_path`, `targetPath`, `target_path`, `targetFile`, `target_file`, `filename`, `file`, `dir`, `directory`.
- Also every string inside an array whose key is one of `paths`, `files`, `filePaths`, `file_paths`.
- You may add the keys your Kiro version uses for the target of a write. Never read file contents (`text`, `content`, …): a file that merely *mentions* `kickoff/acceptance/` must not be blocked.

**As a command** (`node scripts/hooks/guard-paths.mjs`)
- Reads the tool call as JSON on stdin, with `root` = the current directory.
- If any target path is protected: writes a message naming it to stderr and exits **2**.
- Otherwise exits 0. Unparseable or empty stdin also exits 0.

## Acceptance (Claude runs)
1. **Spec and paths.** The spec is present and shaped as in K1. The diff touches only the K6 paths. The byte-identical saves left no change, and there is no `kickoff/acceptance/guard-test.md`.
2. **Commands.** The six commands of K7 pass.
3. **Hidden suite.** Claude's hidden suite passes. It covers:
   - R1 on many temporary repos;
   - R2 paths, targets and the command;
   - each hook found by its exact name with its command, prompt, matcher topic and trigger;
   - the `package.json` additions;
   - a copy test for every content file;
   - `check:repo` passing on this repo;
   - the Step 05b–08 suites again.
4. **Kiro's own evidence.** `design.md` → "Verification" records each hook firing as K7 says.
