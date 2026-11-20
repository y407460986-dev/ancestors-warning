import { describe, expect, it } from 'vitest';
import { DEFAULT_OCR_VARIANT, OCR_VARIANTS, getOcrVariant } from './models';
import type { OcrVariantId } from './models';

const UPSTREAM = 'https://paddle-model-ecology.bj.bcebos.com/paddlex/official_inference_model/paddle3.0.0/';

describe('OCR model registry', () => {
  it('has the four contract variants with their model names, default pp-ocrv5-mobile-en', () => {
    expect(OCR_VARIANTS.map((v) => [v.id, v.det.modelName, v.rec.modelName])).toEqual([
      ['pp-ocrv5-mobile-en', 'PP-OCRv5_mobile_det', 'en_PP-OCRv5_mobile_rec'],
      ['pp-ocrv5-mobile', 'PP-OCRv5_mobile_det', 'PP-OCRv5_mobile_rec'],
      ['pp-ocrv6-tiny', 'PP-OCRv6_tiny_det', 'PP-OCRv6_tiny_rec'],
      ['pp-ocrv6-small', 'PP-OCRv6_small_det', 'PP-OCRv6_small_rec'],
    ]);
    expect(DEFAULT_OCR_VARIANT).toBe('pp-ocrv5-mobile-en');
  });

  it('names every archive after its model and points at the upstream URL', () => {
    for (const variant of OCR_VARIANTS) {
      for (const file of [variant.det, variant.rec]) {
        expect(file.file).toBe(`${file.modelName}_onnx_infer.tar`);
        expect(file.upstreamUrl).toBe(`${UPSTREAM}${file.file}`);
        expect(file.sha256).toMatch(/^[0-9a-f]{64}$/);
        expect(Number.isInteger(file.bytes) && file.bytes > 0 && file.bytes % 512 === 0).toBe(true); // ustar blocks
      }
      expect(variant.label.trim()).not.toBe('');
    }
  });

  it('records the measured byte size and SHA-256 of each of the 7 distinct archives', () => {
    const files = new Map(OCR_VARIANTS.flatMap((v) => [v.det, v.rec]).map((f) => [f.file, [f.bytes, f.sha256]]));
    expect(Object.fromEntries(files)).toEqual({
      'PP-OCRv5_mobile_det_onnx_infer.tar': [4843520, '781056046c9ed77a15c94681605db6a0f62317c2e9cce6931c71da2478d4bc30'],
      'en_PP-OCRv5_mobile_rec_onnx_infer.tar': [7874560, '4424e851309b291b00aab8191cd4314cefbd2d1b2381ff8994019d262fa95e28'],
      'PP-OCRv5_mobile_rec_onnx_infer.tar': [16701440, 'f7e792bc836f36e7ef895ad47c426d75b0b75b1650caa6d63fe9418441ffba8c'],
      'PP-OCRv6_tiny_det_onnx_infer.tar': [1792000, 'ff6ab415b0a6e0c488550f2fb5d5046f1719848df220b2dc21b56402a65bc05d'],
      'PP-OCRv6_tiny_rec_onnx_infer.tar': [4526080, '1e13b22717b1edd89d4cde4fda272b6c17d5b505c97c2baea99da1a3a2d54b29'],
      'PP-OCRv6_small_det_onnx_infer.tar': [9891840, 'd218f6fbf0f1c23d2161bd6ac7f5eaa6104fa89955c09290497e31008e2618e4'],
      'PP-OCRv6_small_rec_onnx_infer.tar': [21319680, 'd267ab077a44a0eedb1ea8f8c542d263f211de8e9d7a029bf9fcfff7e5a88fb1'],
    });
  });

  it('shares one record when two variants use the same archive', () => {
    expect(getOcrVariant('pp-ocrv5-mobile').det).toEqual(getOcrVariant('pp-ocrv5-mobile-en').det);
  });

  it('looks up a variant by id and rejects unknown ids', () => {
    expect(getOcrVariant('pp-ocrv6-tiny').id).toBe('pp-ocrv6-tiny');
    expect(() => getOcrVariant('pp-ocrv9' as OcrVariantId)).toThrow(/Unknown OCR variant/);
  });

  it('is frozen', () => {
    expect(Object.isFrozen(OCR_VARIANTS)).toBe(true);
    expect(Object.isFrozen(OCR_VARIANTS[0]?.det)).toBe(true);
  });
});
