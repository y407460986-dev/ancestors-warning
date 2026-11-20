// The field locator on real OCR output: the 20 public-domain certificates in eval/certificates/, read in the browser
// by the app's own engine (PaddleOCR.js 0.4.2, pp-ocrv5-mobile-en, WebAssembly). The fixtures are read-only.
/// <reference types="node" />
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FIELD_KEYS, locateFields } from './index';
import type { CertificateFields, FieldKey, OcrLine } from './index';

interface OcrFixture {
  source: string;
  engine: string;
  captured: string;
  width: number;
  height: number;
  lines: OcrLine[];
}

const FIXTURE_DIR = new URL('../../../eval/ocr/pp-ocrv5-mobile-en/', import.meta.url);
const FIXTURES: ReadonlyArray<readonly [string, OcrFixture]> = readdirSync(FIXTURE_DIR)
  .filter((name) => name.endsWith('.json'))
  .sort()
  .map((name) => [name, JSON.parse(readFileSync(new URL(name, FIXTURE_DIR), 'utf8')) as OcrFixture] as const);

/** A small seeded generator (mulberry32), so every run shuffles the same way. */
function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function permutation(length: number, seed: number): number[] {
  const next = random(seed);
  const order = Array.from({ length }, (_, i) => i);
  for (let i = length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [order[i], order[j]] = [order[j] as number, order[i] as number];
  }
  return order;
}

function texts(fields: CertificateFields): Record<FieldKey, string> {
  return Object.fromEntries(FIELD_KEYS.map((key) => [key, fields[key].text])) as Record<FieldKey, string>;
}

describe('real OCR fixtures (eval/ocr/pp-ocrv5-mobile-en/)', () => {
  it('has one fixture for each of the 20 test certificates', () => {
    expect(FIXTURES).toHaveLength(20);
    for (const [name, fixture] of FIXTURES) {
      expect(fixture.source).toBe(`eval/certificates/${name.replace(/\.json$/, '.jpg')}`);
      expect(Array.isArray(fixture.lines)).toBe(true);
    }
  });

  describe.each(FIXTURES)('%s', (_name, fixture) => {
    const lines = fixture.lines;

    it('locates fields without throwing, and every output word comes from an input line', () => {
      const fields = locateFields(lines);
      expect(Object.keys(fields)).toEqual([...FIELD_KEYS]);
      for (const key of FIELD_KEYS) {
        for (const word of fields[key].text.split(' ').filter((w) => w !== '')) {
          expect(lines.some((l) => l.text.includes(word)), `${key}: "${word}"`).toBe(true);
        }
      }
    });

    it('gives valid, ascending lineIndexes', () => {
      const fields = locateFields(lines);
      for (const key of FIELD_KEYS) {
        const indexes = fields[key].lineIndexes;
        expect(indexes.every((i) => Number.isInteger(i) && i >= 0 && i < lines.length), key).toBe(true);
        expect(indexes, key).toEqual([...new Set(indexes)].sort((a, b) => a - b));
      }
    });

    it('gives the same texts when the lines are shuffled', () => {
      const original = locateFields(lines);
      for (const seed of [1, 2, 3, 20261120, 1912]) {
        const order = permutation(lines.length, seed);
        const shuffled = locateFields(order.map((i) => lines[i] as OcrLine));
        expect(texts(shuffled)).toEqual(texts(original));
        for (const key of FIELD_KEYS) {
          const mapped = shuffled[key].lineIndexes.map((i) => order[i] as number).sort((a, b) => a - b);
          expect(mapped, key).toEqual(original[key].lineIndexes);
        }
      }
    });
  });

  it('reads the 1912 Margaret W. Kane certificate exactly as the 05b rules do (OCR spellings kept as read)', () => {
    const fixture = FIXTURES.find(([name]) => name === '1912-margaret-w-kane.json')?.[1];
    expect(fixture).toBeDefined();
    const fields = locateFields((fixture as OcrFixture).lines);
    expect(texts(fields)).toEqual({
      fullName: 'Koargane Buske',
      sex: 'Female',
      dateOfBirth: 'March 15th 1832',
      age: '80 2',
      birthplace: 'Forland',
      fatherName: 'John Kant',
      fatherBirthplace: 'Jraland',
      motherMaidenName: 'Not Knoon',
      motherBirthplace: 'Jrrland',
      dateOfDeath: '1912',
      causeOfDeath: 'Canli Candiae dilitatin 2ds',
      contributoryCause: '',
    });
    // The contributory label was found; nothing was written there.
    expect(fields.contributoryCause.labelBox).toBeDefined();
    expect(fields.contributoryCause.needsReview).toBe(true);
  });
});
