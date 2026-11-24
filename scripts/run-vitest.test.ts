// Step 09b R1 (kickoff/acceptance/09b-vitest-launcher.md): scripts/run-vitest.mjs.
// Most cases use a stand-in `node_modules/vitest/vitest.mjs` in a temporary folder, which echoes what it got.
// Real Vitest runs always have a file filter, so this file never runs itself again.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import fc from 'fast-check';
import { afterAll, describe, expect, it } from 'vitest';

const LAUNCHER = fileURLToPath(new URL('./run-vitest.mjs', import.meta.url));
const REPO_ROOT = realpathSync.native(fileURLToPath(new URL('..', import.meta.url)));
const IS_WINDOWS = process.platform === 'win32';
/** A path with a lower-case drive letter, the way Kiro starts hook commands on Windows. */
const lowerDrive = (path: string) => path.replace(/^[A-Z]:/, (drive) => drive.toLowerCase());

/** Echoes its arguments, working folder, one environment variable and stdin; exits as RUN_VITEST_EXIT says. */
const STAND_IN = `import { readFileSync } from 'node:fs';
let stdin = '';
try { stdin = readFileSync(0, 'utf8'); } catch {}
process.stdout.write(JSON.stringify({ args: process.argv.slice(2), cwd: process.cwd(), probe: process.env.RUN_VITEST_PROBE ?? null, stdin }));
if (process.env.RUN_VITEST_SIGNAL) process.kill(process.pid, process.env.RUN_VITEST_SIGNAL);
process.exitCode = Number(process.env.RUN_VITEST_EXIT ?? 0);
`;

const made: string[] = [];
afterAll(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true });
});

function tempFolder(withStandIn: boolean): string {
  const dir = mkdtempSync(join(tmpdir(), 'run-vitest-'));
  made.push(dir);
  if (withStandIn) {
    mkdirSync(join(dir, 'node_modules', 'vitest'), { recursive: true });
    writeFileSync(join(dir, 'node_modules', 'vitest', 'vitest.mjs'), STAND_IN);
  }
  return dir;
}

/** The environment of this process without Vitest's own worker variables and colours. */
function cleanEnv(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env, NO_COLOR: '1', ...extra };
  for (const key of Object.keys(env)) if (/^VITEST/.test(key) || key === 'FORCE_COLOR') delete env[key];
  return env;
}

function launch(cwd: string, args: string[], options: { env?: Record<string, string>; input?: string } = {}) {
  const result = spawnSync(process.execPath, [LAUNCHER, ...args], {
    cwd,
    env: cleanEnv(options.env),
    input: options.input ?? '',
    encoding: 'utf8',
    timeout: 120_000,
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

const ODD_ARGS = ['run', 'a b', '&', '%OS%', '"quoted"', "it's", 'back\\slash\\', 'tail\\"', '', '|', '^', '<x>', '--flag=1 2', 'ünïcödé 漢字'];

describe('run-vitest.mjs with a stand-in Vitest', { timeout: 120_000 }, () => {
  it('passes every argument through unchanged and in order, with no shell', () => {
    const out = launch(tempFolder(true), ODD_ARGS);
    expect(out.status).toBe(0);
    expect(JSON.parse(out.stdout).args).toEqual(ODD_ARGS);
    expect(out.stderr).toBe('');
  });

  it("exits with the stand-in's exit code", () => {
    const dir = tempFolder(true);
    for (const code of [0, 1, 3, 42]) expect(launch(dir, ['run', 'x'], { env: { RUN_VITEST_EXIT: String(code) } }).status, String(code)).toBe(code);
  });

  it('runs in the folder as stored on disk, with the same environment and stdin', () => {
    const dir = tempFolder(true);
    const out = launch(IS_WINDOWS ? lowerDrive(dir) : dir, [], { env: { RUN_VITEST_PROBE: 'probe-value' }, input: 'from stdin' });
    expect(out.status).toBe(0);
    const echoed = JSON.parse(out.stdout);
    expect(echoed.cwd).toBe(realpathSync.native(dir));
    expect(echoed.probe).toBe('probe-value');
    expect(echoed.stdin).toBe('from stdin');
    expect(echoed.args).toEqual([]);
  });

  it('exits 1 and names the missing entry when Vitest is not installed', () => {
    const dir = tempFolder(false);
    const out = launch(dir, ['run', 'x']);
    expect(out.status).toBe(1);
    expect(out.stdout).toBe('');
    expect(out.stderr).toContain(join(realpathSync.native(dir), 'node_modules', 'vitest', 'vitest.mjs'));
  });

  it.skipIf(IS_WINDOWS)('exits 1 with a message when Vitest is ended by a signal', () => {
    const out = launch(tempFolder(true), ['run', 'x'], { env: { RUN_VITEST_SIGNAL: 'SIGTERM' } });
    expect(out.status).toBe(1);
    expect(out.stderr).toContain('SIGTERM');
  });

  it('Property L1: any arguments arrive unchanged and the exit code comes back', () => {
    const dir = tempFolder(true);
    const char = fc.constantFrom(...'ab Z0 &%^|<>"\'\\=-_.:;!()é漢'.split(''));
    const arg = fc.array(char, { maxLength: 8 }).map((chars) => chars.join(''));
    fc.assert(
      fc.property(fc.array(arg, { maxLength: 6 }), fc.integer({ min: 0, max: 125 }), (args, code) => {
        const out = launch(dir, args, { env: { RUN_VITEST_EXIT: String(code) } });
        expect(JSON.parse(out.stdout).args).toEqual(args);
        expect(out.status).toBe(code);
      }),
      { numRuns: 12 },
    );
  });
});

describe('run-vitest.mjs with the real Vitest (always with a file filter)', { timeout: 180_000 }, () => {
  it("gives back Vitest's exit code: a filter that matches no test file exits 1, arguments intact", () => {
    const out = launch(REPO_ROOT, ['run', '__no_such_test_file__', 'a b', '&', '%OS%']);
    expect(out.status).toBe(1);
    expect(out.stderr).toContain('No test files found');
    expect(out.stderr).toContain('filter: __no_such_test_file__, a b, &, %OS%');
  });

  it.skipIf(!IS_WINDOWS)('runs a test file when started directly from a lower-case drive path', () => {
    const out = launch(lowerDrive(REPO_ROOT), ['run', 'src/ui/app-shell-copy']);
    expect(out.stderr + out.stdout).not.toContain("reading 'config'");
    expect(out.stdout).toMatch(/Test Files\s+1 passed \(1\)/);
    expect(out.stdout).toContain(REPO_ROOT.replaceAll('\\', '/')); // Vitest's "RUN … D:/…" line: the stored path
    expect(out.status).toBe(0);
  });

  it.skipIf(!IS_WINDOWS)('passes `npm run check:copy` started from a lower-case drive path', () => {
    const result = spawnSync('npm run check:copy', {
      cwd: lowerDrive(REPO_ROOT),
      env: cleanEnv(),
      shell: true,
      encoding: 'utf8',
      timeout: 180_000,
    });
    const output = result.stdout + result.stderr;
    expect(output).not.toContain("reading 'config'");
    expect(output).toMatch(/Test Files\s+\d+ passed \(\d+\)/);
    expect(output).not.toMatch(/Test Files\s+.*failed/);
    expect(result.status).toBe(0);
  });
});
