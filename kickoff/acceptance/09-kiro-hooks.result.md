# Step 09 — kiro-hooks: acceptance result

> 中文说明：第 9 步"给 Kiro 装上自动 hook"**验收通过**（2026-11-24 Beijing），但还有一个问题没解决，留给 Step 09b。
> - 7 个 hook 都建好了，每个都实际触发过一次。拦截 hook 真的拦下了往验收合同文件夹写文件的操作。
> - 正式测试 912 个全过。我的隐藏测试 379 个全过：Step 09 新增 23 个，另外 356 个是 Step 02–08 的回归测试。
> - 拦截脚本和我的参考实现在 20 万条随机路径上判断完全一致；它从不漏掉一个目标路径，嵌套数组里的路径也会拦，比参考实现更严。
> - **还没解决的问题（C1）：** Kiro 运行 hook 时用的是小写盘符 `d:\kiroween`。在这种路径下 Vitest 会被加载两次，所有测试文件都加载失败。所以 H1 的测试部分和 H4 在 Kiro 里一直报错，起不到把关作用。修复要改的文件超出了这一步允许的范围，所以 Kiro 只报告了问题，没有动手修。我复现了这个问题，也试出了修法，见文末。

**Verdict: ACCEPTED, with one open issue (C1) for Step 09b.** Kiro finished at 11:34 Beijing; verified against baseline `ac709db` plus the staged contract.

## K — how it was built
| ID | Result | Evidence |
|---|---|---|
| K1 | PASS | `.kiro/specs/kiro-hooks/`: `requirements.md` (EARS, 54 WHEN/SHALL lines), `design.md` (Kiro version and hook format, Correctness Properties G1–G5, R1 and H, "Contract issues found" C1–C16, Decisions D1–D7, Verification), `tasks.md` (6 checked, 0 open). |
| K2 | PASS | Seven files `.kiro/hooks/h1-…json` to `h7-…json`, created with Kiro's own `createHook` tool. Kiro IDE 1.4.236, `{"version":"v1","hooks":[…]}` format. Each name appears once, each hook says `"enabled": true`. Triggers: `Stop` (H1, H2), `PostFileSave` (H3–H6), `PreToolUse` (H7). The file matchers accept both separators (`[\\/]`) and absolute Windows paths; they leave out `*.test.ts`, `*.property.test.ts` and `.tsx`. H1 and H4 carry their timeout both on the hook and in `action` (D2: `createHook` writes only the latter, the loader reads the former). P1 and P2 are word for word. |
| K3 | PASS | `scripts/check-repo.mjs` and `scripts/hooks/guard-paths.mjs`, plain ESM, Node built-ins only. Tests: `scripts/check-repo.test.ts` (21 tests on 56 temporary git repos), `scripts/hooks/guard-paths.test.ts` and `guard-paths.property.test.ts` (26 tests, properties G1–G5 with fast-check). |
| K4 | PASS | `package.json` gains exactly `"license": "MIT"`, `check:copy` and `check:repo`. `src/ui/app-shell-copy.test.ts` added; all five `src/content/` files now have a `*copy*.test.ts` that uses `BANNED_PHRASES`. |
| K5 | PASS | No new dependency, `package-lock.json` unchanged. `structure.md` gains the `hooks/` line and the `scripts/` lines only. |
| K6 | PASS | Changed: `structure.md`, `package.json`. New: the hook files, the spec, the two scripts, their three tests, `app-shell-copy.test.ts`. `src/content/`, `src/data/` and `src/core/rules/` have no diff after the byte-identical saves. `kickoff/acceptance/guard-test.md` does not exist. `.claude/` and `.vercel/` were not touched. No commit. |
| K7 | PASS* | All six commands pass (below). Each hook fired once and is recorded in `design.md` → "Verification". *H1's test half and H4 fired but failed inside Kiro because of C1; the contract asked for each hook to fire and be recorded, which it was. |

Commands, run by me from `D:\kiroween`:

| Command | Result |
|---|---|
| `npm run typecheck` | exit 0 |
| `npm test -- --run` | 59 files, **912 tests** passed (862 before) |
| `npm run build` | exit 0, **no 500 kB warning**; `index` 369.59 kB, `engine` 185.72 kB, `record` 131.98 kB |
| `npm run validate:glossary` | 135 entries, no problems |
| `npm run check:copy` | 5 files, 31 tests passed |
| `npm run check:repo` | `check:repo: 8 of 8 checks passed` |

## Each hook firing (Kiro's evidence, design.md → Verification)
| Hook | What triggered it | What it did |
|---|---|---|
| H7 Guard protected paths | `fs_write` of `kickoff\acceptance\guard-test.md` | Blocked, with the guard's message. The file does not exist. |
| H3 Medical-safety review of copy | byte-identical `str_replace` in `src/content/app-shell.ts` | P1 was added to the agent's context; reply "Copy review: no problems found." |
| H4 Banned-phrase tests for copy | same save | `npm run check:copy` ran and **exited 1** (C1: every copy test file failed to load). |
| H5 Glossary check | byte-identical `str_replace` in `src/data/archaic-terms.json` | `npm run validate:glossary` exited 0. |
| H6 Rule citation review | byte-identical `str_replace` in `src/core/rules/r6-diabetes.ts` | P2 was added; the agent checked degree 1, the ADA 2026 citation and "Ask your doctor"; reply "Rule review: no problems found." |
| H1 Typecheck and core tests | end of the agent's turn | `npm run typecheck` exited 0; `npm test -- --run src/core` **exited 1** (C1: 43 suites failed to load). |
| H2 Repo hygiene | end of the agent's turn | `npm run check:repo` exited 0 in Kiro's own shell (git found via D1). |

Kiro learned the stdin shapes, tool names and Stop behaviour with four temporary probe hooks and deleted them and their log afterwards (D3); none remains in `.kiro/hooks/`.

## Hidden suites (copied in only while verifying, then removed)
| Suite | Tests | Result |
|---|---|---|
| `acc09.check-repo.test.ts`: R1 on temporary repos (clean, each check failing, licences, secrets, headers, arguments, default root) | 9 | PASS |
| `acc09.guard.test.ts`: `isProtectedPath`, `targetPaths`, the command on stdin | 3 | PASS |
| `acc09.hooks.test.ts`: each hook by exact name (command or prompt, topic, trigger, enabled), `package.json`, a copy test per content file, `check:repo` on this repo | 11 | PASS |
| `acc02`–`acc08` (regression) | 356 | PASS |
| **Total** | **379** | **379 / 379** |

Differential runs of `guard-paths.mjs` against my reference:

| What was compared | Runs | Result |
|---|---|---|
| `isProtectedPath` on random paths (protected names, look-alikes, `.`, `..`, drive letters, mixed separators and case) under four roots | 200 000 | identical |
| `targetPaths` on random nested tool inputs | 100 000 | Kiro never misses a target the reference finds. It also returns strings in arrays nested inside a list key (`paths: [["a"]]`), which the reference skips: stricter, and allowed by the wording. |

Two edge cases differ by design and are recorded by Kiro: an empty-string `root` strips a leading `/` (C4, literal wording), and a path is not trimmed before normalising (my reference trims). Neither can happen in use, since the root is always the working folder and tool paths have no leading spaces.

## Contract issues worth keeping
- **C1 Vitest double-load from a lower-case drive (open).** I reproduced it: `npm run check:copy` started with cwd `d:\kiroween` → 5 files fail with `TypeError: Cannot read properties of undefined (reading 'config')`; the same from `D:\kiroween` → 31 tests pass. PowerShell canonicalises the cwd, so it never shows from a normal terminal, only when Kiro starts a hook. Fix tried and working: a launcher that runs `node_modules/vitest/vitest.mjs` from `realpathSync.native(process.cwd())`; from `d:\kiroween` it passes `run copy` (31 tests) and `run src/core/rules` (103 tests). It needs `package.json`'s `test` and `check:copy` to change, which K4/K6 did not allow → **Step 09b**.
- **C2** The guard cannot see inside shell commands (they have no path key). Accepted: the steering and the contracts still forbid it, and the guard covers every file tool.
- **D1** Shells started by Kiro on this machine have no git on `PATH`; `check-repo.mjs` also looks in the usual Windows install folders.
- **D2** `createHook` writes `timeout` only inside `action`, which this Kiro version's loader ignores; the files carry it on the hook too.

## Next
Step 09b: the canonical-path Vitest launcher, so H1 and H4 really run their tests inside Kiro. **Done and accepted the same day**: see `09b-vitest-launcher.result.md`.
