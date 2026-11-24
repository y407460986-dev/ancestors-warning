// Hook H7 "Guard protected paths" (kickoff/acceptance/09-kiro-hooks.md, R2). Kiro runs
// `node scripts/hooks/guard-paths.mjs` before every tool that writes, creates, moves or deletes files, with the
// tool call as JSON on stdin. Exit 2 blocks the call (stderr is shown to the agent); exit 0 lets it run.
// Plain Node ESM, no dependencies. Only the target paths of the call are read, never file contents.
import { realpathSync } from 'node:fs';
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Folders that may sit anywhere: any path segment equal to one of these is protected. */
const PROTECTED_SEGMENTS = ['.claude', 'kiroween-private'];
/** Paths (relative to the root) that are protected themselves and everything under them. */
const PROTECTED_PREFIXES = ['.vercel', 'kickoff/acceptance'];
/** Keys (compared in lower case) whose string values are target paths. The last two are smart_relocate's. */
const PATH_KEYS = new Set(
  [
    'path',
    'filePath',
    'file_path',
    'targetPath',
    'target_path',
    'targetFile',
    'target_file',
    'filename',
    'file',
    'dir',
    'directory',
    'sourcePath',
    'destinationPath',
  ].map((key) => key.toLowerCase()),
);
/** Keys (compared in lower case) whose arrays hold target paths. */
const PATH_LIST_KEYS = new Set(['paths', 'files', 'filePaths', 'file_paths'].map((key) => key.toLowerCase()));

/** Steps 1 and 2 of the R2 normalisation: `\` → `/`, then lower case. */
function slashLower(value) {
  return value.replaceAll('\\', '/').toLowerCase();
}

/**
 * Whether a write to `path` must be blocked. `root` is the repo folder; a path under it is checked relative to it.
 * @param {unknown} path
 * @param {unknown} root
 * @returns {boolean}
 */
export function isProtectedPath(path, root) {
  if (typeof path !== 'string' || path.trim() === '') return false;
  let normalised = slashLower(path);
  if (typeof root === 'string') {
    const prefix = slashLower(root).replace(/\/+$/, '') + '/';
    if (normalised.startsWith(prefix)) normalised = normalised.slice(prefix.length);
  }
  normalised = posix.normalize(normalised);
  if (normalised.startsWith('./')) normalised = normalised.slice(2);
  if (normalised.split('/').some((segment) => PROTECTED_SEGMENTS.includes(segment))) return true;
  return PROTECTED_PREFIXES.some((prefix) => normalised === prefix || normalised.startsWith(prefix + '/'));
}

/** Every string in `value` and in arrays nested inside it (not inside objects). */
function stringsInArray(value, out) {
  for (const item of value) {
    if (typeof item === 'string') out.push(item);
    else if (Array.isArray(item)) stringsInArray(item, out);
  }
}

/**
 * The paths a tool call writes to: string values of path keys and strings in arrays of path-list keys, at any depth.
 * @param {unknown} input the parsed tool call
 * @returns {string[]}
 */
export function targetPaths(input) {
  const out = [];
  const seen = new Set();
  const walk = (value) => {
    if (typeof value !== 'object' || value === null || seen.has(value)) return;
    seen.add(value);
    if (Array.isArray(value)) {
      for (const item of value) walk(item);
      return;
    }
    for (const [key, child] of Object.entries(value)) {
      const lower = key.toLowerCase();
      if (typeof child === 'string') {
        if (PATH_KEYS.has(lower)) out.push(child);
      } else if (Array.isArray(child) && PATH_LIST_KEYS.has(lower)) {
        stringsInArray(child, out);
        walk(child);
      } else {
        walk(child);
      }
    }
  };
  walk(input);
  return out;
}

/** Reads all of stdin as text; '' when stdin is a terminal (nothing was piped in). */
async function readStdin() {
  if (process.stdin.isTTY) return '';
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

async function main() {
  const text = await readStdin();
  let input;
  try {
    input = JSON.parse(text);
  } catch {
    return 0; // empty or unparseable stdin: nothing to judge, so do not block
  }
  const root = process.cwd();
  const blocked = [...new Set(targetPaths(input).filter((path) => isProtectedPath(path, root)))];
  if (blocked.length === 0) return 0;
  process.stderr.write(
    `Guard protected paths: blocked a write to ${blocked.map((path) => `"${path}"`).join(', ')}. ` +
      'The agent must not write, create, move or delete anything in .claude/, .vercel/, kickoff/acceptance/ ' +
      'or a kiroween-private folder (scripts/hooks/guard-paths.mjs).\n',
  );
  return 2;
}

/** True when this file is the program Node was started with (not when it is imported by a test). */
function isMainModule() {
  if (typeof import.meta.main === 'boolean') return import.meta.main;
  if (!process.argv[1]) return false;
  try {
    const entry = realpathSync(process.argv[1]);
    const self = realpathSync(fileURLToPath(import.meta.url));
    return process.platform === 'win32' ? entry.toLowerCase() === self.toLowerCase() : entry === self;
  } catch {
    return false;
  }
}

if (isMainModule()) {
  main().then(
    (code) => {
      process.exitCode = code;
    },
    () => {
      process.exitCode = 0; // an unexpected error must not block the agent's work
    },
  );
}
