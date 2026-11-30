// Step 12b Q1: the certificate review asks "of" from the start, so a grandmother can be recorded without choosing a
// wrong word first. Every person and certificate detail here is invented.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FIELD_KEYS } from '../core/certificate';
import type { FieldKey } from '../core/certificate';
import { parentsOf } from '../core/graph';
import { applyCertificate, proposeFromCertificate } from '../core/record';
import { meOnly, recordOf, withRelative } from './flow/test-families';
import { DeceasedPart } from './ReviewParts';
import { initialReview, planFromReview, withAnchor, withWord } from './review-state';
import type { DeceasedState } from './review-state';

const family = withRelative(withRelative(meOnly(), 'me', 'mother', 'mum', { birthYear: 1950 }), 'me', 'father', 'dad', { birthYear: 1948 });

const fields = Object.fromEntries(FIELD_KEYS.map((key) => [key, ''])) as Record<FieldKey, string>;
fields.fullName = 'Margaret Fictional';
fields.sex = 'Female';
fields.dateOfDeath = 'May 1, 1912';
fields.age = '66';

const proposal = proposeFromCertificate(family, fields);

function markup(state: DeceasedState): string {
  return renderToStaticMarkup(createElement(DeceasedPart, { family, proposal, state, onChange: () => {}, nowYear: 2026 }));
}

/** The values of the options of the word select. */
function words(html: string): string[] {
  const select = /<select id="review-relation"[^>]*>([\s\S]*?)<\/select>/.exec(html)?.[1] ?? '';
  return [...select.matchAll(/<option value="([^"]*)"/g)].map((match) => match[1] ?? '');
}

describe('Q1: "of" from the start', () => {
  const start = initialReview(family, proposal).deceased;

  it('shows "of" before any word is chosen, with nothing chosen', () => {
    expect(start.kind).toBe('new');
    expect(start.word).toBeNull();
    expect(start.form.sex).toBe('female');
    const html = markup(start);
    expect(html).toContain('id="review-anchor"');
    // My mother and father are recorded, so "mother" is not offered for me; nothing is preselected.
    expect(words(html)).toEqual(['', 'sister', 'daughter', 'none']);
    const wordSelect = /<select id="review-relation"[^>]*>([\s\S]*?)<\/select>/.exec(html)?.[1] ?? '';
    expect(wordSelect).toContain('<option value="" selected="">');
    expect(wordSelect).not.toMatch(/<option value="[a-z]+" selected=""/);
  });

  it('offers "mother" once my mother is chosen as "of", without choosing a word before', () => {
    const ofMother = withAnchor(family, start, 'mum');
    expect(ofMother.word).toBeNull();
    expect(ofMother.anchorId).toBe('mum');
    expect(words(markup(ofMother))).toEqual(['', 'mother', 'sister', 'daughter', 'none']);

    // Saved as my mother's mother: she is in the family as my grandmother.
    const chosen = withWord(ofMother, 'mother');
    const built = planFromReview(family, { ...initialReview(family, proposal), deceased: chosen }, fields, 'fictional.jpg', (() => {
      let n = 0;
      return () => `id-${++n}`;
    })(), 2026);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const saved = applyCertificate(recordOf(family), built.plan);
    expect(saved.ok).toBe(true);
    if (saved.ok) expect(parentsOf(saved.value.family, 'mum')).toContain(built.plan.deceased.id);
  });

  it('keeps the word when "of" changes and it is still offered, else leaves none chosen', () => {
    const sister = withWord(start, 'sister');
    expect(withAnchor(family, sister, 'mum').word).toBe('sister');
    const mother = withWord(withAnchor(family, start, 'mum'), 'mother');
    const backToMe = withAnchor(family, mother, 'me');
    expect(backToMe.word).toBeNull();
    expect(backToMe.relation).toBe('none');
    expect(withAnchor(family, withWord(start, 'none'), 'mum').word).toBe('none');
  });

  it('does not show "of" while only one person is recorded', () => {
    const alone = meOnly();
    const single = initialReview(alone, proposeFromCertificate(alone, fields)).deceased;
    const html = renderToStaticMarkup(
      createElement(DeceasedPart, { family: alone, proposal: proposeFromCertificate(alone, fields), state: single, onChange: () => {}, nowYear: 2026 }),
    );
    expect(html).not.toContain('id="review-anchor"');
    expect(words(html)).toEqual(['', 'mother', 'sister', 'daughter', 'none']);
  });
});
