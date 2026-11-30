// The flow of the app (kickoff/acceptance/12-ease.md, R; .kiro/specs/ease/): every decision the system now takes for
// the person, in one pure module. No React, no DOM and no clock: the year and the new ids are passed in.
// "Complexity belongs to the system, never to the person."
import { mergePeople, parentsOf, updatePerson } from '../../core/graph';
import type { Family, GraphError, GraphErrorCode, Person, PersonId, Result, Sex } from '../../core/graph';
import type { ElderQuestion } from '../../core/insights';
import { addRelative, attachParent } from '../../core/record';
import type { FamilyRecord, Relation } from '../../core/record';

// ---------- Relations (D1, D3, S5) ----------

export type RelationWord = 'mother' | 'father' | 'sister' | 'brother' | 'daughter' | 'son';

/** The six words, in the order they are offered. */
export const RELATION_WORDS: readonly RelationWord[] = Object.freeze(['mother', 'father', 'sister', 'brother', 'daughter', 'son'] as const);

const WORDS: Readonly<Record<RelationWord, { relation: Relation; sex: Sex }>> = Object.freeze({
  mother: { relation: 'parent', sex: 'female' },
  father: { relation: 'parent', sex: 'male' },
  sister: { relation: 'sibling', sex: 'female' },
  brother: { relation: 'sibling', sex: 'male' },
  daughter: { relation: 'child', sex: 'female' },
  son: { relation: 'child', sex: 'male' },
});

function isWord(word: unknown): word is RelationWord {
  return typeof word === 'string' && Object.hasOwn(WORDS, word);
}

function fail(code: GraphErrorCode, message: string): { ok: false; error: GraphError } {
  return { ok: false, error: { code, message } };
}

function personIn(family: Family, id: PersonId): Person | undefined {
  return typeof id === 'string' && Object.hasOwn(family.people, id) ? family.people[id] : undefined;
}

/** The relation and the sex a word stands for: mother is a female parent, son a male child. */
export function relationOf(word: RelationWord): { relation: Relation; sex: Sex } {
  const found = isWord(word) ? WORDS[word] : { relation: 'sibling' as const, sex: 'unknown' as const };
  return { relation: found.relation, sex: found.sex };
}

/**
 * Whether a new parent of this sex can be saved for the child: never for an unknown child; always with fewer than
 * two parents; with two, only when one of them is a placeholder of the same sex, or either sex is unknown (the
 * placeholder ranks of `attachParent`, which then gives way).
 */
export function canAddParent(family: Family, childId: PersonId, sex: Sex): boolean {
  if (personIn(family, childId) === undefined) return false;
  const parents = parentsOf(family, childId);
  if (parents.length < 2) return true;
  return parents.some((id) => {
    const parent = personIn(family, id);
    return parent !== undefined && parent.placeholder === true && (parent.sex === sex || parent.sex === 'unknown' || sex === 'unknown');
  });
}

/** Every word that can be saved for the anchor, in order: the parents that cannot be added are left out. */
export function relationChoices(family: Family, anchorId: PersonId): RelationWord[] {
  if (personIn(family, anchorId) === undefined) return [];
  return RELATION_WORDS.filter((word) => {
    const { relation, sex } = WORDS[word];
    return relation !== 'parent' || canAddParent(family, anchorId, sex);
  });
}

/** Mother if offered and no real mother is recorded, else father in the same way, else sister. */
export function defaultRelation(family: Family, anchorId: PersonId): RelationWord {
  const choices = relationChoices(family, anchorId);
  const real = parentsOf(family, anchorId)
    .map((id) => personIn(family, id))
    .filter((parent): parent is Person => parent !== undefined && parent.placeholder !== true);
  if (choices.includes('mother') && !real.some((parent) => parent.sex === 'female')) return 'mother';
  if (choices.includes('father') && !real.some((parent) => parent.sex === 'male')) return 'father';
  return 'sister';
}

/** All words for an unknown sex, else only the words of that sex, in their order. */
export function wordsForSex(words: readonly RelationWord[], sex: Sex): RelationWord[] {
  if (sex !== 'female' && sex !== 'male') return [...words];
  return words.filter((word) => isWord(word) && WORDS[word].sex === sex);
}

/**
 * Makes someone already recorded the `word` of the anchor. A parent or child is one `attachParent`; a brother or
 * sister is a twin of the person added as the anchor's sibling (with `ids[0]`; `ids[1]` and `ids[2]` for placeholder
 * parents), then merged into the person. Everything the person had is kept; the family passed in is never changed.
 */
export function connectPerson(
  family: Family,
  personId: PersonId,
  anchorId: PersonId,
  word: RelationWord,
  ids: readonly [PersonId, PersonId, PersonId],
): Result<Family> {
  const { relation, sex } = relationOf(word);
  // Step 12b R3: a person of unknown sex takes the sex of the word first, so a mother takes the mother's placeholder
  // (attachParent ranks the placeholders by sex). A known sex is never changed.
  const found = personIn(family, personId);
  if (found !== undefined && found.sex === 'unknown' && sex !== 'unknown') {
    const sexed = updatePerson(family, personId, { sex });
    if (!sexed.ok) return sexed;
    family = sexed.value;
  }
  if (relation === 'parent') return attachParent(family, personId, anchorId);
  if (relation === 'child') return attachParent(family, anchorId, personId);
  const person = personIn(family, personId);
  if (person === undefined) return fail('unknown-person', `No person with id ${JSON.stringify(personId)} in this family.`);
  // A person cannot be their own brother or sister (design.md, contract issue 9).
  if (personId === anchorId) return fail('self-link', `${JSON.stringify(personId)} cannot be their own sibling.`);
  // The twin has the person's own fields, so the parents' birth years are checked against the person's.
  const { id: _id, conditions: _conditions, sourceIds: _sourceIds, ...twin } = person;
  const added = addRelative(family, { anchorId, relation: 'sibling', id: ids[0], person: twin, placeholderIds: [ids[1], ids[2]] });
  if (!added.ok) return added;
  return mergePeople(added.value, personId, ids[0]);
}

// ---------- Living or died (D2) ----------

export type Life = 'living' | 'died';

const YEAR = /^\d{1,4}$/;

/** 'died' for a death year, or for someone born more than 110 years before `nowYear`; otherwise null: ask. */
export function lifeFromYears(birthYear: string, deathYear: string, nowYear: number): Life | null {
  const death = typeof deathYear === 'string' ? deathYear.trim() : '';
  if (YEAR.test(death)) return 'died';
  const birth = typeof birthYear === 'string' ? birthYear.trim() : '';
  if (YEAR.test(birth) && Number.isFinite(nowYear) && nowYear - Number(birth) > 110) return 'died';
  return null;
}

// ---------- Undo (B1) ----------

export interface UndoEntry {
  record: FamilyRecord;
  kind: 'undo' | 'redo';
}

/** After a change: undo goes back to the record before it. */
export function afterCommit(before: FamilyRecord): UndoEntry {
  return { record: before, kind: 'undo' };
}

/** Undo (or redo) commits the entry's record; the next press brings back `current`. */
export function pressUndo(entry: UndoEntry, current: FamilyRecord): { commit: FamilyRecord; next: UndoEntry } {
  return { commit: entry.record, next: { record: current, kind: entry.kind === 'undo' ? 'redo' : 'undo' } };
}

// ---------- Addresses (N1, H1) ----------

export type NavView = 'family' | 'tree' | 'reader' | 'questions' | 'elders';
export type View = NavView | 'record' | 'letters';

const HASHES: Readonly<Record<View, string>> = Object.freeze({
  family: '#my-family',
  tree: '#family-tree',
  reader: '#read-a-certificate',
  questions: '#questions',
  elders: '#ask-your-elders',
  record: '#record-page',
  letters: '#letters',
});

export function hashOfView(view: View): string {
  return Object.hasOwn(HASHES, view) ? HASHES[view] : HASHES.family;
}

/** The view of an address; `#finding-…` is a question on Questions for your doctor; anything else is null. */
export function viewOfHash(hash: string): View | null {
  if (typeof hash !== 'string') return null;
  for (const view of Object.keys(HASHES) as View[]) if (HASHES[view] === hash) return view;
  return hash.startsWith('#finding-') ? 'questions' : null;
}

/** The nav, in the order of the real flow. Without "me" only the two ways to start. */
export function navViews(hasMe: boolean): NavView[] {
  return hasMe === true ? ['family', 'reader', 'tree', 'questions', 'elders'] : ['family', 'reader'];
}

/** The view that can be shown: without "me" only My family and the reader; anything else opens My family. */
export function reachable(view: View, hasMe: boolean): View {
  if (hasMe === true) return view;
  return view === 'family' || view === 'reader' ? view : 'family';
}

// ---------- Details to check (B5, P6) ----------

/** A set of keys: a predicate, a Set, an array, or a record of booleans (design.md, contract issue 10). */
export type KeyTest<K extends string> = ((key: K) => boolean) | ReadonlySet<K> | readonly K[] | Partial<Record<K, unknown>>;

function holds<K extends string>(test: KeyTest<K> | null | undefined, key: K): boolean {
  if (test === null || test === undefined) return false;
  if (typeof test === 'function') return test(key) === true;
  if (test instanceof Set) return test.has(key);
  if (Array.isArray(test)) return test.includes(key);
  if (typeof test !== 'object' || !Object.hasOwn(test, key)) return false;
  const value = (test as Record<string, unknown>)[key];
  if (value === true) return true;
  return typeof value === 'object' && value !== null && (value as { needsReview?: unknown }).needsReview === true;
}

/** The keys, in key order, that need review and were not confirmed. */
export function stillToCheck<K extends string>(keys: readonly K[], needsReview: KeyTest<K>, confirmed: KeyTest<K>): K[] {
  return keys.filter((key) => holds(needsReview, key) && !holds(confirmed, key));
}

/** The first of `left` after `current` in key order, going round (ending at `current`); null when none is left. */
export function nextToCheck<K extends string>(keys: readonly K[], left: KeyTest<K>, current: K | null): K | null {
  const count = keys.length;
  const start = current === null ? -1 : keys.indexOf(current);
  for (let step = 1; step <= count; step++) {
    const key = keys[(start + step + count) % count] as K;
    if (holds(left, key)) return key;
  }
  return null;
}

// ---------- Elder questions (S4) ----------

export type ElderAction =
  | { panel: 'add-parent' | 'edit-person' | 'add-condition'; personId: PersonId }
  | { panel: 'edit-condition'; personId: PersonId; conditionId: string };

/** The form on My family where the answer to an elder question is written down. */
export function elderAction(question: ElderQuestion): ElderAction {
  const { personId, kind, conditionId } = question;
  if (kind === 'missing-parents') return { panel: 'add-parent', personId };
  if (kind === 'cause-unknown') return { panel: 'add-condition', personId };
  if (kind === 'unknown-person' || typeof conditionId !== 'string') return { panel: 'edit-person', personId };
  return { panel: 'edit-condition', personId, conditionId };
}

// ---------- The ledger (G1) ----------

export interface Ledger {
  current(): FamilyRecord;
  replace(next: FamilyRecord): FamilyRecord;
  apply(change: (family: Family) => Result<Family>): { ok: true; before: FamilyRecord; after: FamilyRecord } | { ok: false; error: GraphError };
}

/**
 * The one place that holds the latest family record. A change runs on the latest family, never on a snapshot taken
 * when a form opened; on success the record is replaced (its other parts stay), on an error nothing changes.
 */
export function createLedger(initial: FamilyRecord): Ledger {
  let record = initial;
  return {
    current: () => record,
    replace(next) {
      record = next;
      return record;
    },
    apply(change) {
      const before = record;
      const result = change(before.family);
      if (!result.ok) return { ok: false, error: result.error };
      const after: FamilyRecord = { ...before, family: result.value };
      record = after;
      return { ok: true, before, after };
    },
  };
}
