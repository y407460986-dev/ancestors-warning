// `npm run eval`: measures the reader on the 20 real certificates and writes eval/RESULTS.md (eval/accuracy.test.ts).
// Plain Node ESM, built-ins only. Runs Vitest through scripts/run-vitest.mjs with EVAL_WRITE=1.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const launcher = fileURLToPath(new URL('./run-vitest.mjs', import.meta.url));
const child = spawn(process.execPath, [launcher, 'run', 'eval/accuracy'], {
  env: { ...process.env, EVAL_WRITE: '1' },
  stdio: 'inherit',
  shell: false,
});
child.on('error', (error) => {
  process.stderr.write(`eval: could not start Vitest: ${error.message}\n`);
  process.exitCode = 1;
});
child.on('exit', (code) => {
  process.exitCode = code ?? 1;
});
