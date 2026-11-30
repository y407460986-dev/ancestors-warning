// Step 12b R4: a filled "Add a relative" form never changes its word by itself. Every person here is invented.
import fc from 'fast-check';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { RELATION_WORDS, defaultRelation, relationChoices } from './flow';
import type { RelationWord } from './flow';
import { meOnly, withRelative } from './flow/test-families';
import { wordShown } from './relation-word';

describe('R4: the word of "Add a relative"', () => {
  const withMother = withRelative(meOnly(), 'me', 'mother', 'mum');
  // Redo adds the father while the form is open.
  const withBoth = withRelative(withMother, 'me', 'father', 'dad');

  it('opens on the default, and an untouched form takes the new default when it stops being offered', () => {
    const opened = defaultRelation(withMother, 'me');
    expect(opened).toBe('father');
    expect(wordShown(opened, relationChoices(withMother, 'me'), false, () => defaultRelation(withMother, 'me'))).toBe('father');
    expect(wordShown(opened, relationChoices(withBoth, 'me'), false, () => defaultRelation(withBoth, 'me'))).toBe('sister');
  });

  it('leaves nothing chosen once the person typed or chose, instead of switching to Sister', () => {
    // The person chose "Father" and typed a name; then Redo added the father.
    expect(wordShown('father', relationChoices(withBoth, 'me'), true, () => defaultRelation(withBoth, 'me'))).toBeNull();
    // A word that is still offered stays.
    expect(wordShown('brother', relationChoices(withBoth, 'me'), true, () => defaultRelation(withBoth, 'me'))).toBe('brother');
  });

  it('Property 15: never shows a word that is not offered; a touched form shows its own word or none', () => {
    const word = fc.constantFrom<RelationWord>(...RELATION_WORDS);
    fc.assert(
      fc.property(fc.option(word, { nil: null }), fc.subarray([...RELATION_WORDS]), fc.boolean(), word, (chosen, choices, touched, fallback) => {
        const shown = wordShown(chosen, choices, touched, () => fallback);
        if (shown !== null) expect(choices).toContain(shown);
        if (touched) expect(shown === null || shown === chosen).toBe(true);
        if (chosen !== null && choices.includes(chosen)) expect(shown).toBe(chosen);
      }),
    );
  });

  it('is wired so: the form asks for a word with chooseWord, and typing or choosing touches it', () => {
    const form = readFileSync(fileURLToPath(new URL('./AddRelativeForm.tsx', import.meta.url)), 'utf8');
    expect(form).toMatch(/wordShown\(chosen, choices, touched/);
    expect(form).toMatch(/setWordError\(word === null \? copy\.review\.chooseWord : undefined\)/);
    expect(form).toMatch(/useState<RelationWord \| null>\(\(\) => defaultRelation\(family, anchor\)\)/);
    expect(form.match(/setTouched\(true\)/g)?.length).toBe(2);
  });
});
