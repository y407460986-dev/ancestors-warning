// Step 12b R1 (kickoff/acceptance/12b-ease-fixes.md): a form saves only what the person changed in it, so a change
// made while it was open (Undo, a certificate saved for the same person) is kept. R8: every field of the illness form
// counts as unsaved work. Every person here is invented.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { updatePerson } from '../core/graph';
import type { Condition, Family, Person } from '../core/graph';
import { draftConditions } from '../core/record';
import { conditionChange, conditionChanges, conditionFormChanged, conditionFormFrom, patchCondition, readConditionForm } from './condition-form';
import type { ConditionFormState } from './condition-form';
import { createLedger } from './flow';
import { meOnly, recordOf, withRelative } from './flow/test-families';
import { personChanges, personFormFrom, readPersonForm } from './person-form';
import type { LifeRule, PersonFormState } from './person-form';

const RULE: LifeRule = { nowYear: 2026, fixed: null };

function must(result: { ok: true; value: Family } | { ok: false; error: { code: string } }): Family {
  if (!result.ok) throw new Error(result.error.code);
  return result.value;
}

/** Me, my mother, and her mother "Grandmother Fictional" (recorded as living, born 1920). */
function withGrandmother(): Family {
  const mum = withRelative(meOnly(), 'me', 'mother', 'mum', { living: false, birthYear: 1950 });
  return withRelative(mum, 'mum', 'mother', 'gran', { name: 'Grandmother Fictional', living: true, birthYear: 1920 });
}

/** What the form's save hands to the ledger, as EditPersonForm builds it. */
function saveForm(opened: PersonFormState, now: PersonFormState, id: string, wasPlaceholder = false) {
  const read = readPersonForm(now, RULE);
  if (!read.ok) throw new Error(JSON.stringify(read.errors));
  const patch = personChanges(opened, now, read.person, RULE, wasPlaceholder);
  return { patch, change: (family: Family) => updatePerson(family, id, patch) };
}

const person = (family: Family, id: string): Person => family.people[id] as Person;

describe('R1: the person form hands over only what the person changed', () => {
  it('keeps a death year saved meanwhile when only the birthplace is saved', () => {
    const ledger = createLedger(recordOf(withGrandmother()));
    const opened = personFormFrom(person(ledger.current().family, 'gran')); // the form opens on "living"
    // Meanwhile a certificate is saved for her on the reader (My family stays mounted, N3).
    expect(ledger.apply((family) => updatePerson(family, 'gran', { living: false, deathYear: 1990 })).ok).toBe(true);
    const { patch, change } = saveForm(opened, { ...opened, birthplace: 'Ohio' }, 'gran');
    expect(patch).toEqual({ birthplace: 'Ohio' });
    expect(ledger.apply(change).ok).toBe(true);
    expect(person(ledger.current().family, 'gran')).toMatchObject({ living: false, deathYear: 1990, birthplace: 'Ohio', birthYear: 1920 });
  });

  it('keeps a name that Undo brought back when only the birthplace is saved', () => {
    const ledger = createLedger(recordOf(withGrandmother()));
    const before = ledger.current();
    expect(ledger.apply((family) => updatePerson(family, 'gran', { name: 'Renamed Fictional' })).ok).toBe(true);
    const opened = personFormFrom(person(ledger.current().family, 'gran')); // opened on the new name
    ledger.replace(before); // Undo
    const { change } = saveForm(opened, { ...opened, birthplace: 'Ohio' }, 'gran');
    expect(ledger.apply(change).ok).toBe(true);
    expect(person(ledger.current().family, 'gran')).toMatchObject({ name: 'Grandmother Fictional', birthplace: 'Ohio' });
  });

  it('hands over living and the death year together when living or died changed', () => {
    const family = withRelative(meOnly(), 'me', 'father', 'dad', { living: false, deathYear: 1990, birthYear: 1950 });
    const opened = personFormFrom(person(family, 'dad'));
    const { patch, change } = saveForm(opened, { ...opened, life: 'living' }, 'dad');
    expect(patch).toEqual({ living: true, deathYear: undefined });
    const saved = person(must(change(family)), 'dad');
    expect(saved.living).toBe(true);
    expect(Object.hasOwn(saved, 'deathYear')).toBe(false);
    // Only the death year changed, the person still "has died".
    expect(saveForm(opened, { ...opened, deathYear: '1991' }, 'dad').patch).toEqual({ living: false, deathYear: 1991 });
  });

  it('records a placeholder when its details are saved', () => {
    const family = withRelative(meOnly(), 'me', 'sister', 'sis'); // gives me two placeholder parents
    const opened = personFormFrom(person(family, 'sis-a'));
    expect(opened.life).toBeNull();
    const { patch } = saveForm(opened, { ...opened, name: 'Father Fictional', life: 'died' }, 'sis-a', true);
    expect(patch).toEqual({ name: 'Father Fictional', living: false, deathYear: undefined, placeholder: false });
  });

  it('shows the error of a person who is gone, and changes nothing', () => {
    const ledger = createLedger(recordOf(withGrandmother()));
    const opened = personFormFrom(person(ledger.current().family, 'gran'));
    const { change } = saveForm(opened, { ...opened, birthplace: 'Ohio' }, 'nobody');
    const before = ledger.current();
    const result = ledger.apply(change);
    expect(result).toMatchObject({ ok: false, error: { code: 'unknown-person' } });
    expect(ledger.current()).toBe(before);
  });

  it('Property 12: every field the form did not change keeps the latest value', () => {
    const name = fc.constantFrom('Ann Fictional', 'Bo Fictional');
    const place = fc.constantFrom('', 'Ohio', 'Cornwall, England');
    const year = fc.option(fc.integer({ min: 1850, max: 1940 }), { nil: undefined });
    fc.assert(
      fc.property(
        fc.record({ name, birthplace: place, birthYear: year }),
        fc.record({ name, birthplace: place, birthYear: year }),
        fc.record({ name: fc.boolean(), birthplace: fc.boolean(), birthYear: fc.boolean() }),
        (meanwhile, typed, edits) => {
          const start = withGrandmother();
          const opened = personFormFrom(person(start, 'gran'));
          const latest = must(
            updatePerson(start, 'gran', {
              name: meanwhile.name,
              birthplace: meanwhile.birthplace === '' ? undefined : meanwhile.birthplace,
              birthYear: meanwhile.birthYear,
            }),
          );
          const now: PersonFormState = {
            ...opened,
            name: edits.name ? typed.name : opened.name,
            birthplace: edits.birthplace ? typed.birthplace : opened.birthplace,
            birthYear: edits.birthYear ? (typed.birthYear === undefined ? '' : String(typed.birthYear)) : opened.birthYear,
          };
          const { change } = saveForm(opened, now, 'gran');
          const saved = person(must(change(latest)), 'gran');
          const was = person(latest, 'gran');
          const changed = (key: 'name' | 'birthplace' | 'birthYear') => now[key] !== opened[key];
          expect(saved.name).toBe(changed('name') ? now.name : was.name);
          expect(saved.birthplace).toBe(changed('birthplace') ? (now.birthplace === '' ? undefined : now.birthplace) : was.birthplace);
          expect(saved.birthYear).toBe(changed('birthYear') ? (now.birthYear === '' ? undefined : Number(now.birthYear)) : was.birthYear);
          expect(saved.living).toBe(was.living);
          expect(saved.conditions).toEqual(was.conditions);
        },
      ),
      { numRuns: 150 },
    );
  });
});

describe('R1: the illness form hands over only the fields of that illness the person changed', () => {
  const dropsy: Condition = {
    id: 'c1',
    originalText: 'Dropsy',
    modernTerm: 'swelling caused by fluid building up in the body',
    category: 'other',
    heritability: 'unclear',
    ageAtDeath: 52,
    certainty: 'possible',
    sourceId: 's1',
  };
  const ill = must(updatePerson(withGrandmother(), 'gran', { living: false, conditions: [dropsy] }));
  const openedOn = (condition: Condition): ConditionFormState => conditionFormFrom(condition, draftConditions(condition.originalText));

  function saveIllness(opened: ConditionFormState, now: ConditionFormState, conditionId = 'c1') {
    const drafts = draftConditions(now.text);
    const read = readConditionForm(now, drafts);
    if (!read.ok) throw new Error(JSON.stringify(read.errors));
    return conditionChange('gran', conditionId, read.condition, conditionChanges(opened, now, read.condition));
  }

  it('keeps an age changed meanwhile, and the source, when only "how sure" is saved', () => {
    const ledger = createLedger(recordOf(ill));
    const opened = openedOn(dropsy);
    // Meanwhile the age at death is corrected in another way.
    const corrected = { ...dropsy, ageAtDeath: 53 };
    expect(ledger.apply((family) => updatePerson(family, 'gran', { conditions: [corrected] })).ok).toBe(true);
    expect(ledger.apply(saveIllness(opened, { ...opened, certainty: 'confirmed' })).ok).toBe(true);
    expect(person(ledger.current().family, 'gran').conditions).toEqual([{ ...corrected, certainty: 'confirmed' }]);
  });

  it('hands over the meaning as one group when the text changed', () => {
    const opened = openedOn(dropsy);
    const now = { ...opened, text: 'Apoplexy', category: 'stroke' as const, categoryTouched: true };
    const read = readConditionForm(now, draftConditions(now.text));
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    const changes = conditionChanges(opened, now, read.condition);
    expect(Object.keys(changes).sort()).toEqual(['category', 'heritability', 'modernTerm', 'originalText']);
    expect(patchCondition(dropsy, changes)).toMatchObject({ id: 'c1', sourceId: 's1', originalText: 'Apoplexy', category: 'stroke', ageAtDeath: 52 });
  });

  it('clears an age that was emptied, and nothing else', () => {
    const opened = openedOn(dropsy);
    const now = { ...opened, ageAtDeath: '' };
    const read = readConditionForm(now, draftConditions(now.text));
    if (!read.ok) throw new Error('fixture');
    const changes = conditionChanges(opened, now, read.condition);
    expect(changes).toEqual({ ageAtDeath: undefined });
    const patched = patchCondition(dropsy, changes);
    expect(Object.hasOwn(patched, 'ageAtDeath')).toBe(false);
    const { ageAtDeath: _ageAtDeath, ...rest } = dropsy;
    expect(patched).toEqual(rest);
  });

  it('never adds an illness again that is gone, and shows an error', () => {
    const ledger = createLedger(recordOf(ill));
    const opened = openedOn(dropsy);
    expect(ledger.apply((family) => updatePerson(family, 'gran', { conditions: [] })).ok).toBe(true); // removed, or undone
    const before = ledger.current();
    const result = ledger.apply(saveIllness(opened, { ...opened, certainty: 'confirmed' }));
    expect(result).toMatchObject({ ok: false, error: { code: 'unknown-person' } });
    expect(ledger.current()).toBe(before);
    expect(person(ledger.current().family, 'gran').conditions).toEqual([]);
  });

  it('adds a new illness whole, and refuses one for a person who is gone', () => {
    const condition = { originalText: 'Sugar diabetes', certainty: 'probable' as const };
    const added = conditionChange('gran', 'c2', condition, null)(ill);
    expect(added.ok && person(added.value, 'gran').conditions.map((c) => c.id)).toEqual(['c1', 'c2']);
    expect(conditionChange('nobody', 'c2', condition, null)(ill)).toMatchObject({ ok: false, error: { code: 'unknown-person' } });
  });
});

describe('R8: every field of the illness form counts as unsaved work', () => {
  const empty = conditionFormFrom(null, []);
  it('is unchanged when nothing was changed', () => {
    expect(conditionFormChanged(empty, { ...empty })).toBe(false);
    expect(conditionFormChanged(empty, { ...empty, text: '  ' })).toBe(false);
  });
  it('counts the text, the category, the chosen term, both ages and how it is known', () => {
    const changes: Array<Partial<ConditionFormState>> = [
      { text: 'Dropsy' },
      { category: 'stroke' },
      { chosenTerm: 'dropsy' },
      { ageAtDiagnosis: '42' },
      { ageAtDeath: '52' },
      { certainty: 'confirmed' },
    ];
    for (const change of changes) expect(conditionFormChanged(empty, { ...empty, ...change }), JSON.stringify(change)).toBe(true);
  });
});
