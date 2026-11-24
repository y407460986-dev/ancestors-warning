# Step 09b — vitest-launcher: interface & acceptance criteria

> 中文说明：第 9b 步修好 Step 09 留下的问题 C1，让 H1 和 H4 在 Kiro 里真正跑起测试。
> - **问题：** Kiro 运行 hook 命令时用小写盘符 `d:\kiroween`。这时 Node 会把 Vitest 加载两次，所有测试文件都加载失败。在 PowerShell 里看不到，因为它会自动把路径改成大写 `D:\`。
> - **修法：** 加一个很小的启动脚本 `scripts/run-vitest.mjs`。它先把当前路径换成磁盘上的真实写法，再从那里启动 Vitest。`npm test` 和 `npm run check:copy` 都改为通过它运行，hook 本身不用改。
> - **验收：** Kiro 要从小写路径证明测试能跑通，并让 H4 在 Kiro 里再触发一次、这次要通过。H1 和 H2 在 Kiro 那一轮结束时自动运行，我从 npm 日志里核对它们的结果。

## The problem (C1 of Step 09)
Kiro starts hook commands with the working folder `d:\kiroween` (lower-case drive letter). `npm` then starts `d:\kiroween\node_modules\vitest\vitest.mjs`, while the test files' `import … from 'vitest'` resolves to `D:\kiroween\…`. Node loads Vitest twice, and every test file fails with `TypeError: Cannot read properties of undefined (reading 'config')`.

So H1's test half (`npm test -- --run src/core`) and H4 (`npm run check:copy`) fail every time Kiro runs them. A terminal does not show it, because PowerShell corrects the drive letter.

## K — How Kiro must do it
| ID | Requirement |
|---|---|
| K1 | **Spec workflow**: update the existing spec `.kiro/specs/kiro-hooks/`, keeping what is there.<ul><li>`requirements.md`: add a requirement (EARS) for the launcher.</li><li>`design.md`: add a section "Step 09b: Vitest launcher" with the design, at least one Correctness Property and any contract issues you find. Mark C1 and the "Open issue" as resolved by Step 09b. Add a section "Verification (Step 09b)" as K7 says.</li><li>`tasks.md`: add the new tasks, all checked.</li></ul> |
| K2 | A new script `scripts/run-vitest.mjs` that does exactly R1: plain Node ESM, Node built-ins only. |
| K3 | Unit tests in `scripts/run-vitest.test.ts`:<ul><li>On Windows, run from a lower-case drive path (both `npm run check:copy` and the launcher started directly) and expect success. Skip these cases on other systems.</li><li>Check that arguments pass through unchanged and that the exit code comes back (for example, a filter that matches no test file gives exit 1).</li><li>Never start a run without a file filter: that would run this test file again.</li></ul> |
| K4 | In `package.json`, change exactly two scripts: `"test": "node scripts/run-vitest.mjs"` and `"check:copy": "node scripts/run-vitest.mjs run copy"`. This replaces the `check:copy` value of Step 09 K4. Change nothing else. **The hook files stay as they are**: H1 and H4 keep their commands. |
| K5 | **No new dependencies.** In `.kiro/steering/structure.md`, add `run-vitest.mjs` to the `scripts/` part of the tree. |
| K6 | **Only touch:**<ul><li>`.kiro/specs/kiro-hooks/`</li><li>`scripts/run-vitest.mjs` and `scripts/run-vitest.test.ts`</li><li>`package.json` (only K4)</li><li>`.kiro/steering/structure.md` (only the K5 line)</li></ul>**A byte-identical save is allowed** (to trigger H4 in K7) of one file in `src/content/`. Its content must not change.<br><br>**Do not modify** any other file: `.kiro/hooks/`, other steering or specs, other scripts, `kickoff/`, `eval/`, `public/`, `src/`, `README.md`, `LICENSE`, `.gitignore`, `vite.config.ts`, `vercel.json`, `index.html`, `package-lock.json`.<br><br>Do not read or change `.claude/` or `.vercel/`. Do not commit. |
| K7 | **Commands.** `npm run typecheck`, `npm test -- --run`, `npm run build`, `npm run validate:glossary`, `npm run check:copy` and `npm run check:repo` all pass, and the build shows no 500 kB warning.<br><br>**The lower-case proof.** Start both of these from Node with the working folder set to `d:\kiroween` (PowerShell would correct the drive letter, so it cannot show this), and both must pass:<ul><li>`npm run check:copy`</li><li>`npm run typecheck && npm test -- --run src/core`</li></ul>**H4 inside Kiro.** Make H4 fire once more with a byte-identical save of one `src/content/` file. Record that `npm run check:copy` exited 0. Give its npm log's file name and copy its `verbose cwd` and `verbose exit` lines, because npm keeps only the last 10 logs.<br><br>**H1 and H2** run by themselves when your turn ends. Claude checks those runs in npm's logs.<br><br>Record all of this under "Verification (Step 09b)".<br><br>**Last action:** create an empty `STEP09B_DONE` in the repo root. |

## R1 `scripts/run-vitest.mjs` (exact behaviour)
`node scripts/run-vitest.mjs [args…]`:
1. `root` = `realpathSync.native(process.cwd())`: the working folder as it is stored on disk. On Windows this turns `d:\kiroween` into `D:\kiroween`.
2. `entry` = `join(root, 'node_modules', 'vitest', 'vitest.mjs')`. If it does not exist: write a message naming it to stderr, exit 1.
3. Run `process.execPath` with `[entry, ...args]`:
   - `args` are the script's own arguments, unchanged and in order;
   - the working folder is `root`, with the same environment;
   - stdin, stdout and stderr are inherited;
   - **no shell**, so arguments are never re-parsed (`&`, `%OS%` and spaces stay as they are).
4. Exit with Vitest's exit code. If Vitest could not start, or was ended by a signal: write a message to stderr, exit 1.

## Acceptance (Claude runs)
1. **Spec and paths.** The spec is updated as K1 says. The diff touches only the K6 paths, and `.kiro/hooks/` is unchanged. The byte-identical save left no change.
2. **Commands.** The six commands of K7 pass, and `check:copy` and H1's command also pass from `d:\kiroween`.
3. **Hidden suite.** Claude's hidden suite passes. It covers:
   - the lower-case runs;
   - arguments with spaces, `&` and `%OS%`;
   - exit codes;
   - the `package.json` scripts;
   - Step 09's hook suite (with the new `check:copy` value);
   - the Step 02–09 suites again.
4. **Inside Kiro.** `design.md` → "Verification (Step 09b)" records the lower-case proof and H4 passing. Claude finds in npm's logs that H4, and the H1 and H2 runs at the end of Kiro's turn, exited 0.
