// R lamp.ts: the lamp is read and written through a storage function, and nothing ever throws.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { LAMP_KEY, otherLamp, readLamp, startLamp, writeLamp } from './lamp';
import type { LampStorage } from './lamp';

function memory(initial: Record<string, string> = {}): LampStorage & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => (Object.hasOwn(data, key) ? (data[key] as string) : null),
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

const throwing = (): LampStorage => {
  throw new Error('storage is blocked');
};

const brokenItems: LampStorage = {
  getItem: () => {
    throw new Error('cannot read');
  },
  setItem: () => {
    throw new Error('quota exceeded');
  },
};

describe('lamp', () => {
  it('uses the contract key', () => {
    expect(LAMP_KEY).toBe('ancestors-warning.lamp');
  });

  it('reads day only for exactly "day"', () => {
    expect(readLamp(() => memory({ [LAMP_KEY]: 'day' }))).toBe('day');
    for (const value of ['night', 'Day', ' day', 'day ', '', 'light', 'true']) {
      expect(readLamp(() => memory({ [LAMP_KEY]: value })), value).toBe('night');
    }
    expect(readLamp(() => memory())).toBe('night');
    expect(readLamp(() => memory({ other: 'day' }))).toBe('night');
  });

  it('reads night when anything throws', () => {
    expect(readLamp(throwing)).toBe('night');
    expect(readLamp(() => brokenItems)).toBe('night');
  });

  it('writes the lamp under the key and never throws', () => {
    const storage = memory();
    writeLamp(() => storage, 'day');
    expect(storage.data).toEqual({ [LAMP_KEY]: 'day' });
    expect(readLamp(() => storage)).toBe('day');
    writeLamp(() => storage, 'night');
    expect(readLamp(() => storage)).toBe('night');
    expect(() => writeLamp(throwing, 'day')).not.toThrow();
    expect(() => writeLamp(() => brokenItems, 'night')).not.toThrow();
  });

  it('switches to the other lamp', () => {
    expect(otherLamp('night')).toBe('day');
    expect(otherLamp('day')).toBe('night');
    expect(otherLamp(otherLamp('day'))).toBe('day');
  });

  it('starts with the stored choice, else daylight only when more contrast is asked for', () => {
    expect(startLamp(() => memory({ [LAMP_KEY]: 'night' }), true)).toBe('night');
    expect(startLamp(() => memory({ [LAMP_KEY]: 'day' }), false)).toBe('day');
    expect(startLamp(() => memory(), true)).toBe('day');
    expect(startLamp(() => memory(), false)).toBe('night');
    expect(startLamp(() => memory({ [LAMP_KEY]: 'sepia' }), false)).toBe('night');
    expect(startLamp(throwing, true)).toBe('day');
    expect(startLamp(throwing, false)).toBe('night');
  });

  it('property: whatever is stored, the lamp is night or day and round-trips', () => {
    fc.assert(
      fc.property(fc.string(), fc.constantFrom('night' as const, 'day' as const), (stored, lamp) => {
        const storage = memory({ [LAMP_KEY]: stored });
        expect(readLamp(() => storage)).toBe(stored === 'day' ? 'day' : 'night');
        writeLamp(() => storage, lamp);
        expect(readLamp(() => storage)).toBe(lamp);
      }),
    );
  });
});
