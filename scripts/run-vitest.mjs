// `npm test` and `npm run check:copy` (kickoff/acceptance/09b-vitest-launcher.md, R1): starts Vitest from the
// working folder as it is stored on disk. Kiro runs hook commands in `d:\kiroween` (lower-case drive letter); started
// from there, Vitest loads itself twice (once through `d:\…`, once through `D:\…`) and every test file fails with
// "Cannot read properties of undefined (reading 'config')". `realpathSync.native` gives `D:\kiroween`, so Vitest's
// entry and the test files' `import 'vitest'` agree.
// Plain Node ESM, built-ins only. No shell: the arguments reach Vitest exactly as given.
import { spawn } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { join } from 'node:path';

const root = realpathSync.native(process.cwd());
const entry = join(root, 'node_modules', 'vitest', 'vitest.mjs');

if (!existsSync(entry)) {
  process.stderr.write(`run-vitest: Vitest was not found at ${entry} (run npm install in ${root}).\n`);
  process.exitCode = 1;
} else {
  const child = spawn(process.execPath, [entry, ...process.argv.slice(2)], {
    cwd: root,
    env: process.env,
    stdio: 'inherit',
    shell: false,
  });
  let settled = false;
  child.on('error', (error) => {
    if (settled) return;
    settled = true;
    process.stderr.write(`run-vitest: could not start Vitest (${entry}): ${error.message}\n`);
    process.exitCode = 1;
  });
  child.on('exit', (code, signal) => {
    if (settled) return;
    settled = true;
    if (signal !== null || code === null) {
      process.stderr.write(`run-vitest: Vitest was ended by ${signal ?? 'an unknown cause'}.\n`);
      process.exitCode = 1;
    } else {
      process.exitCode = code;
    }
  });
}
