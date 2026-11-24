// R1 (kickoff/acceptance/09-kiro-hooks.md): builds temporary git repos and runs `node scripts/check-repo.mjs`.
// Git and Node start slowly on Windows, so repos are built and checked asynchronously, several at a time.
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';

const SCRIPT = fileURLToPath(new URL('./check-repo.mjs', import.meta.url));
const REPO_ROOT = fileURLToPath(new URL('..', import.meta.url));
const IDS = ['kiro-folder', 'kiro-tracked', 'kiro-not-ignored', 'license', 'package-license', 'readme', 'no-secrets', 'headers'];

/** Git on PATH, or in its usual Windows install folders (the same search as the script). */
function findGit(): string {
  const candidates = ['git'];
  if (process.platform === 'win32') {
    for (const base of [process.env.ProgramW6432, process.env.ProgramFiles, process.env['ProgramFiles(x86)']]) {
      if (base) candidates.push(join(base, 'Git', 'cmd', 'git.exe'));
    }
    if (process.env.LOCALAPPDATA) candidates.push(join(process.env.LOCALAPPDATA, 'Programs', 'Git', 'cmd', 'git.exe'));
  }
  const found = candidates.find((candidate) => {
    const result = spawnSync(candidate, ['--version'], { stdio: 'ignore' });
    return !result.error && result.status === 0;
  });
  if (!found) throw new Error('these tests need git');
  return found;
}
const GIT = findGit();

/** At most this many child processes at once. */
let free = 6;
const waiting: Array<() => void> = [];
async function limited<T>(task: () => Promise<T>): Promise<T> {
  if (free === 0) await new Promise<void>((resolve) => waiting.push(resolve));
  else free -= 1;
  try {
    return await task();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else free += 1;
  }
}

interface Output {
  status: number | null;
  stdout: string;
  stderr: string;
}
function exec(command: string, args: string[], cwd: string): Promise<Output> {
  return limited(
    () =>
      new Promise((resolve, reject) => {
        const child = spawn(command, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
        let stdout = '';
        let stderr = '';
        child.stdout.setEncoding('utf8').on('data', (chunk: string) => (stdout += chunk));
        child.stderr.setEncoding('utf8').on('data', (chunk: string) => (stderr += chunk));
        child.on('error', reject);
        child.on('close', (status) => resolve({ status, stdout, stderr }));
      }),
  );
}

async function git(cwd: string, ...args: string[]) {
  const result = await exec(GIT, args, cwd);
  if (result.status !== 0) throw new Error(`git ${args.join(' ')}: ${result.stderr}`);
}

const HEADERS = {
  headers: [
    {
      source: '/(.*)',
      headers: [
        { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
        { key: 'Cross-Origin-Embedder-Policy', value: 'require-corp' },
      ],
    },
  ],
};
/** A repo that passes all eight checks. */
const GOOD: Record<string, string> = {
  '.kiro/steering/product.md': '# Product\n',
  '.kiro/specs/demo/requirements.md': '# Requirements\n',
  LICENSE: 'MIT License\n\nCopyright (c) 2026 Test\n',
  'package.json': JSON.stringify({ name: 'demo', license: 'MIT' }),
  'README.md': '# Demo\n\nThis is not medical advice.\n',
  'vercel.json': JSON.stringify(HEADERS),
};

const made: string[] = [];
afterAll(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true });
});

interface RepoOptions {
  /** Make it a git repository (default true). */
  git?: boolean;
  /** Paths to `git add -f` in a fresh repo; default: GOOD's files plus every new file of `changes`. */
  add?: string[];
}

/** Writes `files` into `dir`: a `null` value removes the path, a key ending in `/` makes an empty folder. */
async function writeFiles(dir: string, files: Record<string, string | null>) {
  for (const [path, content] of Object.entries(files)) {
    const full = join(dir, path);
    if (content === null) await rm(full, { recursive: true, force: true });
    else if (path.endsWith('/')) await mkdir(full, { recursive: true });
    else {
      await rm(full, { recursive: true, force: true }); // a file may replace a folder
      await mkdir(dirname(full), { recursive: true });
      await writeFile(full, content);
    }
  }
}

function newDir() {
  const dir = mkdtempSync(join(tmpdir(), 'check-repo-'));
  made.push(dir);
  return dir;
}

/** GOOD as a git repo with every file staged, built once and copied for each case. */
let template: Promise<string> | undefined;
function goodTemplate() {
  template ??= (async () => {
    const dir = newDir();
    await writeFiles(dir, GOOD);
    await git(dir, '-c', 'init.defaultBranch=main', 'init', '-q', '--template=');
    await git(dir, 'add', '-f', '--', ...Object.keys(GOOD));
    return dir;
  })();
  return template;
}

/**
 * A temporary folder with GOOD's files plus `changes`, by default a git repo in which GOOD's files and the new
 * files of `changes` are staged (`git add -f`, so a .gitignore rule does not keep a file out of the index). A file
 * that `changes` removes stays in the index, as after a plain delete.
 */
async function makeRepo(changes: Record<string, string | null> = {}, options: RepoOptions = {}): Promise<string> {
  const dir = newDir();
  const added = Object.keys(changes).filter((path) => !(path in GOOD) && changes[path] !== null && !path.endsWith('/'));
  if (options.git === false || options.add) {
    await writeFiles(dir, { ...GOOD, ...changes });
    const add = options.add ?? [];
    if (options.git !== false) {
      await git(dir, '-c', 'init.defaultBranch=main', 'init', '-q', '--template=');
      if (add.length > 0) await git(dir, 'add', '-f', '--', ...add);
    }
    return dir;
  }
  await cp(await goodTemplate(), dir, { recursive: true });
  await writeFiles(dir, changes);
  if (added.length > 0) await git(dir, 'add', '-f', '--', ...added);
  return dir;
}

async function run(args: string[], cwd = REPO_ROOT) {
  const result = await exec(process.execPath, [SCRIPT, ...args], cwd);
  const lines = result.stdout.split(/\r?\n/).filter((line) => line !== '');
  return { ...result, lines };
}

/** Runs the script on a folder; `results` maps each id to 'PASS' or its FAIL reason. */
async function check(dir: string) {
  const out = await run(['--root', dir]);
  const results = new Map<string, string>();
  for (const line of out.lines.slice(0, -1)) {
    const match = /^(PASS|FAIL) ([a-z-]+)(?:: (.*))?$/.exec(line);
    if (!match) throw new Error(`unexpected line: ${line}`);
    results.set(match[2], match[1] === 'PASS' ? 'PASS' : (match[3] ?? ''));
  }
  return { ...out, results };
}

const failedIn = (results: Map<string, string>) => [...results].filter(([, value]) => value !== 'PASS').map(([id]) => id);

/** The ids that fail on a repo built from GOOD plus `changes`. */
async function failed(changes: Record<string, string | null> = {}, options: RepoOptions = {}): Promise<string[]> {
  return failedIn((await check(await makeRepo(changes, options))).results);
}

/** Checks one repo per case in parallel and returns [case, failing ids] in case order. */
function failedEach<T>(cases: T[], changes: (item: T) => Record<string, string | null>) {
  return Promise.all(cases.map(async (item) => [item, await failed(changes(item))] as const));
}

describe.concurrent('check-repo.mjs', { timeout: 120_000 }, () => {
  describe('report and arguments', () => {
    it('prints eight PASS lines in order and the summary, and exits 0 when all pass', async () => {
      const out = await run(['--root', await makeRepo()]);
      expect(out.lines).toEqual([...IDS.map((id) => `PASS ${id}`), 'check:repo: 8 of 8 checks passed']);
      expect(out.status).toBe(0);
    });

    it('checks the current directory when there are no arguments', async () => {
      const good = await run([], await makeRepo());
      expect(good.status).toBe(0);
      expect(good.lines.at(-1)).toBe('check:repo: 8 of 8 checks passed');
      const bad = await run([], await makeRepo({ 'README.md': '# Demo\n' }));
      expect(bad.status).toBe(1);
      expect(bad.lines).toContain('PASS headers');
      expect(bad.lines.find((line) => line.startsWith('FAIL readme: '))).toBeDefined();
    });

    it('prints FAIL lines with a reason, keeps the order, counts the passes and exits 1', async () => {
      const out = await check(await makeRepo({ 'README.md': null, 'vercel.json': '{' }));
      expect(out.status).toBe(1);
      expect(out.lines).toHaveLength(9);
      expect(out.lines.slice(0, 8).map((line) => line.split(/[ :]/)[1])).toEqual(IDS);
      expect(out.lines.at(-1)).toBe('check:repo: 6 of 8 checks passed');
      for (const id of ['readme', 'headers']) expect(out.results.get(id)?.trim()).not.toBe('');
    });

    it('rejects any other arguments with a usage message about --root and exit 2', async () => {
      const dir = REPO_ROOT;
      const argSets = [['--root'], ['--help'], ['-h'], [dir], ['--root', dir, 'extra'], ['--root=' + dir], ['--dir', dir], ['--root', dir, '--root', dir], ['--root', '']];
      const outs = await Promise.all(argSets.map((args) => run(args)));
      outs.forEach((out, i) => {
        expect(out.status, argSets[i].join(' ')).toBe(2);
        expect(out.stderr).toContain('--root');
        expect(out.stdout).toBe('');
      });
    });

    it('fails every check of a folder that does not exist, with reasons', async () => {
      const out = await check(join(tmpdir(), `check-repo-no-such-folder-${process.pid}`));
      expect(out.status).toBe(1);
      expect([...out.results.keys()]).toEqual(IDS);
      for (const reason of out.results.values()) expect(reason).not.toBe('PASS');
      expect(out.lines.at(-1)).toBe('check:repo: 0 of 8 checks passed');
    });
  });

  describe('kiro-folder', () => {
    it('fails when .kiro/specs or .kiro/steering is missing, not a folder, or holds no file', async () => {
      const results = await Promise.all([
        failed({ '.kiro/specs/demo/requirements.md': null }),
        failed({ '.kiro/steering/product.md': null, '.kiro/steering/empty/': '' }),
        failed({ '.kiro/specs/demo/requirements.md': null, '.kiro/specs': 'not a folder' }),
      ]);
      expect(results).toEqual([['kiro-folder'], ['kiro-folder'], ['kiro-folder']]);
    });

    it('passes with a file at any depth', async () => {
      expect(await failed({ '.kiro/specs/demo/requirements.md': null, '.kiro/specs/a/b/c/deep.md': 'x' })).toEqual([]);
    });
  });

  describe('kiro-tracked', () => {
    it('fails when git lists nothing under .kiro/', async () => {
      const out = await check(await makeRepo({}, { add: ['LICENSE', 'package.json', 'README.md', 'vercel.json'] }));
      expect(failedIn(out.results)).toEqual(['kiro-tracked']);
      expect(out.results.get('kiro-tracked')).toContain('.kiro');
    });

    it('fails, with kiro-not-ignored and no-secrets, when the folder is not a git repository', async () => {
      const out = await check(await makeRepo({}, { git: false }));
      expect(failedIn(out.results)).toEqual(['kiro-tracked', 'kiro-not-ignored', 'no-secrets']);
      expect(out.results.get('kiro-tracked')).toContain('not a git repository');
      expect(out.lines.at(-1)).toBe('check:repo: 5 of 8 checks passed');
    });
  });

  describe('kiro-not-ignored', () => {
    it('fails when .gitignore hides .kiro or any of the probe paths', async () => {
      const rules = ['.kiro/', '.kiro/hooks/', '*.json', 'requirements.md', 'x.md', '.*'];
      for (const [rule, ids] of await failedEach(rules, (rule) => ({ '.gitignore': `node_modules/\n${rule}\n` }))) {
        expect(ids, rule).toEqual(['kiro-not-ignored']);
      }
    });

    it('names what is ignored, and passes when the ignore rules leave .kiro alone', async () => {
      const out = await check(await makeRepo({ '.gitignore': '.kiro/hooks/\n' }));
      expect(out.results.get('kiro-not-ignored')).toContain('.kiro/hooks/x.json');
      expect(await failed({ '.gitignore': 'node_modules/\ndist/\n.env*\n.kiro-cache/\n' })).toEqual([]);
    });
  });

  describe('license and package-license', () => {
    it('passes each known first line, trimmed, with its SPDX id in package.json', async () => {
      const spdx: Array<[string, string]> = [
        ['MIT License', 'MIT'],
        ['Apache License', 'Apache-2.0'],
        ['BSD 3-Clause License', 'BSD-3-Clause'],
        ['BSD 2-Clause License', 'BSD-2-Clause'],
        ['Mozilla Public License Version 2.0', 'MPL-2.0'],
        ['ISC License', 'ISC'],
      ];
      const results = await failedEach(spdx, ([line, id]) => ({
        LICENSE: `\n\n   ${line}   \r\nVersion text\n`,
        'package.json': JSON.stringify({ license: id }),
      }));
      for (const [[line], ids] of results) expect(ids, line).toEqual([]);
    });

    it('fails package-license when the SPDX id does not match or is missing', async () => {
      const packages = [JSON.stringify({ license: 'Apache-2.0' }), JSON.stringify({ license: 'mit' }), '{}', null, '{ "license": '];
      for (const [pkg, ids] of await failedEach(packages, (pkg) => ({ 'package.json': pkg }))) {
        expect(ids, String(pkg)).toEqual(['package-license']);
      }
    });

    it('fails license (and so package-license) for a missing, empty or unknown LICENSE', async () => {
      const texts = [null, '\n  \n', 'MIT license\n', 'The MIT License (MIT)\n', 'Copyright 2026\nMIT License\n', 'GNU GENERAL PUBLIC LICENSE\n'];
      for (const [text, ids] of await failedEach(texts, (text) => ({ LICENSE: text }))) {
        expect(ids, String(text)).toEqual(['license', 'package-license']);
      }
    });

    it('passes a LICENSE with a byte-order mark and CRLF line ends', async () => {
      expect(await failed({ LICENSE: '\uFEFFMIT License\r\n\r\nCopyright\r\n' })).toEqual([]);
    });
  });

  describe('readme', () => {
    it('needs README.md with "not medical advice" in any letter case', async () => {
      const readmes = [null, '# Demo\n\nThis is medical advice.\n', '# Demo\nNOT MEDICAL ADVICE\n', 'It is Not Medical Advice!'];
      const results = await failedEach(readmes, (text) => ({ 'README.md': text }));
      expect(results.map(([, ids]) => ids)).toEqual([['readme'], ['readme'], [], []]);
    });
  });

  describe('no-secrets', () => {
    it('fails for each kind of tracked secret or tool folder, and names the path', async () => {
      const paths = [
        '.claude/settings.json',
        'tools/.claude/launch.json',
        '.vercel/project.json',
        'app/.vercel/output/x.js',
        '.env',
        'config/.env',
        '.env.local',
        'config/.env.production',
        '.env.example.local',
        'certs/server.pem',
        '.pem',
        'secrets/api.key',
      ];
      // The reason lists exactly the flagged paths (up to 10), so two repos of six show that each one is flagged.
      const halves = [paths.slice(0, 6), paths.slice(6)];
      const outs = await Promise.all(
        halves.map(async (half) => check(await makeRepo({ ...Object.fromEntries(half.map((path) => [path, 'x'])), 'docs/notes.md': 'x' }))),
      );
      outs.forEach((out, i) => {
        expect(failedIn(out.results)).toEqual(['no-secrets']);
        for (const path of halves[i]) expect(out.results.get('no-secrets'), path).toContain(path);
        expect(out.results.get('no-secrets')).not.toContain('docs/notes.md');
        expect(out.results.get('no-secrets')).not.toContain('README.md');
      });
      const one = await check(await makeRepo({ 'config/.env.production': 'x' }));
      expect(one.results.get('no-secrets')).toBe('git tracks config/.env.production (an .env file)');
    });

    it('passes look-alike names and secrets that are not tracked', async () => {
      const lookAlikes = {
        '.env.example': 'X=',
        'config/.env.example': 'X=',
        '.claude-notes/x.md': 'x',
        'docs/claude.md': 'x',
        'vercel/x.md': 'x',
        '.vercelignore': 'x',
        'env.md': 'x',
        '.envrc': 'x',
        'my.env': 'x',
        'docs/pem.md': 'x',
        'keyboard.keys': 'x',
        'monkey.ts': 'x',
      };
      const untracked = { '.env': 'SECRET=1', 'id.pem': 'x', '.vercel/project.json': '{}' };
      const results = await Promise.all([failed(lookAlikes), failed(untracked, { add: Object.keys(GOOD) })]);
      expect(results).toEqual([[], []]);
    });
  });

  describe('headers', () => {
    const coop = { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' };
    const coep = { key: 'Cross-Origin-Embedder-Policy', value: 'require-corp' };
    const vercel = (entries: unknown) => JSON.stringify({ headers: entries });

    it('passes with both headers on source "/(.*)", header names in any letter case', async () => {
      const configs = [
        vercel([{ source: '/(.*)', headers: [{ key: 'cross-origin-opener-policy', value: 'same-origin' }, { key: 'CROSS-ORIGIN-EMBEDDER-POLICY', value: 'require-corp' }] }]),
        vercel([{ source: '/x', headers: [] }, { source: '/(.*)', headers: [{ key: 'X-A', value: 'b' }, coep, coop] }]),
      ];
      for (const [config, ids] of await failedEach(configs, (config) => ({ 'vercel.json': config }))) expect(ids, config).toEqual([]);
    });

    it('fails for a missing or broken vercel.json, another source, other values, or headers split across entries', async () => {
      const configs = [
        null,
        '{ "headers": [',
        '{}',
        vercel([{ source: '/(.*)/', headers: [coop, coep] }]),
        vercel([{ source: '/(.*)', headers: [coop] }]),
        vercel([{ source: '/(.*)', headers: [{ ...coop, value: 'Same-Origin' }, coep] }]),
        vercel([{ source: '/(.*)', headers: [coop, { ...coep, value: 'require-corp ' }] }]),
        vercel([{ source: '/(.*)', headers: [coop] }, { source: '/(.*)', headers: [coep] }]),
        vercel({ source: '/(.*)', headers: [coop, coep] }),
      ];
      for (const [config, ids] of await failedEach(configs, (config) => ({ 'vercel.json': config }))) {
        expect(ids, String(config)).toEqual(['headers']);
      }
    });
  });

  it('passes on this repository', async () => {
    const out = await run([]);
    expect(out.lines.at(-1)).toBe('check:repo: 8 of 8 checks passed');
    expect(out.status).toBe(0);
  });
});
