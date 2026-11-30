// Examples for every function of the pure flow module (kickoff/acceptance/12-ease.md, R).
import { describe, expect, it } from 'vitest';
import { parentsOf } from '../../core/graph';
import type { Family } from '../../core/graph';
import type { ElderQuestion } from '../../core/insights';
import {
  RELATION_WORDS,
  afterCommit,
  canAddParent,
  connectPerson,
  createLedger,
  defaultRelation,
  elderAction,
  hashOfView,
  lifeFromYears,
  navViews,
  nextToCheck,
  pressUndo,
  reachable,
  relationChoices,
  relationOf,
  stillToCheck,
  viewOfHash,
  wordsForSex,
} from './index';
import type { View } from './index';
import { meOnly, recordOf, withRelative, withStranger } from './test-families';

const ALL = ['mother', 'father', 'sister', 'brother', 'daughter', 'son'];

describe('relation words', () => {
  it('are the six words in order, each a relation with a sex', () => {
    expect(RELATION_WORDS).toEqual(ALL);
    expect(relationOf('mother')).toEqual({ relation: 'parent', sex: 'female' });
    expect(relationOf('father')).toEqual({ relation: 'parent', sex: 'male' });
    expect(relationOf('sister')).toEqual({ relation: 'sibling', sex: 'female' });
    expect(relationOf('brother')).toEqual({ relation: 'sibling', sex: 'male' });
    expect(relationOf('daughter')).toEqual({ relation: 'child', sex: 'female' });
    expect(relationOf('son')).toEqual({ relation: 'child', sex: 'male' });
  });
});

describe('canAddParent and relationChoices', () => {
  const alone = meOnly();
  const sister = withRelative(alone, 'me', 'sister', 'sis'); // gives me two placeholder parents
  const both = withRelative(withRelative(alone, 'me', 'mother', 'mum'), 'me', 'father', 'dad');
  const fatherAndPlaceholder = withRelative(sister, 'me', 'father', 'dad'); // the placeholder father gave way

  it('refuses an unknown child, allows fewer than two parents', () => {
    expect(canAddParent(alone, 'nobody', 'female')).toBe(false);
    expect(canAddParent(alone, 'me', 'female')).toBe(true);
    expect(canAddParent(withRelative(alone, 'me', 'mother', 'mum'), 'me', 'female')).toBe(true);
  });

  it('with two parents, only a placeholder of the same sex (or an unknown sex) gives way', () => {
    expect(canAddParent(sister, 'me', 'female')).toBe(true);
    expect(canAddParent(sister, 'me', 'male')).toBe(true);
    expect(canAddParent(both, 'me', 'female')).toBe(false);
    expect(canAddParent(both, 'me', 'unknown')).toBe(false);
    expect(canAddParent(fatherAndPlaceholder, 'me', 'male')).toBe(false);
    expect(canAddParent(fatherAndPlaceholder, 'me', 'female')).toBe(true);
    expect(canAddParent(fatherAndPlaceholder, 'me', 'unknown')).toBe(true);
  });

  it('offers every word that can be saved, and [] for an unknown anchor', () => {
    expect(relationChoices(alone, 'me')).toEqual(ALL);
    expect(relationChoices(both, 'me')).toEqual(['sister', 'brother', 'daughter', 'son']);
    expect(relationChoices(fatherAndPlaceholder, 'me')).toEqual(['mother', 'sister', 'brother', 'daughter', 'son']);
    expect(relationChoices(alone, 'nobody')).toEqual([]);
  });

  it('defaults to the first missing parent, else sister', () => {
    expect(defaultRelation(alone, 'me')).toBe('mother');
    expect(defaultRelation(sister, 'me')).toBe('mother'); // placeholders are not real parents
    expect(defaultRelation(withRelative(alone, 'me', 'mother', 'mum'), 'me')).toBe('father');
    expect(defaultRelation(both, 'me')).toBe('sister');
    expect(defaultRelation(alone, 'nobody')).toBe('sister');
  });

  it('keeps only the words of a sex, in order', () => {
    expect(wordsForSex(RELATION_WORDS, 'unknown')).toEqual(ALL);
    expect(wordsForSex(RELATION_WORDS, 'female')).toEqual(['mother', 'sister', 'daughter']);
    expect(wordsForSex(['son', 'father'], 'male')).toEqual(['son', 'father']);
  });
});

describe('connectPerson', () => {
  const base = withStranger(withRelative(meOnly(), 'me', 'mother', 'mum'), 'kane', { sex: 'female', birthYear: 1850 });
  const ids = ['twin', 'ph1', 'ph2'] as const;

  it('makes a parent, a child or a sibling, and keeps the family passed in', () => {
    const before = JSON.stringify(base);
    const asMother = connectPerson(base, 'kane', 'mum', 'mother', ids);
    expect(asMother.ok && parentsOf(asMother.value, 'mum')).toEqual(['kane']);
    const asDaughter = connectPerson(base, 'kane', 'mum', 'daughter', ids);
    expect(asDaughter.ok && parentsOf(asDaughter.value, 'kane')).toEqual(['mum']);
    const asSister = connectPerson(base, 'kane', 'me', 'sister', ids);
    expect(asSister.ok).toBe(true);
    if (asSister.ok) {
      expect(new Set(parentsOf(asSister.value, 'kane'))).toEqual(new Set(parentsOf(asSister.value, 'me')));
      expect(Object.hasOwn(asSister.value.people, 'twin')).toBe(false);
      expect(asSister.value.people.kane).toEqual(base.people.kane);
    }
    expect(JSON.stringify(base)).toBe(before);
  });

  it('Step 12b R3: gives a person of unknown sex the sex of the word, so a mother takes the mother placeholder', () => {
    // A sister gives me two placeholder parents: `sis-a` is "Unknown father" (it sorts first), `sis-b` "Unknown mother".
    const twoPlaceholders = withStranger(withRelative(meOnly(), 'me', 'sister', 'sis'), 'kane', { sex: 'unknown' });
    expect(twoPlaceholders.people['sis-a']).toMatchObject({ placeholder: true, sex: 'male' });
    const before = JSON.stringify(twoPlaceholders);
    const asMother = connectPerson(twoPlaceholders, 'kane', 'me', 'mother', ids);
    expect(asMother.ok).toBe(true);
    if (!asMother.ok) return;
    expect(asMother.value.people.kane?.sex).toBe('female');
    expect(new Set(parentsOf(asMother.value, 'me'))).toEqual(new Set(['kane', 'sis-a'])); // the father's placeholder stays
    expect(Object.hasOwn(asMother.value.people, 'sis-b')).toBe(false);
    expect(JSON.stringify(twoPlaceholders)).toBe(before);
    for (const [word, sex] of [['sister', 'female'], ['brother', 'male'], ['daughter', 'female'], ['son', 'male'], ['father', 'male']] as const) {
      const connected = connectPerson(twoPlaceholders, 'kane', 'me', word, ids);
      expect(connected.ok && connected.value.people.kane?.sex, word).toBe(sex);
    }
    // A known sex is never changed: a man connected as "mother" stays male (and takes no placeholder of hers).
    const man = withStranger(withRelative(meOnly(), 'me', 'sister', 'sis'), 'kane', { sex: 'male' });
    const asMotherMan = connectPerson(man, 'kane', 'me', 'mother', ids);
    expect(asMotherMan.ok && asMotherMan.value.people.kane?.sex).toBe('male');
  });

  it('fails for an unknown person and for a person as their own sibling', () => {
    expect(connectPerson(base, 'nobody', 'me', 'sister', ids)).toMatchObject({ ok: false, error: { code: 'unknown-person' } });
    expect(connectPerson(base, 'kane', 'kane', 'sister', ids)).toMatchObject({ ok: false, error: { code: 'self-link' } });
    expect(connectPerson(base, 'kane', 'kane', 'mother', ids)).toMatchObject({ ok: false });
  });
});

describe('lifeFromYears', () => {
  it('knows "died" from a death year or a very old birth year, else asks', () => {
    expect(lifeFromYears('', '1923', 2026)).toBe('died');
    expect(lifeFromYears('', ' 7 ', 2026)).toBe('died');
    expect(lifeFromYears('1850', '', 2026)).toBe('died');
    expect(lifeFromYears('1916', '', 2026)).toBeNull(); // exactly 110 years
    expect(lifeFromYears('1915', '', 2026)).toBe('died');
    expect(lifeFromYears('1990', '', 2026)).toBeNull();
    expect(lifeFromYears('', '19234', 2026)).toBeNull();
    expect(lifeFromYears('', 'soon', 2026)).toBeNull();
    expect(lifeFromYears('', '', 2026)).toBeNull();
  });
});

describe('undo', () => {
  it('goes back, then forward again', () => {
    const a = recordOf(meOnly());
    const b = recordOf(withRelative(meOnly(), 'me', 'mother', 'mum'));
    expect(afterCommit(a)).toEqual({ record: a, kind: 'undo' });
    const first = pressUndo(afterCommit(a), b);
    expect(first.commit).toBe(a);
    expect(first.next).toEqual({ record: b, kind: 'redo' });
    const second = pressUndo(first.next, a);
    expect(second.commit).toBe(b);
    expect(second.next).toEqual({ record: a, kind: 'undo' });
  });
});

describe('addresses and the nav', () => {
  const table: Array<[View, string]> = [
    ['family', '#my-family'],
    ['tree', '#family-tree'],
    ['reader', '#read-a-certificate'],
    ['questions', '#questions'],
    ['elders', '#ask-your-elders'],
    ['record', '#record-page'],
    ['letters', '#letters'],
  ];
  it('has one address per view, and #finding-… is Questions', () => {
    for (const [view, hash] of table) {
      expect(hashOfView(view)).toBe(hash);
      expect(viewOfHash(hash)).toBe(view);
    }
    expect(viewOfHash('#finding-R1')).toBe('questions');
    expect(viewOfHash('')).toBeNull();
    expect(viewOfHash('#nothing')).toBeNull();
    expect(viewOfHash('my-family')).toBeNull();
  });
  it('shows two ways in without me, five views with me', () => {
    expect(navViews(false)).toEqual(['family', 'reader']);
    expect(navViews(true)).toEqual(['family', 'reader', 'tree', 'questions', 'elders']);
    expect(reachable('tree', false)).toBe('family');
    expect(reachable('reader', false)).toBe('reader');
    expect(reachable('letters', false)).toBe('family');
    expect(reachable('letters', true)).toBe('letters');
  });
});

describe('details to check', () => {
  const keys = ['a', 'b', 'c', 'd'] as const;
  it('are those that need review and were not confirmed, in key order', () => {
    expect(stillToCheck(keys, new Set(['d', 'b', 'c']), new Set(['c']))).toEqual(['b', 'd']);
    expect(stillToCheck(keys, (key) => key !== 'a', ['b'])).toEqual(['c', 'd']);
    expect(stillToCheck(keys, { a: { needsReview: true }, b: { needsReview: false } }, {})).toEqual(['a']);
  });
  it('come next after the current one, going round', () => {
    expect(nextToCheck(keys, ['b', 'd'], null)).toBe('b');
    expect(nextToCheck(keys, ['b', 'd'], 'b')).toBe('d');
    expect(nextToCheck(keys, ['b', 'd'], 'c')).toBe('d');
    expect(nextToCheck(keys, ['b', 'd'], 'd')).toBe('b');
    expect(nextToCheck(keys, ['b'], 'b')).toBe('b');
    expect(nextToCheck(keys, [], 'a')).toBeNull();
  });
});

describe('elderAction', () => {
  const question = (kind: ElderQuestion['kind'], conditionId: string | null = null): ElderQuestion => ({ kind, personId: 'p', conditionId, degree: 1, note: null });
  it('opens the form that answers the question', () => {
    expect(elderAction(question('missing-parents'))).toEqual({ panel: 'add-parent', personId: 'p' });
    expect(elderAction(question('cause-unknown'))).toEqual({ panel: 'add-condition', personId: 'p' });
    expect(elderAction(question('unknown-person'))).toEqual({ panel: 'edit-person', personId: 'p' });
    expect(elderAction(question('age-unknown'))).toEqual({ panel: 'edit-person', personId: 'p' });
    expect(elderAction(question('unclear-term', 'c1'))).toEqual({ panel: 'edit-condition', personId: 'p', conditionId: 'c1' });
    expect(elderAction(question('unconfirmed', 'c2'))).toEqual({ panel: 'edit-condition', personId: 'p', conditionId: 'c2' });
  });
});

describe('createLedger', () => {
  it('runs a change on the latest family and keeps the rest of the record', () => {
    const start = { ...recordOf(meOnly()), sources: {} };
    const ledger = createLedger(start);
    const first = ledger.apply((family) => ({ ok: true, value: withRelative(family, 'me', 'mother', 'mum') }));
    expect(first.ok).toBe(true);
    const second = ledger.apply((family: Family) => ({ ok: true, value: withRelative(family, 'me', 'father', 'dad') }));
    expect(second.ok && second.before).toBe(first.ok && first.after);
    expect(Object.keys(ledger.current().family.people).sort()).toEqual(['dad', 'me', 'mum']);
    expect(ledger.current().sources).toBe(start.sources);
  });
  it('changes nothing on an error, and replaces on request', () => {
    const ledger = createLedger(recordOf(meOnly()));
    const before = ledger.current();
    const failed = ledger.apply(() => ({ ok: false, error: { code: 'cycle', message: 'x' } }));
    expect(failed).toEqual({ ok: false, error: { code: 'cycle', message: 'x' } });
    expect(ledger.current()).toBe(before);
    const other = recordOf(meOnly({ name: 'Another' }));
    expect(ledger.replace(other)).toBe(other);
    expect(ledger.current()).toBe(other);
  });
});
