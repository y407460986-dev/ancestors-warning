// `npm run check:repo` (kickoff/acceptance/09-kiro-hooks.md, R1): repo hygiene for Kiroween and this project.
// `node scripts/check-repo.mjs [--root <dir>]` runs eight checks on <dir> (default: the current directory), prints
// `PASS <id>` or `FAIL <id>: <reason>` for each, in order, then `check:repo: <n> of 8 checks passed`.
// Exit 0 when all pass, 1 otherwise, 2 for bad arguments. Hook H2 runs it when the agent stops.
// Plain Node ESM, no dependencies.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const USAGE = 'usage: node scripts/check-repo.mjs [--root <dir>]\n  --root <dir>  the folder to check (default: the current directory)';
/** First non-blank line of LICENSE → SPDX id. */
const LICENSES = new Map([
  ['MIT License', 'MIT'],
  ['Apache License', 'Apache-2.0'],
  ['BSD 3-Clause License', 'BSD-3-Clause'],
  ['BSD 2-Clause License', 'BSD-2-Clause'],
  ['Mozilla Public License Version 2.0', 'MPL-2.0'],
  ['ISC License', 'ISC'],
]);
const IGNORE_PROBES = ['.kiro', '.kiro/steering/x.md', '.kiro/specs/x/requirements.md', '.kiro/hooks/x.json'];

/** The root to check, or null when the arguments are anything but nothing or exactly `--root <dir>`. */
function parseArgs(args) {
  if (args.length === 0) return process.cwd();
  if (args.length === 2 && args[0] === '--root' && args[1].trim() !== '') return resolve(args[1]);
  return null;
}

/** Where to look for git: PATH first, then (on Windows, where shells started by an editor often lack it) its usual install folders. */
function gitCandidates() {
  const candidates = ['git'];
  if (process.platform === 'win32') {
    for (const base of [process.env.ProgramW6432, process.env.ProgramFiles, process.env['ProgramFiles(x86)']]) {
      if (base) candidates.push(join(base, 'Git', 'cmd', 'git.exe'));
    }
    if (process.env.LOCALAPPDATA) candidates.push(join(process.env.LOCALAPPDATA, 'Programs', 'Git', 'cmd', 'git.exe'));
  }
  return [...new Set(candidates)];
}

/** A small git runner for one root. `run` never throws; `lsFiles` is asked once. */
function gitIn(root) {
  let executable; // the first candidate that could be started, found on the first call
  const spawnGit = (command, args) =>
    spawnSync(command, args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60_000, maxBuffer: 64 * 1024 * 1024 });
  const run = (args) => {
    if (!isDirectory(root)) return { ok: false, status: null, stdout: '', error: `${root} is not a folder` };
    let result;
    if (executable === undefined) {
      for (const candidate of gitCandidates()) {
        result = spawnGit(candidate, args);
        if (result.error?.code === 'ENOENT') continue;
        executable = candidate;
        break;
      }
      if (executable === undefined) return { ok: false, status: null, stdout: '', error: 'git was not found' };
    } else {
      result = spawnGit(executable, args);
    }
    if (result.error) return { ok: false, status: null, stdout: '', error: result.error.message };
    const stderr = (result.stderr ?? '').trim();
    return { ok: result.status === 0, status: result.status, stdout: result.stdout ?? '', error: stderr || `exit code ${result.status}` };
  };
  let tracked;
  /** `git ls-files -z` (NUL-separated, so no path is quoted). It fails exactly when the root is not in a work tree. */
  const lsFiles = () => {
    if (tracked === undefined) {
      const result = run(['ls-files', '-z']);
      if (result.ok) tracked = { ok: true, paths: result.stdout.split('\0').filter(Boolean) };
      else if (result.status === null) tracked = { ok: false, reason: `cannot run git: ${result.error}` };
      else if (/not a git repository/i.test(result.error)) tracked = { ok: false, reason: 'not a git repository' };
      else tracked = { ok: false, reason: `git ls-files failed: ${result.error}` };
    }
    return tracked;
  };
  return { run, lsFiles };
}

function isDirectory(path) {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

function isFile(path) {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

/** Whether `dir` holds at least one file at any depth. */
function hasFile(dir, seen = new Set()) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return false;
  }
  for (const name of entries) {
    const path = join(dir, name);
    let stats;
    try {
      stats = statSync(path);
    } catch {
      continue;
    }
    if (stats.isFile()) return true;
  }
  for (const name of entries) {
    const path = join(dir, name);
    if (!isDirectory(path)) continue;
    const key = resolve(path).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    if (hasFile(path, seen)) return true;
  }
  return false;
}

const pass = () => ({ ok: true });
const fail = (reason) => ({ ok: false, reason });

function checkKiroFolder(root) {
  const problems = [];
  for (const folder of ['.kiro/steering', '.kiro/specs']) {
    const path = join(root, folder);
    if (!isDirectory(path)) problems.push(`${folder} is not a folder`);
    else if (!hasFile(path)) problems.push(`${folder} holds no file`);
  }
  return problems.length === 0 ? pass() : fail(problems.join('; '));
}

function checkKiroTracked(git) {
  const files = git.lsFiles();
  if (!files.ok) return fail(files.reason);
  return files.paths.some((path) => path.startsWith('.kiro/')) ? pass() : fail('git ls-files lists nothing under .kiro/');
}

function checkKiroNotIgnored(git) {
  const result = git.run(['check-ignore', '--no-index', '--', ...IGNORE_PROBES]);
  if (result.status === 1) return pass();
  if (result.status === 0) {
    const ignored = result.stdout.split(/\r?\n/).filter(Boolean);
    return fail(`git ignores ${ignored.length > 0 ? ignored.join(', ') : 'part of .kiro'}`);
  }
  return fail(`git check-ignore failed: ${result.error}`);
}

/** The `license` check; also returns the SPDX id for `package-license`. */
function checkLicense(root) {
  const path = join(root, 'LICENSE');
  if (!existsSync(path)) return fail('LICENSE is missing');
  if (!isFile(path)) return fail('LICENSE is not a file');
  const firstLine = readFileSync(path, 'utf8')
    .split(/\r\n|\r|\n/)
    .map((line) => line.trim())
    .find((line) => line !== '');
  if (firstLine === undefined) return fail('LICENSE is empty');
  const spdx = LICENSES.get(firstLine);
  if (spdx === undefined) return fail(`the first line of LICENSE, "${firstLine}", is not one of: ${[...LICENSES.keys()].join(', ')}`);
  return { ok: true, spdx };
}

function checkPackageLicense(root, license) {
  if (!license.ok) return fail('needs a recognised LICENSE (the license check failed)');
  const path = join(root, 'package.json');
  if (!existsSync(path)) return fail('package.json is missing');
  let pkg;
  try {
    pkg = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    return fail(`package.json does not parse: ${error.message}`);
  }
  const value = pkg !== null && typeof pkg === 'object' ? pkg.license : undefined;
  if (value === license.spdx) return pass();
  return fail(`package.json license is ${value === undefined ? 'missing' : JSON.stringify(value)}, but LICENSE is ${license.spdx}`);
}

function checkReadme(root) {
  const path = join(root, 'README.md');
  if (!existsSync(path)) return fail('README.md is missing');
  if (!isFile(path)) return fail('README.md is not a file');
  return readFileSync(path, 'utf8').toLowerCase().includes('not medical advice')
    ? pass()
    : fail('README.md does not say "not medical advice"');
}

/** Why a tracked path must not be in git, or null. */
function secretKind(path) {
  const segments = path.split('/');
  const name = segments[segments.length - 1];
  if (segments.includes('.claude')) return 'a .claude folder';
  if (segments.includes('.vercel')) return 'a .vercel folder';
  if ((name === '.env' || name.startsWith('.env.')) && name !== '.env.example') return 'an .env file';
  if (name.endsWith('.pem') || name.endsWith('.key')) return 'a key file';
  return null;
}

function checkNoSecrets(git) {
  const files = git.lsFiles();
  if (!files.ok) return fail(files.reason);
  const found = files.paths.filter((path) => secretKind(path) !== null);
  if (found.length === 0) return pass();
  const shown = found.slice(0, 10).map((path) => `${path} (${secretKind(path)})`);
  return fail(`git tracks ${shown.join(', ')}${found.length > 10 ? ` and ${found.length - 10} more` : ''}`);
}

function hasHeader(headers, name, value) {
  return headers.some(
    (header) =>
      header !== null &&
      typeof header === 'object' &&
      typeof header.key === 'string' &&
      header.key.toLowerCase() === name.toLowerCase() &&
      header.value === value,
  );
}

function checkHeaders(root) {
  const path = join(root, 'vercel.json');
  if (!existsSync(path)) return fail('vercel.json is missing');
  let config;
  try {
    config = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    return fail(`vercel.json does not parse: ${error.message}`);
  }
  const entries = config !== null && typeof config === 'object' && Array.isArray(config.headers) ? config.headers : [];
  const ok = entries.some(
    (entry) =>
      entry !== null &&
      typeof entry === 'object' &&
      entry.source === '/(.*)' &&
      Array.isArray(entry.headers) &&
      hasHeader(entry.headers, 'Cross-Origin-Opener-Policy', 'same-origin') &&
      hasHeader(entry.headers, 'Cross-Origin-Embedder-Policy', 'require-corp'),
  );
  return ok
    ? pass()
    : fail('vercel.json needs a headers entry with source "/(.*)" setting Cross-Origin-Opener-Policy: same-origin and Cross-Origin-Embedder-Policy: require-corp');
}

/** Runs a check; an unexpected error becomes a FAIL with its message. */
function attempt(check) {
  try {
    return check();
  } catch (error) {
    return fail(`could not run the check: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/** The eight checks in order, as [id, result]. */
function runChecks(root) {
  const git = gitIn(root);
  const license = attempt(() => checkLicense(root));
  return [
    ['kiro-folder', attempt(() => checkKiroFolder(root))],
    ['kiro-tracked', attempt(() => checkKiroTracked(git))],
    ['kiro-not-ignored', attempt(() => checkKiroNotIgnored(git))],
    ['license', license],
    ['package-license', attempt(() => checkPackageLicense(root, license))],
    ['readme', attempt(() => checkReadme(root))],
    ['no-secrets', attempt(() => checkNoSecrets(git))],
    ['headers', attempt(() => checkHeaders(root))],
  ];
}

/** One line, never empty. */
function oneLine(reason) {
  const text = String(reason ?? '').replace(/\s+/g, ' ').trim();
  return text === '' ? 'unknown reason' : text;
}

function main() {
  const root = parseArgs(process.argv.slice(2));
  if (root === null) {
    process.stderr.write(`${USAGE}\n`);
    return 2;
  }
  const results = runChecks(root);
  let passed = 0;
  for (const [id, result] of results) {
    if (result.ok) {
      passed += 1;
      console.log(`PASS ${id}`);
    } else {
      console.log(`FAIL ${id}: ${oneLine(result.reason)}`);
    }
  }
  console.log(`check:repo: ${passed} of ${results.length} checks passed`);
  return passed === results.length ? 0 : 1;
}

process.exitCode = main();
