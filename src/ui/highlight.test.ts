// Step 12b R2: the highlighted question always matches the family. Every person here is invented.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { updatePerson } from '../core/graph';
import type { Condition, Family } from '../core/graph';
import { evaluateRules } from '../core/rules';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { meOnly, withRelative } from './flow/test-families';
import { highlightFor } from './highlight';

function bowelCancerAt(age: number): Condition {
  return { id: 'crc', originalText: 'Bowel cancer', category: 'colorectal-cancer', ageAtDiagnosis: age, certainty: 'confirmed' };
}

/** Me and my mother; she has bowel cancer at `age` when given. */
function family(age?: number): Family {
  const mother = withRelative(meOnly(), 'me', 'mother', 'mum', { living: true, birthYear: 1960 });
  if (age === undefined) return mother;
  const ill = updatePerson(mother, 'mum', { conditions: [bowelCancerAt(age)] });
  if (!ill.ok) throw new Error('fixture');
  return ill.value;
}

describe('R2: the highlight is rebuilt from the family', () => {
  it('shows the finding of the rule as it is now, and goes after Undo', () => {
    const at42 = family(42);
    const shown = highlightFor(at42, 'R1');
    const finding = evaluateRules(at42).find((f) => f.ruleId === 'R1');
    expect(finding).toBeDefined();
    expect(shown).toEqual({ ruleId: 'R1', question: finding?.question, ids: ['mum'] });
    // Undo takes the illness away: the family no longer has this question, so there is no highlight.
    expect(highlightFor(family(), 'R1', shown)).toBeNull();
  });

  it('follows a changed age: the question is the one of the latest family', () => {
    const at42 = highlightFor(family(42), 'R1');
    const at55 = highlightFor(family(55), 'R1', at42);
    expect(at55).not.toBeNull();
    expect(at55?.question).not.toBe(at42?.question);
    expect(at55?.question).toBe(evaluateRules(family(55)).find((f) => f.ruleId === 'R1')?.question);
  });

  it('keeps the same object while nothing differs, and is null without a rule id', () => {
    const first = highlightFor(family(42), 'R1');
    expect(highlightFor(family(42), 'R1', first)).toBe(first);
    expect(highlightFor(family(42), null, first)).toBeNull();
    expect(highlightFor(family(42), 'R6')).toBeNull();
  });

  it('Property 13: the highlight is exactly the latest finding of the rule', () => {
    const rule = fc.constantFrom('R0', 'R1', 'R2', 'R3', 'R4', 'R5', 'R6');
    fc.assert(
      fc.property(fc.option(fc.integer({ min: 20, max: 90 }), { nil: undefined }), rule, (age, ruleId) => {
        const f = family(age);
        const finding = evaluateRules(f).find((candidate) => candidate.ruleId === ruleId);
        const shown = highlightFor(f, ruleId);
        if (finding === undefined) expect(shown).toBeNull();
        else expect(shown).toEqual({ ruleId, question: finding.question, ids: [...new Set(finding.relatives.map((r) => r.personId))] });
      }),
      { numRuns: 120 },
    );
  });

  it('is wired so: App keeps only the rule id and rebuilds the highlight from the shown family', () => {
    const app = readFileSync(fileURLToPath(new URL('../App.tsx', import.meta.url)), 'utf8');
    expect(app).toMatch(/useState<string \| null>\(null\)/);
    expect(app).toMatch(/highlightFor\(family, highlightRule, shownHighlight\.current\)/);
    expect(app).not.toMatch(/useState<TreeHighlight/);
    expect(app).not.toMatch(/setHighlight\(/);
  });
});
