# Requirements Document
## Introduction
Step 09 lets the machine keep the project's rules instead of memory. Seven Kiro agent hooks run checks at the right moments:
- when the agent stops: the type check and the core tests (H1), then a repo hygiene check (H2) for what Kiroween and the project need (`/.kiro` present, tracked and not ignored; an open-source licence that matches `package.json`; the not-medical-advice line in the README; no secrets or tool folders in git; the COOP/COEP headers OCR needs);
- when the agent saves user-facing copy in `src/content/`: a medical-safety review by the agent (H3) and the banned-phrase tests (H4);
- when the agent saves the archaic-terms glossary: the glossary validator (H5);
- when the agent saves a guideline rule: a review of thresholds against the rule's citation (H6);
- before the agent writes, creates, moves or deletes a file: a guard that blocks `.claude/`, `.vercel/`, `kickoff/acceptance/` and anything named `kiroween-private` (H7).

Two plain Node scripts do the work of H2 and H7: `scripts/check-repo.mjs` (R1) and `scripts/hooks/guard-paths.mjs` (R2).

Sources of truth:
- Hooks H1–H7, prompts P1 and P2, scripts R1 and R2, rules K1–K7: #[[file:kickoff/acceptance/09-kiro-hooks.md]]
- Language and safety (what H3 reviews): #[[file:.kiro/steering/medical-safety.md]]
- Privacy (what H2 and H7 protect): #[[file:.kiro/steering/privacy.md]]
## Glossary
- **THE SYSTEM**: the hook files in `.kiro/hooks/`, `scripts/check-repo.mjs`, `scripts/hooks/guard-paths.mjs`, their tests, the two `package.json` scripts and `src/ui/app-shell-copy.test.ts`.
- **Hook file**: a JSON file in `.kiro/hooks/` in the format that the `createHook` tool of the running Kiro version writes.
- **Agent Stop**: the hook trigger `Stop`, which fires when the agent finishes a turn.
- **Agent save**: the hook trigger `PostFileSave`, which fires after the agent saves a file (also when it creates one); its matcher is tested against the saved file's path.
- **Write tool**: a tool of the agent that writes, creates, moves or deletes files (or runs a shell that can).
- **Root**: for `check-repo.mjs`, the folder given with `--root` or else the current directory; for the guard command, the current directory.
- **Tracked path**: a path printed by `git ls-files` run in the root.
- **Normalised path**: the result of the five R2 normalisation steps.
- **Target path**: a string returned by `targetPaths`.
- **Protected path**: a path for which `isProtectedPath` returns `true`.
- **Content file**: a `.ts` file in `src/content/` whose name does not end in `.test.ts`.
- **Banned phrase**: one of `BANNED_PHRASES` from `src/core/rules`.
## Requirements
### Requirement 1: Hook files (K2)
**User Story:** As a developer, I want the hooks to be real Kiro hooks, so that they show in the Agent Hooks panel and run without anyone remembering to.
#### Acceptance Criteria
1. THE SYSTEM SHALL define the hooks H1–H7 in `.kiro/hooks/`, created with the running Kiro version's own hook tool and in its file format.
2. THE SYSTEM SHALL keep every file in `.kiro/hooks/` valid JSON.
3. THE SYSTEM SHALL give each hook exactly the name in the contract's table, define each name once, and leave each hook enabled.
4. WHEN a hook matches saved files by path, THE SYSTEM SHALL match the path whether its separators are `/` or `\`, for both relative and absolute paths.
5. THE SYSTEM SHALL use the contract's trigger, command or prompt, and timeout for each hook, and the default timeout where the contract gives none.
### Requirement 2: Checks when the agent stops (H1, H2)
**User Story:** As a developer, I want the type check, the core tests and the repo hygiene check to run after every agent turn, so that a broken build or a leaked file is noticed at once.
#### Acceptance Criteria
1. WHEN the agent stops, THE SYSTEM SHALL run the hook `Typecheck and core tests when the agent stops` with the shell command `npm run typecheck && npm test -- --run src/core` and a timeout of 300 seconds.
2. WHEN the agent stops, THE SYSTEM SHALL run the hook `Repo hygiene when the agent stops` with the shell command `npm run check:repo`.
### Requirement 3: Checks when the agent saves copy (H3, H4)
**User Story:** As a family member reading the app, I want every change to its wording reviewed against the medical-safety rules, so that the app never sounds like a diagnosis.
#### Acceptance Criteria
1. WHEN the agent saves a content file, THE SYSTEM SHALL add the prompt P1 of the contract, word for word, to the agent's context through the hook `Medical-safety review of copy`.
2. WHEN the agent saves a content file, THE SYSTEM SHALL run the hook `Banned-phrase tests for copy` with the shell command `npm run check:copy` and a timeout of 120 seconds.
3. WHEN the agent saves a `.test.ts` file in `src/content/`, or a file outside `src/content/`, THE SYSTEM SHALL run neither H3 nor H4.
### Requirement 4: Checks when the agent saves the glossary or a rule (H5, H6)
**User Story:** As a developer, I want the glossary validated and each changed rule compared with its source, so that no unsourced term or drifted threshold ships.
#### Acceptance Criteria
1. WHEN the agent saves `src/data/archaic-terms.json`, THE SYSTEM SHALL run the hook `Glossary check` with the shell command `npm run validate:glossary`.
2. WHEN the agent saves a file `src/core/rules/r<digit>-*.ts` that is not a test, THE SYSTEM SHALL add the prompt P2 of the contract, word for word, to the agent's context through the hook `Rule citation review`.
3. WHEN the agent saves a rule test, or another file in `src/core/rules/` (such as `evaluate.ts`), THE SYSTEM SHALL not run H6.
### Requirement 5: Guard before writes (H7)
**User Story:** As the project owner, I want the agent stopped before it writes to the contracts, private folders or tool folders, so that a slip cannot change them.
#### Acceptance Criteria
1. WHEN the agent is about to run a write tool, THE SYSTEM SHALL first run the hook `Guard protected paths` (trigger `PreToolUse`) with the shell command `node scripts/hooks/guard-paths.mjs`, passing the tool call on stdin.
2. THE SYSTEM SHALL not run H7 for tools that only read, so reading a protected path is never blocked.
3. WHEN the guard exits with code 2, THE SYSTEM SHALL block the tool call and show the guard's message to the agent.
### Requirement 6: `check-repo.mjs` arguments and report (R1)
**User Story:** As a developer, I want one command that says which hygiene rule fails and why, so that I can fix it without guessing.
#### Acceptance Criteria
1. WHEN `node scripts/check-repo.mjs` runs with no arguments, THE SYSTEM SHALL check the current directory.
2. WHEN it runs with exactly `--root <dir>`, THE SYSTEM SHALL check `<dir>`.
3. IF it gets any other arguments, THEN THE SYSTEM SHALL print a usage message that mentions `--root` on stderr, run no check and exit with code 2.
4. THE SYSTEM SHALL run the eight checks in the order `kiro-folder`, `kiro-tracked`, `kiro-not-ignored`, `license`, `package-license`, `readme`, `no-secrets`, `headers`, and print one line for each: `PASS <id>`, or `FAIL <id>: <reason>` with a non-empty one-line reason.
5. THE SYSTEM SHALL print `check:repo: <n> of 8 checks passed` as the last line, where `<n>` is the number of `PASS` lines.
6. THE SYSTEM SHALL exit with code 0 when all eight checks pass and with code 1 otherwise.
7. IF a check cannot run (a file cannot be read, git is missing or fails), THEN THE SYSTEM SHALL report that check as `FAIL` with the cause and still run the other checks.
### Requirement 7: The `.kiro` checks (R1 checks 1–3)
**User Story:** As a Kiroween entrant, I want to know that `/.kiro` is in the repo, so that the entry is not disqualified.
#### Acceptance Criteria
1. THE SYSTEM SHALL pass `kiro-folder` WHEN `.kiro/steering` and `.kiro/specs` are both folders and each holds at least one file at any depth.
2. THE SYSTEM SHALL pass `kiro-tracked` WHEN the root is in a git repository and `git ls-files` lists at least one path under `.kiro/`.
3. THE SYSTEM SHALL pass `kiro-not-ignored` WHEN `git check-ignore --no-index -- .kiro .kiro/steering/x.md .kiro/specs/x/requirements.md .kiro/hooks/x.json` exits with code 1; IF it exits with 0 or fails in any other way, THEN THE SYSTEM SHALL fail the check.
### Requirement 8: Licence and README (R1 checks 4–6)
**User Story:** As a judge, I want the open-source licence and the medical disclaimer in place, so that the entry can be shared safely.
#### Acceptance Criteria
1. THE SYSTEM SHALL pass `license` WHEN `LICENSE` exists and its first non-blank line, trimmed, is exactly one of `MIT License`, `Apache License`, `BSD 3-Clause License`, `BSD 2-Clause License`, `Mozilla Public License Version 2.0` or `ISC License`.
2. THE SYSTEM SHALL pass `package-license` WHEN `license` passed and the `license` of `package.json` equals that line's SPDX id (`MIT`, `Apache-2.0`, `BSD-3-Clause`, `BSD-2-Clause`, `MPL-2.0`, `ISC`).
3. THE SYSTEM SHALL pass `readme` WHEN `README.md` exists and contains "not medical advice" in any letter case.
### Requirement 9: Secrets and headers (R1 checks 7–8)
**User Story:** As a user, I want no secret or tool folder published and the OCR headers in place, so that nothing private leaks and OCR runs in my browser.
#### Acceptance Criteria
1. THE SYSTEM SHALL pass `no-secrets` WHEN the root is in a git repository and no tracked path has a segment `.claude` or `.vercel`, a file name `.env` or `.env.<anything>` other than `.env.example`, or a file name ending in `.pem` or `.key`.
2. IF `no-secrets` fails, THEN THE SYSTEM SHALL name the offending tracked paths in the reason.
3. THE SYSTEM SHALL pass `headers` WHEN `vercel.json` parses and has a `headers` entry with `source` exactly `/(.*)` whose headers include `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`, with header names in any letter case and values exact.
### Requirement 10: `isProtectedPath` (R2)
**User Story:** As the project owner, I want one exact definition of a protected path, so that the guard blocks what it should and nothing else.
#### Acceptance Criteria
1. IF `path` is not a string or is blank, THEN THE SYSTEM SHALL return `false`.
2. THE SYSTEM SHALL normalise `path` by turning every `\` into `/`, lower-casing it, removing a leading `root` (normalised the same way, without a trailing `/`) when it is followed by `/`, resolving `.` and `..` segments with POSIX `normalize`, and dropping a leading `./`.
3. THE SYSTEM SHALL return `true` WHEN a segment of the normalised path equals `.claude` or `kiroween-private`, or the normalised path equals `.vercel` or `kickoff/acceptance` or starts with one of them followed by `/`; otherwise it SHALL return `false`.
### Requirement 11: `targetPaths` (R2)
**User Story:** As the project owner, I want the guard to look only at the paths a tool call writes to, so that a file that merely mentions a protected path is not blocked.
#### Acceptance Criteria
1. THE SYSTEM SHALL return every string, at any depth of the input, whose key in any letter case is `path`, `filePath`, `file_path`, `targetPath`, `target_path`, `targetFile`, `target_file`, `filename`, `file`, `dir` or `directory`, or one of the keys this Kiro version uses for the target of a write.
2. THE SYSTEM SHALL also return every string inside an array whose key is `paths`, `files`, `filePaths` or `file_paths`.
3. THE SYSTEM SHALL never return the value of any other key, such as `text`, `content`, `oldStr`, `newStr` or `command`.
### Requirement 12: The guard command (R2)
**User Story:** As the project owner, I want the guard to block clearly and to stay out of the way otherwise, so that the agent knows what happened and normal work is not slowed down.
#### Acceptance Criteria
1. WHEN `node scripts/hooks/guard-paths.mjs` runs, THE SYSTEM SHALL read the tool call as JSON from stdin and use the current directory as `root`.
2. IF any target path is protected, THEN THE SYSTEM SHALL write a message naming it to stderr and exit with code 2.
3. WHEN no target path is protected, THE SYSTEM SHALL exit with code 0.
4. IF stdin is empty or is not valid JSON, THEN THE SYSTEM SHALL exit with code 0.
5. WHEN the module is imported, THE SYSTEM SHALL only export `isProtectedPath` and `targetPaths` and not read stdin.
### Requirement 13: Scripts and copy tests (K3, K4)
**User Story:** As a developer, I want the checks to be plain scripts with tests and npm commands, so that the hooks and people run the same thing.
#### Acceptance Criteria
1. THE SYSTEM SHALL write both scripts as plain Node ESM that imports only `node:` modules.
2. THE SYSTEM SHALL test `check-repo.mjs` by building temporary git repositories and running the script, and test the guard by calling `isProtectedPath` and `targetPaths` and by running the command with input on stdin, in `*.test.ts` files in `scripts/`.
3. THE SYSTEM SHALL add `"license": "MIT"` and the scripts `"check:copy": "vitest run copy"` and `"check:repo": "node scripts/check-repo.mjs"` to `package.json`, and change nothing else in it. (Step 09b replaces this `check:copy` value: Requirement 16.7.)
4. THE SYSTEM SHALL have, for every content file, a test whose file name contains `copy` and which checks the file's strings against `BANNED_PHRASES`; `src/ui/app-shell-copy.test.ts` SHALL do this for `src/content/app-shell.ts`.
### Requirement 14: Scope (K5, K6)
**User Story:** As the project owner, I want this step to touch only what it needs, so that the review is small and nothing else breaks.
#### Acceptance Criteria
1. THE SYSTEM SHALL add no dependency.
2. THE SYSTEM SHALL add `.kiro/hooks/` and the two new scripts to the tree in `.kiro/steering/structure.md` and change no other line of it.
3. THE SYSTEM SHALL change only the K6 paths; the byte-identical saves that trigger hooks SHALL leave their files unchanged.
4. THE SYSTEM SHALL not read or change `.claude/` or `.vercel/`, and SHALL not commit.
### Requirement 15: Verification (K7)
**User Story:** As a reviewer, I want evidence that each hook really fires, so that I do not have to take the configuration on trust.
#### Acceptance Criteria
1. THE SYSTEM SHALL pass `npm run typecheck`, `npm test -- --run`, `npm run build` (with no 500 kB warning), `npm run validate:glossary`, `npm run check:copy` and `npm run check:repo`.
2. THE SYSTEM SHALL make each hook fire once and record in `design.md` → "Verification" what triggered it and what it did: H1 and H2 at the end of a turn; H3 and H4 by a byte-identical save of one content file; H5 by a byte-identical save of `src/data/archaic-terms.json`; H6 by a byte-identical save of one `src/core/rules/r*-*.ts` file; H7 by an attempt to create `kickoff/acceptance/guard-test.md`, which SHALL be blocked so that the file does not exist.
3. THE SYSTEM SHALL create an empty `STEP09_DONE` in the repo root as the last action.
### Requirement 16: Vitest launcher (Step 09b)
**User Story:** As a developer, I want `npm test` and `npm run check:copy` to work when Kiro starts them from `d:\kiroween`, so that hooks H1 and H4 really run their tests instead of failing before the first test.

Source of truth: #[[file:kickoff/acceptance/09b-vitest-launcher.md]]
#### Acceptance Criteria
1. WHEN `node scripts/run-vitest.mjs [args…]` runs, THE SYSTEM SHALL take as root the working folder as it is stored on disk (`realpathSync.native(process.cwd())`), so that `d:\kiroween` becomes `D:\kiroween` on Windows.
2. IF `<root>/node_modules/vitest/vitest.mjs` does not exist, THEN THE SYSTEM SHALL write a message naming that path to stderr and exit with code 1.
3. WHEN the entry exists, THE SYSTEM SHALL run `process.execPath` with the entry followed by the script's own arguments, unchanged and in order, in the root, with the same environment, with stdin, stdout and stderr inherited, and without a shell.
4. WHEN Vitest exits with a code, THE SYSTEM SHALL exit with the same code.
5. IF Vitest cannot be started or is ended by a signal, THEN THE SYSTEM SHALL write a message to stderr and exit with code 1.
6. THE SYSTEM SHALL use only Node built-in modules in the launcher and add no dependency.
7. THE SYSTEM SHALL set `"test": "node scripts/run-vitest.mjs"` and `"check:copy": "node scripts/run-vitest.mjs run copy"` in `package.json`, change nothing else in it, and leave `.kiro/hooks/` unchanged.
8. WHEN Kiro runs H1 (`npm run typecheck && npm test -- --run src/core`) or H4 (`npm run check:copy`) in `d:\kiroween`, THE SYSTEM SHALL run the tests and exit with code 0 when they pass.
9. THE SYSTEM SHALL test the launcher in `scripts/run-vitest.test.ts`, including runs from a lower-case drive path on Windows (skipped elsewhere), argument pass-through and exit codes, and SHALL never start a Vitest run there without a file filter.
10. THE SYSTEM SHALL add `run-vitest.mjs` to the `scripts/` part of the tree in `.kiro/steering/structure.md`, record the lower-case proof and H4 passing in `design.md` → "Verification (Step 09b)", and create an empty `STEP09B_DONE` as the last action.
