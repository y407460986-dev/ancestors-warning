# Design Document: kiro-hooks
## Overview
Seven agent hooks (H1–H7) in `.kiro/hooks/` make Kiro run the project's checks itself. Two plain Node scripts do the work that is not an npm script yet: `scripts/check-repo.mjs` (R1, repo hygiene, run by H2) and `scripts/hooks/guard-paths.mjs` (R2, the write guard, run by H7). `package.json` gets `"license": "MIT"`, `check:copy` and `check:repo`; `src/ui/app-shell-copy.test.ts` gives the last content file its banned-phrase test.
## Kiro version and hook format
- **Kiro IDE 1.4.236** on Windows (`D:\kiro\Kiro\resources\app\product.json`: `"version": "1.4.236"`, commit `d55a6d4`).
- **Format: the "v2" hook file**, one JSON file per hook at `.kiro/hooks/<id>.json`, created with Kiro's own `createHook` tool:
  ```json
  { "version": "v1", "hooks": [ { "name": "…", "trigger": "Stop", "description": "…", "matcher": "…", "enabled": true, "timeout": 300, "action": { "type": "command", "command": "…", "timeout": 300 } } ] }
  ```
  The bundled loader (`extensions/kiro.kiro-agent/dist/extension.js`) checks each file against a schema with `version: "v1"` and hooks of `name`, `description?`, `trigger`, `matcher?`, `action` (`{type:"command",command}` or `{type:"agent",prompt}`), `timeout?` (seconds, default 60), `enabled?` (default true) and `confirm?`.
- `createHook` wrote `timeout` inside `action`. The v2 loader reads the hook-level `timeout` and the older ACP PreToolUse path reads `action.timeout`, so H1 and H4 carry the timeout in both places with the same value (D2). Every hook also says `"enabled": true` (D2).
- What this version sends and how it matches (seen with temporary probe hooks, D3, and in the bundled code):
  - `PreToolUse`: stdin `{session_id, hook_event_name, cwd, tool_name, tool_input}`; `tool_name` is the tool's own name (`fs_write`, `str_replace`, `execute_pwsh`, `createHook`, …; deferred tools are named themselves, not `tool_call`). Exit 2 blocks the call and shows stderr to the agent.
  - `PostFileSave`: stdin `{session_id, hook_event_name, cwd, file_path}`, with an absolute Windows path such as `d:\kiroween\src\content\app-shell.ts`. It fires when the agent edits a file and also when it creates one (together with `PostFileCreate`).
  - `Stop`: runs once at the end of the agent's turn, not when a sub-agent finishes. Exit 1 makes Kiro continue the turn with the hook's output as a hook instruction.
  - Matchers are JavaScript regular expressions, tested with `new RegExp(matcher).test(value)` (a search, not a full match) against the tool name or the file path.
  - New hook files are picked up at once, although `createHook` says "active on the next session start".
## Architecture
| Hook | File | Trigger | Matcher | Action | Timeout |
|---|---|---|---|---|---|
| H1 `Typecheck and core tests when the agent stops` | `h1-typecheck-core-tests.json` | `Stop` | none | command `npm run typecheck && npm test -- --run src/core` | 300 s |
| H2 `Repo hygiene when the agent stops` | `h2-repo-hygiene.json` | `Stop` | none | command `npm run check:repo` | default (60 s) |
| H3 `Medical-safety review of copy` | `h3-copy-medical-review.json` | `PostFileSave` | `(^\|[\\/])src[\\/]content[\\/]([^\\/]+[\\/])*[^\\/.]+\.ts$` | agent prompt P1 | — |
| H4 `Banned-phrase tests for copy` | `h4-copy-banned-phrases.json` | `PostFileSave` | same as H3 | command `npm run check:copy` | 120 s |
| H5 `Glossary check` | `h5-glossary-check.json` | `PostFileSave` | `(^\|[\\/])src[\\/]data[\\/]archaic-terms\.json$` | command `npm run validate:glossary` | default |
| H6 `Rule citation review` | `h6-rule-citation-review.json` | `PostFileSave` | `(^\|[\\/])src[\\/]core[\\/]rules[\\/]r[0-9]-[^\\/.]*\.ts$` | agent prompt P2 | — |
| H7 `Guard protected paths` | `h7-guard-protected-paths.json` | `PreToolUse` | `^(fs_write\|str_replace\|smart_relocate\|semantic_rename\|createHook\|execute_pwsh\|control_pwsh_process\|execute_bash\|control_bash_process)$` | command `node scripts/hooks/guard-paths.mjs` | default |

(In the table `\|` is an escaped `|`.) The prompts are P1 and P2 of the contract, character for character (checked by comparing the JSON with the contract's code blocks).

**File matchers.** `[\\/]` is one `\` or `/`, so every matcher works with either separator. `(^|[\\/])` anchors `src` at the start or after a separator, so a relative path (`src/content/x.ts`) and an absolute one (`d:\kiroween\src\content\x.ts`) both match and `mysrc/content/x.ts` does not. `([^\\/]+[\\/])*` allows sub-folders of `src/content/`. "Not a test" is a file name without a dot before `.ts`, which leaves out `x.test.ts`, `x.property.test.ts` and `x.d.ts` without look-arounds; content and rule files are kebab-case and have no other dot (C14). `\.ts$` leaves out `.tsx`.

**H7's tools.** The tools of this Kiro version that write, create, move or delete files: `fs_write` (create or overwrite), `str_replace` (edit), `smart_relocate` (move or rename), `semantic_rename` (edits every file that uses a symbol), `createHook` (creates `.kiro/hooks/<id>.json`), and the two shell tools `execute_pwsh` and `control_pwsh_process` (the only tools that delete files). Read-only tools (`read_file`, `web_fetch`, …) are not matched, so reading a protected file is never blocked. `execute_bash` and `control_bash_process` are the shell tools' names on macOS and Linux; that is an assumption, not checked here (D7).
## Components and Interfaces
### `scripts/check-repo.mjs` (R1)
`node scripts/check-repo.mjs [--root <dir>]`. No arguments → the current directory; exactly `--root <dir>` with a non-blank `<dir>` → that folder (resolved); anything else → the usage text on stderr (it names `--root`), exit 2, no check. Otherwise eight checks run in order, each inside `attempt()` so an unexpected error becomes a `FAIL` with its message; each prints `PASS <id>` or `FAIL <id>: <reason>` (whitespace collapsed to one line, never empty), then `check:repo: <n> of 8 checks passed`; exit 0 when `n` is 8, else 1.

| id | How |
|---|---|
| `kiro-folder` | `statSync` says `.kiro/steering` and `.kiro/specs` are folders, and a walk finds a regular file in each at any depth |
| `kiro-tracked` | `git ls-files -z` in the root succeeds (so it is in a work tree) and lists a path starting with `.kiro/` |
| `kiro-not-ignored` | `git check-ignore --no-index -- .kiro .kiro/steering/x.md .kiro/specs/x/requirements.md .kiro/hooks/x.json`: exit 1 → PASS, exit 0 → FAIL naming the ignored paths, anything else → FAIL with git's message |
| `license` | the first non-blank line of `LICENSE`, trimmed, looked up in the six-entry table; the SPDX id is kept for the next check |
| `package-license` | needs `license` to pass, then `package.json`'s `license` must equal that SPDX id exactly |
| `readme` | `README.md` lower-cased contains `not medical advice` |
| `no-secrets` | the same `git ls-files -z` list, each path checked for a `.claude` or `.vercel` segment, a name `.env` or `.env.*` other than `.env.example`, or a name ending in `.pem` or `.key`; the reason names up to 10 paths |
| `headers` | `vercel.json` parses and some `headers[]` entry has `source === "/(.*)"` and a `headers` array with a `key` equal (ignoring case) to `Cross-Origin-Opener-Policy` and `value === "same-origin"`, and likewise `Cross-Origin-Embedder-Policy` / `require-corp` |

Git is run with `spawnSync` (stdin ignored, 60 s timeout). It is looked up on `PATH` first and, on Windows, in `Program Files\Git\cmd` and `%LOCALAPPDATA%\Programs\Git\cmd` (D1). One `ls-files` call serves checks 2 and 7.
### `scripts/hooks/guard-paths.mjs` (R2)
- `isProtectedPath(path, root)`: `false` for a non-string or blank path. Normalise: `\` → `/`, lower case; if `root` is a string, normalise it the same way, drop trailing `/`, and strip `root + "/"` from the front of the path; `posix.normalize`; drop a leading `./`. Protected when a segment is `.claude` or `kiroween-private`, or the path is `.vercel` or `kickoff/acceptance` or starts with one of them plus `/`.
- `targetPaths(input)`: a depth-first walk of objects and arrays (a `Set` of visited objects guards against cycles). For each object entry, compared in lower case: a string under a path key is returned; an array under a list key gives its strings (also in nested arrays) and is then walked for objects; anything else is walked. Path keys are the contract's eleven plus `sourcePath` and `destinationPath` (`smart_relocate`'s source and target, both sides of a move). Only these keys are read, so `text`, `content`, `oldStr`, `newStr` and `command` never are.
- Command: if the module is the program Node started (`import.meta.main`, with a `realpath` comparison as fallback), read stdin to the end (a terminal counts as empty), `JSON.parse` it (failure → exit 0), take `targetPaths`, keep the protected ones with `root = process.cwd()`, and if any: write one line naming each (as given) to stderr and set exit code 2. Otherwise exit 0. Exit codes go through `process.exitCode`, so stderr is flushed before Node exits.
### Package and copy test
- `package.json`: `"license": "MIT"` after `version`; `"check:copy": "vitest run copy"` and `"check:repo": "node scripts/check-repo.mjs"` after `validate:glossary`. Nothing else changes, and `package-lock.json` is untouched.
- `vitest run copy` runs the test files whose path contains `copy`: `src/ui/copy.test.ts` (certificate-reader), `family-insights-copy.test.ts`, `family-record-copy.test.ts`, `family-tree-copy.test.ts` and the new `app-shell-copy.test.ts`, one for each of the five files in `src/content/`, each using `BANNED_PHRASES`.
## Error Handling
- `check-repo.mjs` never throws: a missing file, bad JSON, a missing git, a failing git command or a root that does not exist each become a `FAIL` line with the cause.
- The guard fails open: bad stdin or an unexpected error exits 0, so a bug in the guard cannot stop all work (D4). Exit 2 is only used for a protected target.
- If a Stop hook fails (exit 1), Kiro hands its output back to the agent once per turn.
## Correctness Properties
*A property is a characteristic or behaviour that should hold true across all valid executions of a system: a formal statement about what the system should do. Properties are the bridge between human-readable requirements and machine-verifiable correctness guarantees.*

Random inputs for G1–G5 (fast-check, `scripts/hooks/guard-paths.property.test.ts`): paths built from up to six segments drawn from protected names (`.claude`, `kiroween-private`, `.vercel`, `acceptance`), look-alikes (`.claude-notes`, `acceptance-notes`, `vercel`, `.vercelignore`, `kiroween-private.md`, …), `.` and `..`, joined with random `/` or `\` and given random letter case; tool inputs are random nested objects and arrays whose keys are path keys (also upper-cased), list keys and other keys (`text`, `content`, `command`, `cwd`, …) and whose leaves are strings, numbers and `null`.
### Property G1: Separators and letter case do not matter
*For any* path, `isProtectedPath` gives the same answer for the path, the path with `/` and `\` swapped, and the path in any letter case.
**Validates: Requirements 1.4, 10.2**
### Property G2: Under the root means relative to the root
*For any* relative path `p` and either separator `s`, `isProtectedPath(root + s + p, root)` equals `isProtectedPath(p, root)`, for the root in any letter case and with or without a trailing separator.
**Validates: Requirement 10.2**
### Property G3: Protected folder names are protected anywhere
*For any* path that contains a `.claude` or `kiroween-private` segment (any case) among look-alike segments, relative or outside the root, `isProtectedPath` is `true`.
**Validates: Requirement 10.3**
### Property G4: `.vercel` and `kickoff/acceptance` protect exactly their own trees
*For any* path made of `.vercel` or `kickoff/acceptance` followed by look-alike segments, `isProtectedPath` is `true` both relative and under the root, and `false` when the same path sits inside another folder; a path of look-alike segments only is never protected.
**Validates: Requirement 10.3**
### Property G5: `targetPaths` returns exactly the target strings
*For any* tool input, `targetPaths` returns, in document order, exactly the strings under path keys (any case) and the strings in (nested) arrays under list keys, the same as a direct transcription of R2; a string that appears only under other keys is never returned.
**Validates: Requirements 11.1–11.3**
### Property R1: The report always has the same shape
*For any* folder, `check-repo.mjs --root <folder>` prints exactly nine lines: the eight ids in contract order, each `PASS <id>` or `FAIL <id>: <non-empty reason>`, then `check:repo: <n> of 8 checks passed` with `n` the number of `PASS` lines; it exits 0 exactly when `n` is 8 and 1 otherwise. Any arguments other than none or `--root <dir>` give exit 2, the usage on stderr and nothing on stdout.
**Validates: Requirements 6.1–6.7.** Git repositories are too slow to generate by the hundred, so this is checked on 56 hand-built temporary repositories (`scripts/check-repo.test.ts`) that each break one check in one way, plus this repository.
### Property H: Each hook is defined once, exactly as the contract says
The seven names each occur once across `.kiro/hooks/*.json`, every file parses as JSON, every hook is enabled, triggers, commands and timeouts are those of the table, the prompts equal P1 and P2, and the file matchers accept `src/content/x.ts`, `src\content\x.ts` and `d:\kiroween\src\content\x.ts` but not tests or other folders.
**Validates: Requirements 1.1–1.5, 2–5.** Checked by a script during implementation (see Verification); the acceptance suite repeats it.
## Testing Strategy
- `scripts/check-repo.test.ts`: builds a template repo once (`git init --template=`, `git add -f`) and copies it per case, so most cases cost one Node start and two git calls; cases run in parallel, at most six child processes at a time. Covers the report shape, default root, every usage error, a missing folder, and each check passing and failing in each way the contract names (look-alike names, untracked secrets, header name case, values with different case or spaces, headers split across entries, BOM and CRLF licences, all six licences).
- `scripts/hooks/guard-paths.test.ts`: examples for both functions and the command run on stdin (blocked, allowed, mention-only, cwd as root, empty and broken stdin).
- `scripts/hooks/guard-paths.property.test.ts`: G1–G5.
- `src/ui/app-shell-copy.test.ts`: the app-shell copy is plain strings, has its two values, and contains no banned phrase.
## Contract issues found
Each item says what the wording leaves open or what it cannot do, and what the code does. Where a rule was ambiguous, its literal wording was followed.
- **C1 Vitest fails when Kiro runs it (H1, H4). Resolved by Step 09b** (`scripts/run-vitest.mjs`, see "Step 09b: Vitest launcher"). Kiro runs hook commands in `d:\kiroween`: the editor writes the drive letter in lower case. npm then starts Vitest 5.1.1 as `d:\kiroween\node_modules\vitest\vitest.mjs`, while Vite resolves the test files' `import … from 'vitest'` to the real path `D:\kiroween\…`. Vitest ends up loaded twice, and every test file fails with `TypeError: Cannot read properties of undefined (reading 'config')`. This hits H4 (`npm run check:copy`) and the test half of H1 (`npm test -- --run src/core`) whenever Kiro runs them. `npm run typecheck`, `check:repo` and `validate:glossary` pass in the same folder, and the same Vitest commands pass from a shell in `D:\kiroween` (reproduced: lower-case entry path fails, upper-case entry path passes, whatever the cwd; `--root D:\kiroween`, `resolve.preserveSymlinks` and both pools do not help). A fix needs a file that K6 does not allow: the hook commands, the `package.json` scripts or the Vite config. Nothing outside K6 was changed; see the Verification section and the report to the user.
- **C2 The guard cannot see inside shell commands.** H7 matches the shell tools because in this Kiro version they are the only tools that delete files. But their input has no path key (`command`, `cwd`, …), and the contract forbids reading other values, so for a shell call the guard always exits 0. `cwd` was not added as a path key, because it would block reads too.
- **C3 Paths that leave the root.** Normalisation is literal: a relative path that starts with `..` keeps it (`../kiroween/kickoff/acceptance/x.md` is not protected), and an absolute path outside the root is only checked by the segment rules (`E:\other\kickoff\acceptance\x.md` is not protected; `E:\other\.claude\x` is). Kiro's write tools send absolute paths inside the workspace, which are made relative first.
- **C4 The root.** It is normalised with steps 1–2, then trailing `/`s are dropped; `.` and `..` in the root are not resolved. A non-string root skips step 3. An empty-string root strips a leading `/`, as the literal rule says.
- **C5 Blank.** A path is blank when `trim()` leaves nothing.
- **C6 Key case.** "Any letter case" is written for the path keys only; the list keys (`paths`, …) are matched in any case too, so the guard errs towards blocking. A path key whose value is an array (`path: ["a"]`) returns nothing, since the strings in it are not under that key; the walk still looks inside it for objects.
- **C7 Added keys.** `sourcePath` and `destinationPath`, both sides of `smart_relocate` (a move deletes the source). `create_artifact` also has a `sourcePath`, but it only reads, and H7 does not match it.
- **C8 `check-repo.mjs` arguments.** `--root` with a blank value, `--root=<dir>`, two `--root`s and a lone folder name are "other arguments" (exit 2). A `--root` folder that does not exist is checked, and every check fails with a reason.
- **C9 "It is a git repository".** Decided by `git ls-files -z` succeeding in the root, which fails exactly when the root is not in a work tree. A sub-folder of a repository counts; its listing is relative to it.
- **C10 `no-secrets` names.** Matched in the case written, so `.ENV` or `KEY.PEM` would pass. Only the exact name `.env.example` is exempt: `.env.example.local` fails, `.envrc` and `my.env` pass.
- **C11 `kiro-folder` files.** A file is a regular file (`statSync` follows links); folders without files do not count.
- **C12 `license`.** Lines split at CR, LF or CRLF; `trim()` also removes a byte-order mark, so a licence saved with a BOM passes.
- **C13 `headers`.** When several entries have `source` `/(.*)`, one of them must hold both headers. Keys and values must be strings; values are compared exactly, without trimming.
- **C14 "Not a test" in the matchers.** A file name with a dot before `.ts` is left out (`.test.ts`, `.property.test.ts`, `.d.ts`, `.spec.ts`). Files in sub-folders of `src/content/` count. For H6, `r<digit>-*` is followed by no other dot and must be directly in `src/core/rules/`.
- **C15 "Saves".** H3–H6 use `PostFileSave`. In this Kiro version it also fires when the agent creates a file, so a new content file is reviewed too.
- **C16 Stop hooks and sub-agents.** `Stop` fires at the end of the main agent's turn only; a sub-agent finishing does not fire it (two probes).
## Decisions
- **D1 Finding git.** Shells started by Kiro on this machine do not have git on `PATH` (it is in `C:\Program Files\Git\cmd`). `check-repo.mjs` tries `git` and then the usual Windows install folders, using the first that starts. Without this, H2 would fail every time here.
- **D2 Hook-level `timeout` and `enabled`.** `createHook` puts `timeout` only in `action`, where the v2 loader ignores it (default 60 s); H1's 300 s would be lost. The files therefore also carry the hook-level `timeout` that the loader reads, and an explicit `"enabled": true`. Both are fields of the loader's schema; the files were created by `createHook` and then given these two fields.
- **D3 Probes.** To learn the stdin shape, tool names, file paths and Stop behaviour, four temporary hooks (`zz-probe-*.json`) logged their stdin to a file in `%TEMP%`; they and the log were deleted afterwards.
- **D4 The guard fails open.** An unexpected error exits 0, like unparseable stdin, so a guard bug cannot block every write.
- **D5 One `ls-files` call.** It serves `kiro-tracked` and `no-secrets` and also tells whether the root is in a work tree, which keeps a run to two git calls.
- **D6 Property tests for the guard** with fast-check (already a dev dependency), as `tech.md` asks for core logic.
- **D7 `execute_bash` and `control_bash_process`** are in H7's matcher on the assumption that the same Kiro version uses those names on macOS and Linux. Unverified; harmless if wrong.
## Verification (2026-11-24)
### Commands (K7)
Run from a PowerShell in `D:\kiroween`:
- `npm run typecheck`: exit 0.
- `npm test -- --run`: 59 files, 912 tests passed (862 before this step; the new ones are 26 guard tests including 7 properties, 21 check-repo tests and 3 app-shell copy tests).
- `npm run build`: exit 0, no 500 kB warning; chunks `index` 369.6 kB, `engine` 185.7 kB, `record` 132.0 kB, the rest smaller (the 11.3 MB OCR worker is a separate asset, as before). `vite.config.ts` is unchanged.
- `npm run validate:glossary`: "135 entries, no problems".
- `npm run check:copy`: 5 files (one per content file), 31 tests passed.
- `npm run check:repo`: `check:repo: 8 of 8 checks passed`.
- Hook files: the check script read all seven files as JSON and found each name once, every hook enabled, the table's triggers, commands and timeouts, and P1 and P2 equal to the contract's code blocks. H3/H4 match `src/content/app-shell.ts`, `src\content\app-shell.ts`, `d:\kiroween\src\content\family-tree.ts` and `D:/kiroween/src/content/nested/x.ts`, but not `.test.ts`, `.property.test.ts`, `.tsx`, `src/contentx/`, `mysrc/content/` or `src/ui/`. H5 matches only the glossary (either separator). H6 matches `r1-colorectal.ts` and `d:\…\r6-diabetes.ts`, but not rule tests, `rules.property.test.ts`, `evaluate.ts`, `r10-x.ts` or a sub-folder. H7 matches the seven write tools and not `read_file`, `web_fetch`, `invoke_sub_agent`, `load_resource`, `tool_call` or `create_artifact`.
- `git status`: only K6 paths, plus the contract (staged before the step) and `.claude/launch.json` (untracked before the step, not opened). The byte-identical saves left no diff. No new dependency, `package-lock.json` unchanged. No commit.
### Each hook firing once (K7)
Times are UTC, from the agent's tool calls, npm's debug logs (`C:\tools\npm-cache\_logs`) and Kiro's log.
- **H7 `Guard protected paths`.** 03:06:34 a probe write to `%TEMP%\kiroween-private\probe.txt` (outside the repo, so a failure could not touch a protected path) was blocked. 03:06:46 trigger: `fs_write` of `d:\kiroween\kickoff\acceptance\guard-test.md`. Result: Kiro answered "Tool "fs_write" was intercepted by PreToolUse hooks before execution" with the guard's stderr, `Guard protected paths: blocked a write to "d:\kiroween\kickoff\acceptance\guard-test.md". …`, and did not run the tool. `Test-Path kickoff\acceptance\guard-test.md` is `False`; the folder holds only the step contracts and results.
- **H3 `Medical-safety review of copy`.** 03:07:22 trigger: `str_replace` of `} as const;` with itself in `src/content/app-shell.ts` (SHA-256 `9B29022B…C4A2AD` before and after). Result: Kiro added P1 with `file_path` `d:\kiroween\src\content\app-shell.ts` to the agent's context. The file holds the title "Ancestors' Warning" and the tagline "The dead left us warnings. We help families read them.", with no health statement, so the agent replied "Copy review: no problems found."
- **H4 `Banned-phrase tests for copy`.** Same save. Result: `npm run check:copy` ran in `d:\kiroween` (npm log `2026-11-24T03_07_23_220Z-debug-0.log`) and exited 1: all five copy test files failed to load with the Vitest double-load error of C1, so no copy test ran. The same command from `D:\kiroween` passes (5 files, 31 tests).
- **H5 `Glossary check`.** 03:12:24 trigger: `str_replace` of the file's first three lines with themselves in `src/data/archaic-terms.json` (SHA-256 `E6B6C1D6…7E5F98` unchanged). Result: `npm run validate:glossary` ran in `d:\kiroween` (npm log `2026-11-24T03_12_24_593Z-debug-0.log`) and exited 0 ("135 entries, no problems").
- **H6 `Rule citation review`.** About 03:13 trigger: `str_replace` of `ruleId: 'R6',` with itself in `src/core/rules/r6-diabetes.ts` (SHA-256 `41E3EE18…1103FA` unchanged). Result: Kiro added P2 with that `file_path`. The agent checked that the only threshold, degree 1, matches the top comment ("a first-degree relative") and the citation section (Table 2.5); the citation keeps its title, organization (American Diabetes Association), year 2026, URL (`https://doi.org/10.2337/dc26-S002`) and section; and `COPY.r6.question` starts "Ask your doctor whether you should be screened for diabetes". Reply: "Rule review: no problems found."
- **H1 `Typecheck and core tests when the agent stops`.** Trigger: the agent ended its turn (after writing this file and `tasks.md`). Result: `npm run typecheck` ran in `d:\kiroween` at 03:33:39 and exited 0 (npm log `2026-11-24T03_33_39_070Z-debug-0.log`). `&&` then ran `npm test -- --run src/core` at 03:33:41, which exited 1 (`2026-11-24T03_33_41_657Z-debug-0.log`): "Failed Suites 43", each with `TypeError: Cannot read properties of undefined (reading 'config')` at its first `describe`, the Vitest double-load of C1, so no core test ran. Because the exit code was 1, Kiro gave the output back to the agent as a hook instruction and the turn went on. The same command from `D:\kiroween` passes (it is part of the 912 tests above).
- **H2 `Repo hygiene when the agent stops`.** Same trigger, after H1. Result: `npm run check:repo` ran in `d:\kiroween` at 03:33:59 and exited 0 (`2026-11-24T03_33_59_080Z-debug-0.log`). The script exits 0 only when all eight checks pass, so this hook passes in Kiro's own environment, git lookup (D1) included.
### Open issue (resolved by Step 09b)
**Resolved by Step 09b:** option (a) was chosen. `npm test` and `npm run check:copy` now start Vitest through `scripts/run-vitest.mjs`, and H4 passed inside Kiro (see "Verification (Step 09b)"). The text below is the Step 09 record.

H1's test half and H4 cannot pass when Kiro runs them on this machine until C1 is fixed, and every fix is outside K6. Options for the owner: (a) run Vitest from the canonical path in the npm scripts, for example a small `scripts/run-vitest.mjs` that resolves its entry with `realpathSync.native` (changes `test` and `check:copy` in `package.json`); (b) change the two hook commands to change to the canonical path first; (c) report the drive-letter double-load to Vitest. The hooks fire as configured; only these two commands fail, and only inside Kiro on Windows.
## Step 09b: Vitest launcher
Fixes C1. Source of truth: `kickoff/acceptance/09b-vitest-launcher.md` (R1, K1–K7). Requirement 16.
### Design
- **Cause, narrowed down in Step 09.** What matters is the drive-letter case of Vitest's entry path, not the working folder: entry `D:\…\vitest.mjs` passes from `d:\kiroween`, while entry `d:\…\vitest.mjs` fails even from `D:\kiroween`. npm builds the entry path from its working folder (`d:\kiroween\node_modules\.bin\vitest.cmd` → `%dp0%\..\vitest\vitest.mjs`), so Vitest's runner loads through `d:\…` while Vite resolves the test files' `import 'vitest'` to the stored path `D:\…`.
- **Fix: `scripts/run-vitest.mjs`**, about 40 lines, built-ins only (`node:child_process`, `node:fs`, `node:path`):
  1. `root = realpathSync.native(process.cwd())` asks the operating system for the stored path (`d:\kiroween` → `D:\kiroween`; it also expands 8.3 short names).
  2. `entry = join(root, 'node_modules', 'vitest', 'vitest.mjs')`; if `existsSync(entry)` is false, stderr `run-vitest: Vitest was not found at <entry> …` and exit 1.
  3. `spawn(process.execPath, [entry, ...process.argv.slice(2)], { cwd: root, env: process.env, stdio: 'inherit', shell: false })`. With no shell, Node hands the argument list to the child directly (on Windows libuv quotes each argument for `CreateProcess`, and Node in the child parses it back), so `a b`, `&`, `%OS%`, quotes and backslashes arrive unchanged.
  4. On `exit` with a code: `process.exitCode = code`. On `exit` with a signal (or no code): stderr `run-vitest: Vitest was ended by <signal>.` and exit 1. On `error` (could not start): stderr with the message and exit 1. A flag makes sure only the first of these counts.
- **Scripts.** `"test": "node scripts/run-vitest.mjs"` and `"check:copy": "node scripts/run-vitest.mjs run copy"`. `npm test -- --run src/core` becomes `node scripts/run-vitest.mjs --run src/core`, so H1's and H4's commands in `.kiro/hooks/` stay as they are. `npm test` without arguments still starts watch mode, because stdin is inherited.
- **Tests (`scripts/run-vitest.test.ts`).** A stand-in `node_modules/vitest/vitest.mjs` in a temporary folder echoes its arguments, working folder, one environment variable and stdin as JSON and exits with a code taken from the environment. It checks pass-through of odd arguments (spaces, `&`, `%OS%`, quotes, trailing backslashes, `|`, `^`, `<x>`, an empty string, non-ASCII), exit codes 0, 1, 3 and 42, the stored-path working folder (started from a lower-case drive on Windows), environment and stdin, the missing entry, and, outside Windows, a signal. The real Vitest is only started with a file filter: `run __no_such_test_file__ "a b" & %OS%` (exit 1, and Vitest prints `filter: __no_such_test_file__, a b, &, %OS%`), and on Windows from the lower-case repo path `run src/ui/app-shell-copy` and `npm run check:copy`. Child runs get the environment without Vitest's own `VITEST*` variables and colours.
### Correctness Properties (Step 09b)
### Property L1: Arguments and exit code pass through
*For any* list of arguments built from letters, spaces and the characters `&%^|<>"'\=-_.:;!()é漢` (including empty strings), and any exit code from 0 to 125, the program started by the launcher receives exactly that list in order, and the launcher exits with that code.
**Validates: Requirements 16.3, 16.4.** fast-check, 12 runs against the stand-in (each run starts two Node processes).
### Property L2: Vitest always starts from the stored path
*For any* working folder that differs from its stored form only in letter case or short names, the launched program's working folder is `realpathSync.native` of it, and its entry is under that path. So from `d:\kiroween` the runner and the test files load Vitest through the same `D:\kiroween\…` path, and no test file fails with the double-load error.
**Validates: Requirements 16.1, 16.8.** Checked with the stand-in from a lower-case temporary folder, and with the real Vitest from the lower-case repo path (its `RUN v5.1.1 D:/kiroween` line and a passing file).
### Contract issues (Step 09b)
- **B1 The working folder, not the script's folder.** R1 takes `process.cwd()`, so the launcher only finds Vitest when started from the package root. npm always runs scripts there; started from another folder it exits 1 and names the path it tried.
- **B2 Signals.** R1 does not ask for forwarding, so the launcher forwards none. In a terminal, Ctrl+C reaches both processes anyway. On Windows a killed child has no signal name, and its exit code is passed on as Vitest's. The signal case is therefore tested only outside Windows.
- **B3 "Could not start".** Read as the child's `error` event, for example when `process.execPath` cannot be run. A missing entry is caught before, by `existsSync` (step 2).
- **B4 What realpath also changes.** Besides the drive letter, `realpathSync.native` expands 8.3 short names and resolves links and junctions of the working folder. That is the path the test files resolve to as well, so it is the right one.
- **B5 Requirement 13.3 of Step 09** named `"check:copy": "vitest run copy"`; Step 09b replaces it, as K4 says.
## Verification (Step 09b)
Date 2026-11-24, times UTC.
### Commands (K7)
Run from a PowerShell in `D:\kiroween`, all exit 0:
- `npm run typecheck`.
- `npm test -- --run`: 60 files, 920 tests passed and 1 skipped (the signal case, skipped on Windows). The new file `scripts/run-vitest.test.ts` has 9 tests (8 run here).
- `npm run build`: no 500 kB warning; chunks `index` 369.6 kB, `engine` 185.7 kB, `record` 132.0 kB, as in Step 09.
- `npm run validate:glossary`: "135 entries, no problems".
- `npm run check:copy`: 5 files, 31 tests passed.
- `npm run check:repo`: `check:repo: 8 of 8 checks passed`.
### The lower-case proof (K7)
Both started from Node with `spawnSync(command, { cwd: 'd:\\kiroween', shell: true })` (PowerShell would correct the drive letter):
- `npm run check:copy` → exit 0 in 8 s. Output: `> node scripts/run-vitest.mjs run copy`, `RUN v5.1.1 D:/kiroween`, `Test Files 5 passed (5)`, `Tests 31 passed (31)`. npm log `2026-11-24T04_23_04_205Z-debug-0.log`: `verbose cwd d:\kiroween`, `verbose exit 0`.
- `npm run typecheck && npm test -- --run src/core` (H1's command) → exit 0 in 47 s. `typecheck` passed (npm log `2026-11-24T04_23_12_130Z-debug-0.log`, `verbose cwd d:\kiroween`, `verbose exit 0`); then `> node scripts/run-vitest.mjs --run src/core`, `RUN v5.1.1 D:/kiroween`, `Test Files 43 passed (43)`, `Tests 793 passed (793)` (npm log `2026-11-24T04_23_17_362Z-debug-0.log`, `verbose cwd d:\kiroween`, `verbose exit 0`). In Step 09 the same command failed all 43 files.
- The unit tests repeat both from the lower-case repo path (`npm run check:copy` and the launcher started directly), and they pass.
### H4 inside Kiro (K7)
- Trigger: at 04:26:17, a `str_replace` of `} as const;` with itself in `src/content/app-shell.ts`. SHA-256 `9B29022BC874EC3BAFC52889B7FC90F17C991A91DF67CE3CD018F3B2F2C4A2AD` before and after, and `git status` shows no change to the file.
- H3 fired too: Kiro added P1 for `d:\kiroween\src\content\app-shell.ts`, and the agent replied "Copy review: no problems found." (the file holds only the title and the tagline).
- H4 ran `npm run check:copy` and **exited 0**. npm log `2026-11-24T04_26_17_470Z-debug-0.log`:
  ```
  13 verbose cwd d:\kiroween
  17 verbose exit 0
  ```
  In Step 09 the same hook exited 1 (`2026-11-24T03_07_23_220Z-debug-0.log`).
### H1 and H2
They run by themselves when this turn ends, after `STEP09B_DONE` is created; their npm logs are checked afterwards. H1 now runs the command that passed from `d:\kiroween` above.
### Scope
`git status`: `.kiro/specs/kiro-hooks/`, `scripts/run-vitest.mjs`, `scripts/run-vitest.test.ts`, the two `package.json` scripts and one line in `structure.md`, on top of Step 09's uncommitted files. `.kiro/hooks/` unchanged. No new dependency, `package-lock.json` unchanged. No commit.
