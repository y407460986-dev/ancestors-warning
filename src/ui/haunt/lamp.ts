// The lamp (kickoff/acceptance/11-haunting.md, R and L): night is the default, daylight is chosen with the lamp
// switch. Pure: the storage is passed in as a function, so nothing here touches the browser by itself.

export type Lamp = 'night' | 'day';

/** The part of a Web Storage object the lamp uses. */
export interface LampStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Where the choice is kept on this device. It is never sent anywhere. */
export const LAMP_KEY = 'ancestors-warning.lamp';

/** The stored value, or null when there is none or the storage cannot be read. */
function storedValue(storage: () => LampStorage): string | null {
  try {
    const value = storage().getItem(LAMP_KEY);
    return typeof value === 'string' ? value : null;
  } catch {
    return null;
  }
}

/** `'day'` only when exactly `'day'` is stored; `'night'` otherwise, also when anything throws. */
export function readLamp(storage: () => LampStorage): Lamp {
  return storedValue(storage) === 'day' ? 'day' : 'night';
}

/** Stores the lamp; never throws. */
export function writeLamp(storage: () => LampStorage, lamp: Lamp): void {
  try {
    storage().setItem(LAMP_KEY, lamp === 'day' ? 'day' : 'night');
  } catch {
    // a full or blocked storage only means the choice is not remembered
  }
}

export function otherLamp(lamp: Lamp): Lamp {
  return lamp === 'day' ? 'night' : 'day';
}

/**
 * The lamp to start with: the stored choice when there is one (exactly `'night'` or `'day'`), else daylight for
 * someone whose system asks for more contrast, else night.
 */
export function startLamp(storage: () => LampStorage, moreContrast: boolean): Lamp {
  const value = storedValue(storage);
  if (value === 'day' || value === 'night') return value;
  return moreContrast === true ? 'day' : 'night';
}
