// `node scripts/fetch-models.mjs [--variant <id> | --all]`
// Downloads the OCR model archives of the default variant (or the chosen one, or all) from their upstream URL into
// public/models/, and checks each file's byte size and SHA-256 against src/ocr/models.ts. Files that are already
// present and valid are skipped. Any mismatch stops with a plain-words message and a non-zero exit code.
// Runs before `npm run dev` and `npm run build`. The browser never contacts the upstream server: it loads /models/.
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

// src/ocr/models.ts is pure data with no imports, so Node 24 can load it directly (it strips the types).
const { OCR_VARIANTS, DEFAULT_OCR_VARIANT } = await import('../src/ocr/models.ts');

const modelsDir = fileURLToPath(new URL('../public/models/', import.meta.url));

function fail(message) {
  console.error(`fetch-models: ${message}`);
  process.exit(1);
}

function parseArguments(args) {
  if (args.length === 0) return [DEFAULT_OCR_VARIANT];
  if (args.length === 1 && args[0] === '--all') return OCR_VARIANTS.map((variant) => variant.id);
  if (args.length === 2 && args[0] === '--variant') {
    const id = args[1];
    if (!OCR_VARIANTS.some((variant) => variant.id === id)) {
      fail(`there is no OCR variant called "${id}". Choose one of: ${OCR_VARIANTS.map((v) => v.id).join(', ')}.`);
    }
    return [id];
  }
  fail('usage: node scripts/fetch-models.mjs [--variant <id> | --all]');
}

async function sha256Of(path) {
  const hash = createHash('sha256');
  await pipeline(createReadStream(path), hash);
  return hash.digest('hex');
}

async function isValid(path, file) {
  if (!existsSync(path) || statSync(path).size !== file.bytes) return false;
  return (await sha256Of(path)) === file.sha256;
}

async function download(file) {
  const target = `${modelsDir}${file.file}`;
  if (await isValid(target, file)) {
    console.log(`fetch-models: ${file.file} is already here and checked.`);
    return;
  }
  const partial = `${target}.part`;
  console.log(`fetch-models: downloading ${file.file} (${(file.bytes / 1e6).toFixed(1)} MB)…`);
  let response;
  try {
    response = await fetch(file.upstreamUrl);
  } catch (error) {
    fail(`could not download ${file.file} (${error instanceof Error ? error.message : error}). Check the internet connection and try again.`);
  }
  if (!response.ok || response.body === null) {
    fail(`could not download ${file.file}: the server answered HTTP ${response.status}. Try again later.`);
  }
  await pipeline(Readable.fromWeb(response.body), createWriteStream(partial));

  const bytes = statSync(partial).size;
  if (bytes !== file.bytes) {
    rmSync(partial, { force: true });
    fail(`${file.file} has ${bytes} bytes but should have ${file.bytes}. It was not saved. The upstream file may have changed; update src/ocr/models.ts only after checking the new file.`);
  }
  const digest = await sha256Of(partial);
  if (digest !== file.sha256) {
    rmSync(partial, { force: true });
    fail(`${file.file} does not match its expected fingerprint (SHA-256 ${digest}, expected ${file.sha256}). It was not saved.`);
  }
  renameSync(partial, target);
  console.log(`fetch-models: ${file.file} downloaded and checked.`);
}

const variantIds = parseArguments(process.argv.slice(2));
const files = new Map();
for (const variant of OCR_VARIANTS.filter((v) => variantIds.includes(v.id))) {
  for (const file of [variant.det, variant.rec]) files.set(file.file, file);
}

mkdirSync(modelsDir, { recursive: true });
for (const file of files.values()) await download(file);
