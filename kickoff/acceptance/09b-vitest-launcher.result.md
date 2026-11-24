# Step 09b — vitest-launcher: acceptance result

> 中文说明：第 9b 步**验收通过**（2026-11-24 Beijing）。Step 09 留下的问题 C1 已修好，7 个 hook 现在在 Kiro 里全部真正起作用。
> - Kiro 这一轮结束时自动触发了 H1 和 H2，用的是小写路径 `d:\kiroween`，三条命令全部退出码 0：类型检查、核心测试、仓库卫生检查。Step 09 时核心测试在同样的位置是退出码 1。
> - H4（禁用词测试）在 Kiro 里再次触发，这次也通过了。
> - 正式测试 920 个通过，另有 1 个只在非 Windows 系统上运行、这里跳过。我的隐藏测试 385 个全过。
> - 我自己也从小写路径跑过：copy 测试 31 个、H1 的核心测试 793 个都通过。

**Verdict: ACCEPTED.** Kiro finished at 12:29 Beijing; verified against Step 09's staged state plus the staged 09b contract.

## K — how it was built
| ID | Result | Evidence |
|---|---|---|
| K1 | PASS | `.kiro/specs/kiro-hooks/` updated, nothing removed. `requirements.md`: Requirement 16 (10 EARS criteria); Requirement 13.3 notes it was replaced. `design.md`: section "Step 09b: Vitest launcher" (design, Correctness Properties L1 and L2, contract issues B1–B5), C1 and the open issue marked resolved, "Verification (Step 09b)". `tasks.md`: task 7 with 7.1–7.5, all checked. |
| K2 | PASS | `scripts/run-vitest.mjs`: `realpathSync.native(process.cwd())`, `existsSync` check on the entry, `spawn(process.execPath, [entry, ...args], { cwd: root, env, stdio: 'inherit', shell: false })`, Vitest's exit code passed on, exit 1 with a message on a start error or a signal. Imports `node:child_process`, `node:fs` and `node:path` only. |
| K3 | PASS | `scripts/run-vitest.test.ts`: 9 tests (8 run on Windows). A stand-in Vitest echoes its arguments, folder, environment and stdin. Property L1 uses fast-check over odd characters and exit codes. The real Vitest runs only with a file filter: a no-match run with arguments `a b`, `&` and `%OS%`, and on Windows `run src/ui/app-shell-copy` and `npm run check:copy` from the lower-case repo path. |
| K4 | PASS | `package.json`: exactly `test` → `node scripts/run-vitest.mjs` and `check:copy` → `node scripts/run-vitest.mjs run copy`. `.kiro/hooks/` has no diff. |
| K5 | PASS | No new dependency. `structure.md` gains the `run-vitest.mjs` line only. |
| K6 | PASS | Changed only the spec, the launcher and its test, the two scripts and the one structure line. `src/` has no diff after the byte-identical save. `.claude/` and `.vercel/` were not touched. No commit. |
| K7 | PASS | Six commands pass (below). The lower-case proof, H4 inside Kiro, and the npm log lines are recorded in `design.md`. `STEP09B_DONE` was created last. |

Commands, run by me:

| Command | From `D:\kiroween` | From `d:\kiroween` (started by Node) |
|---|---|---|
| `npm run typecheck` | exit 0 | exit 0 |
| `npm test -- --run` | 60 files, **920 passed**, 1 skipped (the signal case, not on Windows) | — |
| `npm test -- --run src/core` (H1) | — | 43 files, **793 passed**, exit 0 |
| `npm run build` | exit 0, **no 500 kB warning**; `index` 369.59 kB, `engine` 185.72 kB, `record` 131.98 kB | — |
| `npm run validate:glossary` | 135 entries, no problems | — |
| `npm run check:copy` (H4) | 5 files, 31 passed | 5 files, **31 passed**, exit 0 |
| `npm run check:repo` (H2) | 8 of 8 checks passed | — |

## The hooks inside Kiro (npm debug logs, copied when Kiro finished)
| Time (Beijing) | Hook | Command | `verbose cwd` | `verbose exit` |
|---|---|---|---|---|
| 12:26:17 | H4, after a byte-identical save of `src/content/app-shell.ts` | `npm run check:copy` | `d:\kiroween` | **0** (Step 09: 1) |
| 12:29:16 | H1, end of Kiro's turn | `npm run typecheck` | `d:\kiroween` | 0 |
| 12:29:20 | H1, end of Kiro's turn | `npm test -- --run src/core` | `d:\kiroween` | **0** (Step 09: 1) |
| 12:30:01 | H2, end of Kiro's turn | `npm run check:repo` | `d:\kiroween` | 0 |

`STEP09B_DONE` is stamped 12:29:01, so the last three are the Stop hooks that ran after Kiro's last action. H3 fired on the same save as H4 and replied "Copy review: no problems found."

## Hidden suites (copied in only while verifying, then removed)
| Suite | Tests | Result |
|---|---|---|
| `acc09b.run-vitest.test.ts`: the `package.json` scripts, built-in imports and no shell, `check:copy` and H1's command from `d:\kiroween`, arguments with spaces, `&` and `%OS%`, exit codes, the launcher started directly from `d:\kiroween` | 6 | PASS |
| `acc09.*` (Step 09, the hook suite updated for the new `check:copy`) | 23 | PASS |
| `acc02`–`acc08` (regression) | 356 | PASS |
| **Total** | **385** | **385 / 385** |

Before Kiro started, the suite passed on my reference (29 / 29 for the Step 09 and 09b files) and caught all 6 planted bugs: no realpath, non-native realpath, exit code always 0, a shell command line, the entry built from the cwd as given, `package.json` unchanged.

**A defect in my own test, fixed during verification.** The first run had 1 failure: my import check also matched the words "`import 'vitest'`" in a comment of Kiro's launcher. Kiro's real imports are `node:` only. I changed the check to read only import statements at the start of a line. After the fix it passes on Kiro's launcher and on my reference, and it still fails on a planted `import … from 'child_process'`.

## Notes
- **B1** The launcher looks for Vitest under the working folder, not under its own folder, as R1 says. npm always runs scripts in the package root, so this is fine.
- **B2** Signals are not forwarded; Ctrl+C reaches both processes in a terminal anyway.
- `npm test` without arguments still starts watch mode, because stdin is inherited.
