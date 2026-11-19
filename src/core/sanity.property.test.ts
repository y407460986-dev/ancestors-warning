import { describe, it } from 'vitest';
import fc from 'fast-check';

describe('tooling sanity (property-based)', () => {
  it('fast-check runs: concatenated string length is the sum of the parts', () => {
    fc.assert(
      fc.property(fc.string(), fc.string(), (a, b) => (a + b).length === a.length + b.length),
    );
  });
});
