// OCR model registry: pure data, no imports (Node tests and scripts/fetch-models.mjs import this file directly).
// Every archive was downloaded once from its upstream URL on 2026-11-20 and measured: byte size, SHA-256, and the
// model_name inside its inference.yml. The browser downloads them only from our own origin: /models/<file>.

export type OcrVariantId = 'pp-ocrv5-mobile-en' | 'pp-ocrv5-mobile' | 'pp-ocrv6-tiny' | 'pp-ocrv6-small';

export interface OcrModelFile {
  modelName: string; // must equal model_name inside the archive's inference.yml
  file: string; // `${modelName}_onnx_infer.tar`, served at /models/<file>
  upstreamUrl: string; // used only by scripts/fetch-models.mjs
  bytes: number;
  sha256: string; // 64 lower-case hex characters
}

export interface OcrVariant {
  id: OcrVariantId;
  label: string;
  det: OcrModelFile;
  rec: OcrModelFile;
}

const UPSTREAM = 'https://paddle-model-ecology.bj.bcebos.com/paddlex/official_inference_model/paddle3.0.0/';

function model(modelName: string, bytes: number, sha256: string): OcrModelFile {
  const file = `${modelName}_onnx_infer.tar`;
  return Object.freeze({ modelName, file, upstreamUrl: `${UPSTREAM}${file}`, bytes, sha256 });
}

const PP_OCRV5_MOBILE_DET = model(
  'PP-OCRv5_mobile_det',
  4_843_520,
  '781056046c9ed77a15c94681605db6a0f62317c2e9cce6931c71da2478d4bc30',
);
const EN_PP_OCRV5_MOBILE_REC = model(
  'en_PP-OCRv5_mobile_rec',
  7_874_560,
  '4424e851309b291b00aab8191cd4314cefbd2d1b2381ff8994019d262fa95e28',
);
const PP_OCRV5_MOBILE_REC = model(
  'PP-OCRv5_mobile_rec',
  16_701_440,
  'f7e792bc836f36e7ef895ad47c426d75b0b75b1650caa6d63fe9418441ffba8c',
);
const PP_OCRV6_TINY_DET = model(
  'PP-OCRv6_tiny_det',
  1_792_000,
  'ff6ab415b0a6e0c488550f2fb5d5046f1719848df220b2dc21b56402a65bc05d',
);
const PP_OCRV6_TINY_REC = model(
  'PP-OCRv6_tiny_rec',
  4_526_080,
  '1e13b22717b1edd89d4cde4fda272b6c17d5b505c97c2baea99da1a3a2d54b29',
);
const PP_OCRV6_SMALL_DET = model(
  'PP-OCRv6_small_det',
  9_891_840,
  'd218f6fbf0f1c23d2161bd6ac7f5eaa6104fa89955c09290497e31008e2618e4',
);
const PP_OCRV6_SMALL_REC = model(
  'PP-OCRv6_small_rec',
  21_319_680,
  'd267ab077a44a0eedb1ea8f8c542d263f211de8e9d7a029bf9fcfff7e5a88fb1',
);

export const OCR_VARIANTS: readonly OcrVariant[] = Object.freeze([
  Object.freeze({
    id: 'pp-ocrv5-mobile-en',
    label: 'PP-OCRv5 mobile, English recognition',
    det: PP_OCRV5_MOBILE_DET,
    rec: EN_PP_OCRV5_MOBILE_REC,
  }),
  Object.freeze({
    id: 'pp-ocrv5-mobile',
    label: 'PP-OCRv5 mobile, multilingual recognition',
    det: PP_OCRV5_MOBILE_DET,
    rec: PP_OCRV5_MOBILE_REC,
  }),
  Object.freeze({ id: 'pp-ocrv6-tiny', label: 'PP-OCRv6 tiny', det: PP_OCRV6_TINY_DET, rec: PP_OCRV6_TINY_REC }),
  Object.freeze({ id: 'pp-ocrv6-small', label: 'PP-OCRv6 small', det: PP_OCRV6_SMALL_DET, rec: PP_OCRV6_SMALL_REC }),
]);

export const DEFAULT_OCR_VARIANT: OcrVariantId = 'pp-ocrv5-mobile-en';

export function getOcrVariant(id: OcrVariantId): OcrVariant {
  const variant = OCR_VARIANTS.find((candidate) => candidate.id === id);
  if (variant === undefined) {
    throw new Error(`Unknown OCR variant "${String(id)}". Known: ${OCR_VARIANTS.map((v) => v.id).join(', ')}.`);
  }
  return variant;
}
