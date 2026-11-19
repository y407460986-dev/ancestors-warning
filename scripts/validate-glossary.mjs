// `npm run validate:glossary [file]` — runs validateGlossary (src/core/glossary/validate.ts) on the glossary JSON.
// Exit 0 when valid; exit 1 with one line per problem otherwise. No dependencies: Node 24 runs the TypeScript
// source directly (type stripping). Our sources use extensionless imports ("./normalize", "../rules"), which
// Node's ESM resolver does not try on its own, so a small resolve hook retries them with ".ts" and "/index.ts".
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      const retryable = error?.code === 'ERR_MODULE_NOT_FOUND' || error?.code === 'ERR_UNSUPPORTED_DIR_IMPORT';
      if (!retryable || !(specifier.startsWith('./') || specifier.startsWith('../'))) throw error;
      for (const suffix of ['.ts', '/index.ts']) {
        try {
          return nextResolve(specifier + suffix, context);
        } catch {
          // try the next suffix
        }
      }
      throw error;
    }
  },
});

const { validateGlossary } = await import('../src/core/glossary/validate.ts');

const defaultPath = fileURLToPath(new URL('../src/data/archaic-terms.json', import.meta.url));
const path = process.argv[2] ?? defaultPath;

let data;
try {
  data = JSON.parse(readFileSync(path, 'utf8'));
} catch (error) {
  console.error(`validate:glossary: cannot read ${path} as JSON: ${error instanceof Error ? error.message : error}`);
  process.exit(1);
}

const problems = validateGlossary(data);
if (problems.length > 0) {
  console.error(`validate:glossary: ${problems.length} problem(s) in ${path}:`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
console.log(`validate:glossary: ${data.length} entries, no problems (${path}).`);
