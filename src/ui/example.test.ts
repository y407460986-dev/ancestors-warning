// Step 12b R5: the example family is the example only while nobody was added to it. Every person here is invented.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { addPerson, updatePerson } from '../core/graph';
import { addRelative, createRecord } from '../core/record';
import type { FamilyRecord } from '../core/record';
import { familyTreeCopy } from '../content/family-tree';
import { createFictionalFamily } from '../demo/fictional-family';
import { addedToExample, holdsSomeoneReal } from './example';
import { meOnly, recordOf } from './flow/test-families';

function withFamily(record: FamilyRecord, change: (family: FamilyRecord['family']) => { ok: true; value: FamilyRecord['family'] } | { ok: false }): FamilyRecord {
  const result = change(record.family);
  if (!result.ok) throw new Error('fixture');
  return { ...record, family: result.value };
}

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');

describe('R5: who was added to the example', () => {
  it('holds nobody real when empty or untouched', () => {
    expect(holdsSomeoneReal(createRecord())).toBe(false);
    expect(addedToExample(createFictionalFamily())).toEqual([]);
    expect(holdsSomeoneReal(createFictionalFamily())).toBe(false);
  });

  it('names a real relative added to the example, but not the placeholders that came with them', () => {
    // A sister of Josiah (who has no parents in the example) brings two placeholder parents.
    const record = withFamily(createFictionalFamily(), (family) =>
      addRelative(family, {
        anchorId: 'fictional-josiah',
        relation: 'sibling',
        id: 'added-sarah',
        person: { name: 'Sarah Fictional', sex: 'female', living: false },
        placeholderIds: ['ph-1', 'ph-2'],
      }),
    );
    expect(addedToExample(record).map((person) => person.name)).toEqual(['Sarah Fictional']);
    expect(holdsSomeoneReal(record)).toBe(true);
  });

  it('counts an example person who now carries a certificate', () => {
    const record = withFamily(createFictionalFamily(), (family) => updatePerson(family, 'fictional-josiah', { sourceIds: ['source-1'] }));
    expect(addedToExample(record).map((person) => person.id)).toEqual(['fictional-josiah']);
  });

  it('counts everyone in a real record (B2 as before)', () => {
    const real = recordOf(meOnly());
    expect(holdsSomeoneReal(real)).toBe(true);
    const two = withFamily(real, (family) => addPerson(family, 'x', { name: 'Fictional X', sex: 'unknown', living: true }));
    expect(addedToExample(two)).toHaveLength(2);
  });

  it('has the two new words, joined as in deletedLinks', () => {
    expect(familyTreeCopy.example.clearTitle).toBe('Clear the example and the people you added?');
    expect(familyTreeCopy.example.clearText(['Ann'])).toBe('The example also holds Ann, added by you. Clearing it removes them too.');
    expect(familyTreeCopy.example.clearText(['Ann', 'Bo', 'Cy'])).toBe(
      'The example also holds Ann, Bo and Cy, added by you. Clearing it removes them too.',
    );
    expect(familyTreeCopy.example.clearText('Ann and Bo')).toBe('The example also holds Ann and Bo, added by you. Clearing it removes them too.');
  });

  it('is wired so: both decisions read the latest record, and the banner asks with Keep and Clear the example', () => {
    const app = read('../App.tsx');
    expect(app).toMatch(/added=\{\(\) => addedToExample\(ledger\.current\(\)\)/);
    expect(app).toMatch(/latest=\{\(\) => ledger\.current\(\)\}/);
    const banner = read('./FictionalBanner.tsx');
    expect(banner).toMatch(/title=\{treeCopy\.example\.clearTitle\}/);
    expect(banner).toMatch(/confirmLabel=\{treeCopy\.example\.clear\}/);
    expect(banner).toMatch(/cancelLabel=\{copy\.common\.keep\}/);
    expect(banner).toMatch(/treeCopy\.example\.clearText\(/);
    const panel = read('./DataPanel.tsx');
    expect(panel).toMatch(/holdsSomeoneReal\(latest\(\)\)/);
    expect(panel).not.toMatch(/holdsSomeoneReal\(record\)/);
  });
});
