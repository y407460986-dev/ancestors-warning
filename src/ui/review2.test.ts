// Step 12b, GPT review round 2 (2026-11-30): five ways a change made meanwhile (Undo, Delete everything, a new image)
// could still corrupt, bring back or duplicate the family record. Each case as the review describes it. Every person
// here is invented.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { updatePerson } from '../core/graph';
import type { Condition, Family, Person } from '../core/graph';
import { draftConditions } from '../core/record';
import { createFictionalFamily } from '../demo/fictional-family';
import { conditionChange, conditionChanges, conditionFormFrom, entryFor, readConditionForm } from './condition-form';
import { addedToExample, holdsSomeoneReal } from './example';
import { createLedger } from './flow';
import { meOnly, recordOf, withRelative } from './flow/test-families';
import { personChanges, personFormFrom, readPersonForm } from './person-form';
import type { LifeRule } from './person-form';

const RULE: LifeRule = { nowYear: 2026, fixed: null };
const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');
const person = (family: Family, id: string): Person => family.people[id] as Person;
function must(result: { ok: true; value: Family } | { ok: false; error: { code: string } }): Family {
  if (!result.ok) throw new Error(result.error.code);
  return result.value;
}

describe('1. a text-only illness edit keeps the latest category', () => {
  const colon: Condition = {
    id: 'c1',
    originalText: 'Cancer of colon',
    modernTerm: 'colorectal cancer: cancer of the large bowel',
    category: 'colorectal-cancer',
    heritability: 'may_run_in_families',
    ageAtDiagnosis: 42,
    certainty: 'confirmed',
  };
  const family = must(updatePerson(withRelative(meOnly(), 'me', 'father', 'dad', { living: true, birthYear: 1950 }), 'dad', { conditions: [colon] }));

  it('Not sure, reopen, Undo, edit the wording only: the bowel cancer category and its meaning stay', () => {
    const ledger = createLedger(recordOf(family));
    const before = ledger.current();
    const { category: _c, modernTerm: _m, heritability: _h, ...notSure } = colon;
    expect(ledger.apply((f) => updatePerson(f, 'dad', { conditions: [notSure as Condition] })).ok).toBe(true);
    const opened = conditionFormFrom(notSure as Condition, draftConditions(notSure.originalText)); // reopened on "Not sure"
    ledger.replace(before); // Undo: the category is back
    const now = { ...opened, text: 'Carcinoma of colon' };
    const drafts = draftConditions(now.text);
    const result = readConditionForm(now, drafts);
    if (!result.ok) throw new Error('fixture');
    const changes = conditionChanges(opened, now, result.condition, entryFor(drafts, now.chosenTerm));
    expect(Object.hasOwn(changes, 'category')).toBe(false);
    expect(ledger.apply(conditionChange('dad', 'c1', result.condition, changes)).ok).toBe(true);
    expect(person(ledger.current().family, 'dad').conditions[0]).toMatchObject({
      originalText: 'Carcinoma of colon',
      category: 'colorectal-cancer',
      heritability: 'may_run_in_families',
      ageAtDiagnosis: 42,
    });
  });

  it('a category the person changed still goes, with its meaning', () => {
    const opened = conditionFormFrom(colon, draftConditions(colon.originalText));
    const now = { ...opened, category: '' as const };
    const drafts = draftConditions(now.text);
    const result = readConditionForm(now, drafts);
    if (!result.ok) throw new Error('fixture');
    const changes = conditionChanges(opened, now, result.condition, entryFor(drafts, now.chosenTerm));
    const saved = must(conditionChange('dad', 'c1', result.condition, changes)(family));
    const c = person(saved, 'dad').conditions[0] as Condition;
    expect(c.category).toBeUndefined();
    expect(c.modernTerm).toBeUndefined();
  });
});

describe('2. a death year saved from an open form never leaves a living person with a death year', () => {
  it('died, reopen, Undo, change only the year: saved as has died with that year', () => {
    const family = withRelative(meOnly(), 'me', 'father', 'dad', { living: true, birthYear: 1950 });
    const ledger = createLedger(recordOf(family));
    const before = ledger.current();
    expect(ledger.apply((f) => updatePerson(f, 'dad', { living: false, deathYear: 2001 })).ok).toBe(true);
    const opened = personFormFrom(person(ledger.current().family, 'dad'));
    ledger.replace(before); // Undo: living again
    const now = { ...opened, deathYear: '2002' };
    const input = readPersonForm(now, RULE);
    if (!input.ok) throw new Error('fixture');
    const patch = personChanges(opened, now, input.person, RULE);
    expect(patch).toEqual({ living: false, deathYear: 2002 });
    expect(ledger.apply((f) => updatePerson(f, 'dad', patch)).ok).toBe(true);
    expect(person(ledger.current().family, 'dad')).toMatchObject({ living: false, deathYear: 2002 });
  });
});

describe('3. a placeholder of the example that holds the person\'s own details counts', () => {
  const example = createFictionalFamily();
  const top = Object.values(example.family.people).find((p) => p.name === 'Josiah Ashdown') as Person;
  // A sibling of a top ancestor brings two placeholder parents; the sibling is then deleted.
  const withSibling = { ...example, family: withRelative(example.family, top.id, 'brother', 'sib') };
  const placeholder = Object.values(withSibling.family.people).find((p) => p.placeholder === true) as Person;

  it('an empty placeholder counts for nobody', () => {
    expect(addedToExample({ ...withSibling, family: must(updatePerson(withSibling.family, 'sib', { name: 'Fictional sib' })) }).map((p) => p.id)).toEqual(['sib']);
  });

  it('a placeholder with a certificate or an illness is someone real', () => {
    const certified = must(updatePerson(withSibling.family, placeholder.id, { sourceIds: ['s-real'] }));
    expect(holdsSomeoneReal({ ...withSibling, family: certified })).toBe(true);
    const ill = must(updatePerson(withSibling.family, placeholder.id, { conditions: [{ id: 'c9', originalText: 'Dropsy', certainty: 'possible' }] }));
    expect(addedToExample({ ...withSibling, family: ill }).map((p) => p.id)).toContain(placeholder.id);
  });
});

describe('4 and 5, in the sources', () => {
  it('4. Delete everything invalidates a backup still being read, and its question', () => {
    const panel = read('./DataPanel.tsx');
    expect(panel).toMatch(/const ticket = \+\+reads\.current;/);
    expect(panel).toMatch(/if \(ticket !== reads\.current\) return;/);
    expect(panel).toMatch(/async function deleteNow\(\) \{\s*reads\.current\+\+;\s*setPending\(null\);/);
  });

  it('5. a read saved while a new image is prepared comes back as saved', () => {
    const reader = read('./CertificateReader.tsx');
    expect(reader).toMatch(/kept\.image === imageRef\.current\) previousRef\.current = \{ \.\.\.kept, added: true \}/);
  });
});
