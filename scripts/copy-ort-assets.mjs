// `node scripts/copy-ort-assets.mjs`
// Copies the ONNX Runtime Web files that the PaddleOCR.js worker loads at runtime (ortOptions.wasmPaths = '/ort/')
// from node_modules/onnxruntime-web/dist/ into public/ort/, so the app never contacts a CDN.
// The SDK's prebuilt worker bundles the JavaScript of one ONNX Runtime Web version and asks for its matching
// .mjs/.wasm files by name. This script reads both from that bundle, checks that node_modules holds the same version
// (pinned with "overrides" in package.json), and copies exactly the files the bundle asks for.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const sdkAssets = `${root}node_modules/@paddleocr/paddleocr-js/dist/assets/`;
const ortDist = `${root}node_modules/onnxruntime-web/dist/`;
const target = `${root}public/ort/`;

function fail(message) {
  console.error(`copy-ort-assets: ${message}`);
  process.exit(1);
}

if (!existsSync(sdkAssets)) fail('the PaddleOCR.js SDK is not installed. Run `npm install` first.');
const workerFile = readdirSync(sdkAssets).find((name) => /^worker-entry-.*\.js$/.test(name));
if (workerFile === undefined) fail('could not find the PaddleOCR.js worker bundle in node_modules.');
const worker = readFileSync(`${sdkAssets}${workerFile}`, 'utf8');

const bundled = /ONNX Runtime Web v(\d+\.\d+\.\d+)/.exec(worker)?.[1];
if (bundled === undefined) fail(`could not tell which ONNX Runtime Web version ${workerFile} was built with.`);

if (!existsSync(`${ortDist}../package.json`)) fail('onnxruntime-web is not installed. Run `npm install` first.');
const installed = JSON.parse(readFileSync(`${ortDist}../package.json`, 'utf8')).version;
if (installed !== bundled) {
  fail(
    `the OCR worker was built with ONNX Runtime Web ${bundled}, but node_modules has ${installed}. ` +
      `Set "overrides": { "onnxruntime-web": "${bundled}" } in package.json and run \`npm install\`.`,
  );
}

const wanted = [...new Set(worker.match(/ort-wasm-[\w.-]*?\.(?:mjs|wasm)/g) ?? [])].sort();
if (wanted.length === 0) fail(`${workerFile} does not name any ONNX Runtime .mjs/.wasm file.`);

mkdirSync(target, { recursive: true });
for (const name of wanted) {
  const from = `${ortDist}${name}`;
  if (!existsSync(from)) fail(`node_modules/onnxruntime-web/dist/${name} is missing.`);
  const to = `${target}${name}`;
  if (existsSync(to) && statSync(to).size === statSync(from).size) {
    console.log(`copy-ort-assets: ${name} is up to date.`);
    continue;
  }
  copyFileSync(from, to);
  console.log(`copy-ort-assets: copied ${name} (ONNX Runtime Web ${installed}).`);
}
