// JSON export / import of a whole family ("Export my data"). The file stays on the user's device;
// nothing here touches the network.
import { fail, ok } from './result';
import type { Family, Result } from './types';
import { checkFamily } from './validate';

export function exportFamily(family: Family): string {
  return JSON.stringify(family, null, 2);
}

export function importFamily(json: string): Result<Family> {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return fail('invalid-json', 'The text is not valid JSON.');
  }
  const checked = checkFamily(data);
  return checked.ok ? ok(checked.value) : fail('invalid-schema', checked.message);
}
