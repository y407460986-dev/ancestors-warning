// R2 (kickoff/acceptance/09-kiro-hooks.md): isProtectedPath, targetPaths and the guard command on stdin.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { isProtectedPath, targetPaths } from './guard-paths.mjs';

const SCRIPT = fileURLToPath(new URL('./guard-paths.mjs', import.meta.url));
const ROOT = 'D:\\kiroween';

describe('isProtectedPath', () => {
  it('returns false for a non-string or blank path', () => {
    for (const path of [undefined, null, 0, 1, true, {}, [], ['.claude'], '', ' ', '\t\n']) {
      expect(isProtectedPath(path, ROOT), String(path)).toBe(false);
    }
  });

  it('protects any segment named .claude or kiroween-private, anywhere', () => {
    for (const path of [
      '.claude',
      '.claude/settings.json',
      'src/.claude/x',
      'C:/elsewhere/.claude/x.json',
      'kiroween-private',
      'kiroween-private/notes.md',
      'D:\\kiroween-private\\a.txt',
      'deep/down/Kiroween-Private/file',
      '.CLAUDE\\launch.json',
    ]) {
      expect(isProtectedPath(path, ROOT), path).toBe(true);
    }
  });

  it('protects .vercel and kickoff/acceptance only at the root, and everything under them', () => {
    for (const path of [
      '.vercel',
      '.vercel/project.json',
      'kickoff/acceptance',
      'kickoff/acceptance/',
      'kickoff/acceptance/09-kiro-hooks.md',
      'kickoff\\acceptance\\guard-test.md',
      'Kickoff/Acceptance/X.md',
      './kickoff/acceptance/x.md',
    ]) {
      expect(isProtectedPath(path, ROOT), path).toBe(true);
    }
    for (const path of ['src/.vercel/x', 'docs/kickoff/acceptance/x.md', 'other/.vercel']) {
      expect(isProtectedPath(path, ROOT), path).toBe(false);
    }
  });

  it('does not protect look-alike names', () => {
    for (const path of [
      'kickoff/acceptance-notes.md',
      'kickoff/acceptances/x.md',
      'kickoff/project-brief.md',
      '.claude-notes/x',
      'x.claude',
      '.vercelignore',
      '.vercel.json',
      'kiroween-private.md',
      'my-kiroween-private/x',
      'src/content/app-shell.ts',
      'kickoff',
    ]) {
      expect(isProtectedPath(path, ROOT), path).toBe(false);
    }
  });

  it('makes a path under the root relative, with either separator and any letter case', () => {
    for (const path of [
      'D:\\kiroween\\kickoff\\acceptance\\guard-test.md',
      'd:\\kiroween\\kickoff\\acceptance\\guard-test.md',
      'd:/KIROWEEN/kickoff/acceptance/guard-test.md',
      'D:\\kiroween\\.vercel\\project.json',
      'D:\\kiroween\\.vercel',
    ]) {
      expect(isProtectedPath(path, ROOT), path).toBe(true);
      expect(isProtectedPath(path, 'd:/kiroween/'), path).toBe(true);
      expect(isProtectedPath(path, 'D:\\kiroween\\'), path).toBe(true);
    }
    expect(isProtectedPath('D:\\kiroween\\src\\content\\app-shell.ts', ROOT)).toBe(false);
    expect(isProtectedPath('/repo/kickoff/acceptance/x.md', '/repo')).toBe(true);
    expect(isProtectedPath('/repo/kickoff/acceptance/x.md', '/repo/')).toBe(true);
  });

  it('does not strip a root that is only a prefix of a folder name', () => {
    expect(isProtectedPath('D:\\kiroween2\\kickoff\\acceptance\\x.md', ROOT)).toBe(false);
    expect(isProtectedPath('D:\\kiroween2\\.claude\\x', ROOT)).toBe(true); // a .claude segment is protected anywhere
  });

  it('keeps a path outside the root absolute, so only the segment rules apply', () => {
    expect(isProtectedPath('E:\\other\\kickoff\\acceptance\\x.md', ROOT)).toBe(false);
    expect(isProtectedPath('/tmp/.vercel/x', ROOT)).toBe(false);
    expect(isProtectedPath('kickoff/acceptance/x.md')).toBe(true); // no root given
    expect(isProtectedPath('D:\\kiroween\\kickoff\\acceptance\\x.md')).toBe(false);
  });

  it('resolves . and .. segments before matching', () => {
    expect(isProtectedPath('src/../kickoff/acceptance/x.md', ROOT)).toBe(true);
    expect(isProtectedPath('kickoff/./acceptance/x.md', ROOT)).toBe(true);
    expect(isProtectedPath('kickoff/acceptance/../project-brief.md', ROOT)).toBe(false);
    expect(isProtectedPath('kickoff//acceptance//x.md', ROOT)).toBe(true);
    expect(isProtectedPath('D:\\kiroween\\src\\..\\.vercel\\x', ROOT)).toBe(true);
    expect(isProtectedPath('./.vercel', ROOT)).toBe(true);
    expect(isProtectedPath('.claude/../src/x.ts', ROOT)).toBe(false);
  });
});

describe('targetPaths', () => {
  it('returns string values of the path keys, in any letter case', () => {
    const keys = [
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
    ];
    for (const key of keys) {
      expect(targetPaths({ [key]: 'a.md' }), key).toEqual(['a.md']);
      expect(targetPaths({ [key.toUpperCase()]: 'b.md' }), key.toUpperCase()).toEqual(['b.md']);
    }
    expect(targetPaths({ FilePath: 'c.md', FILENAME: 'd.md', Dir: 'e' })).toEqual(['c.md', 'd.md', 'e']);
  });

  it("also returns smart_relocate's sourcePath and destinationPath (both sides of a move)", () => {
    expect(targetPaths({ sourcePath: 'kickoff/acceptance/a.md', destinationPath: 'src/a.md' })).toEqual([
      'kickoff/acceptance/a.md',
      'src/a.md',
    ]);
  });

  it('finds path keys at any depth, inside objects and arrays', () => {
    const input = {
      session_id: 'sess_1',
      hook_event_name: 'PreToolUse',
      cwd: 'D:\\kiroween',
      tool_name: 'fs_write',
      tool_input: { path: 'D:\\kiroween\\kickoff\\acceptance\\guard-test.md', text: '' },
      more: [{ edits: [{ file_path: 'x/y.ts' }] }, [{ target_file: 'z.ts' }]],
    };
    expect(targetPaths(input)).toEqual(['D:\\kiroween\\kickoff\\acceptance\\guard-test.md', 'x/y.ts', 'z.ts']);
  });

  it('returns every string in arrays under paths, files, filePaths and file_paths', () => {
    expect(targetPaths({ paths: ['a', 'b'] })).toEqual(['a', 'b']);
    expect(targetPaths({ files: ['c'], filePaths: ['d', 'e'], file_paths: ['f'] })).toEqual(['c', 'd', 'e', 'f']);
    expect(targetPaths({ Paths: ['g'], FILES: ['h'] })).toEqual(['g', 'h']);
    expect(targetPaths({ nested: { paths: ['i', 7, null, ['j']] } })).toEqual(['i', 'j']);
    expect(targetPaths({ files: [{ path: 'k' }, { content: 'kickoff/acceptance/x' }] })).toEqual(['k']);
  });

  it('never returns file contents or other values', () => {
    const input = {
      text: 'kickoff/acceptance/09-kiro-hooks.md',
      content: '.claude/settings.json',
      oldStr: '.vercel',
      newStr: 'kiroween-private',
      command: 'del kickoff\\acceptance\\x.md',
      description: 'kickoff/acceptance/',
      cwd: 'D:\\kiroween',
      paths: 'not-an-array',
      path: 42,
      file: { path: 'inner.md' },
    };
    expect(targetPaths(input)).toEqual(['inner.md']);
  });

  it('returns [] for inputs that are not objects or arrays', () => {
    for (const input of [undefined, null, 'path', 3, true]) expect(targetPaths(input)).toEqual([]);
    expect(targetPaths({})).toEqual([]);
    expect(targetPaths([])).toEqual([]);
  });
});

/** Runs the guard command with `stdin` from `cwd`. */
function runGuard(stdin: string, cwd = process.cwd()) {
  const result = spawnSync(process.execPath, [SCRIPT], { cwd, input: stdin, encoding: 'utf8', timeout: 20_000 });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function toolCall(toolName: string, toolInput: unknown, cwd = process.cwd()) {
  return JSON.stringify({ session_id: 'sess_test', hook_event_name: 'PreToolUse', cwd, tool_name: toolName, tool_input: toolInput });
}

// Each case starts Node (about 0.2 s here, more when other test files run at the same time).
describe('guard-paths command', { timeout: 60_000 }, () => {
  it('exits 2 and names the path when a write targets a protected path', () => {
    const target = `${process.cwd()}\\kickoff\\acceptance\\guard-test.md`;
    const result = runGuard(toolCall('fs_write', { path: target, text: '' }));
    expect(result.status).toBe(2);
    expect(result.stderr).toContain(target);
    expect(result.stdout).toBe('');
  });

  it('blocks relative protected paths and both sides of a move', () => {
    expect(runGuard(toolCall('str_replace', { path: '.vercel/project.json', oldStr: 'a', newStr: 'b' })).status).toBe(2);
    expect(runGuard(toolCall('smart_relocate', { sourcePath: 'kickoff/acceptance/a.md', destinationPath: 'a.md' })).status).toBe(2);
    expect(runGuard(toolCall('smart_relocate', { sourcePath: 'a.md', destinationPath: 'notes/kiroween-private/a.md' })).status).toBe(2);
    const many = runGuard(JSON.stringify({ paths: ['src/a.ts', '.claude/x.json', 'kickoff/acceptance/b.md'] }));
    expect(many.status).toBe(2);
    expect(many.stderr).toContain('.claude/x.json');
    expect(many.stderr).toContain('kickoff/acceptance/b.md');
    expect(many.stderr).not.toContain('src/a.ts');
  });

  it('exits 0 for writes elsewhere, and for a file that only mentions a protected path', () => {
    const allowed = runGuard(toolCall('fs_write', { path: 'src/ui/x.ts', text: 'see kickoff/acceptance/09-kiro-hooks.md and .claude/' }));
    expect(allowed).toEqual({ status: 0, stdout: '', stderr: '' });
    expect(runGuard(toolCall('fs_write', { path: 'kickoff/acceptance-notes.md', text: '' })).status).toBe(0);
    expect(runGuard(toolCall('execute_pwsh', { command: 'Remove-Item kickoff/acceptance/x.md', cwd: process.cwd() })).status).toBe(0);
  });

  it('uses the current directory as the root', () => {
    const input = toolCall('fs_write', { path: 'C:\\some\\repo\\kickoff\\acceptance\\x.md', text: '' });
    expect(runGuard(input, process.cwd()).status).toBe(0);
    expect(runGuard(input.replaceAll('C:\\\\some\\\\repo', process.cwd().replaceAll('\\', '\\\\'))).status).toBe(2);
  });

  it('exits 0 for empty or unparseable stdin', () => {
    for (const stdin of ['', '   ', 'not json', '{"path": ', 'null', '"kickoff/acceptance/x.md"', '[]']) {
      const result = runGuard(stdin);
      expect(result.status, JSON.stringify(stdin)).toBe(0);
      expect(result.stderr).toBe('');
    }
  });
});
