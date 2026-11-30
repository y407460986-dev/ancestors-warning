// Step 12b R2: the tree's highlight ("Show these relatives in the tree") always matches the family. The app keeps only
// the rule id; the question and the relatives are rebuilt from the family that is shown, after every change. When
// the rule no longer applies, there is no highlight. Pure; no React.
import type { Family, PersonId } from '../core/graph';
import { evaluateRules } from '../core/rules';
import type { Finding } from '../core/rules';

/** The relatives behind one question, marked in the tree (U3). */
export interface TreeHighlight {
  ruleId: string;
  question: string;
  ids: PersonId[];
}

/** The highlight of one finding: its question and the people behind it, each once. */
export function highlightOf(finding: Finding): TreeHighlight {
  return { ruleId: finding.ruleId, question: finding.question, ids: [...new Set(finding.relatives.map((relative) => relative.personId))] };
}

function same(a: TreeHighlight, b: TreeHighlight): boolean {
  return a.ruleId === b.ruleId && a.question === b.question && a.ids.length === b.ids.length && a.ids.every((id, i) => b.ids[i] === id);
}

/**
 * The highlight of `ruleId` in this family, or null when the rule does not apply (or no rule is highlighted).
 * `previous` is returned itself when nothing differs, so the tree does not treat it as a new highlight.
 */
export function highlightFor(family: Family, ruleId: string | null, previous: TreeHighlight | null = null): TreeHighlight | null {
  if (ruleId === null) return null;
  const finding = evaluateRules(family).find((candidate) => candidate.ruleId === ruleId);
  if (finding === undefined) return null;
  const next = highlightOf(finding);
  return previous !== null && same(previous, next) ? previous : next;
}
