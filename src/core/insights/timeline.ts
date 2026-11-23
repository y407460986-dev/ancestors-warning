// I3 doctorTimeline: the ask-doctor findings by age. Only R1 (colonoscopy) has a start age and an interval.
import type { Condition, Family, Person } from '../graph';
import { effectiveAgeBelow, evaluateRules } from '../rules';
import type { Finding } from '../rules';
import { meOf } from './shared';
import type { TimelineEntry } from './types';

/** I3: an affected relative diagnosed before this age makes R1 early. */
const R1_EARLY_AGE = 60;
const R1_LATEST_START = 40;
const R1_YEARS_BEFORE = 10;
const R1_EVERY_YEARS = 5;

/** The R1 start age and interval from the conditions named by the finding's relatives. */
function r1Ages(family: Family, finding: Finding): { fromAge: number; everyYears: number | null } {
  const conditions: Condition[] = [];
  for (const relative of finding.relatives) {
    const person = Object.hasOwn(family.people, relative.personId) ? (family.people[relative.personId] as Person) : undefined;
    for (const condition of person?.conditions ?? []) {
      if (condition.id === relative.conditionId) conditions.push(condition);
    }
  }
  const people = new Set(finding.relatives.map((relative) => relative.personId));
  const early = people.size >= 2 || conditions.some((condition) => effectiveAgeBelow(condition, R1_EARLY_AGE));
  if (!early) return { fromAge: R1_LATEST_START, everyYears: null };

  let youngest: number | undefined;
  for (const condition of conditions) {
    const age = condition.ageAtDiagnosis ?? condition.ageAtDeath;
    if (age !== undefined && (youngest === undefined || age < youngest)) youngest = age;
  }
  const fromAge =
    youngest === undefined ? R1_LATEST_START : Math.max(0, Math.min(R1_LATEST_START, youngest - R1_YEARS_BEFORE));
  return { fromAge, everyYears: R1_EVERY_YEARS };
}

export function doctorTimeline(family: Family, currentYear: number): TimelineEntry[] {
  const me = meOf(family);
  if (me === null) return [];
  const birthYear = me.birthYear;

  const entries = evaluateRules(family)
    .filter((finding) => finding.kind === 'ask-doctor')
    .map((finding, position): { entry: TimelineEntry; position: number } => {
      const { fromAge, everyYears } =
        finding.ruleId === 'R1' ? r1Ages(family, finding) : { fromAge: null, everyYears: null };
      const fromYear = fromAge !== null && birthYear !== undefined ? birthYear + fromAge : null;
      const due = fromAge === null || (birthYear !== undefined && currentYear - birthYear >= fromAge);
      return { entry: { ruleId: finding.ruleId, fromAge, fromYear, everyYears, due }, position };
    });

  const due = entries.filter(({ entry }) => entry.due);
  const later = entries
    .filter(({ entry }) => !entry.due)
    .sort((a, b) => (a.entry.fromAge as number) - (b.entry.fromAge as number) || a.position - b.position);
  return [...due, ...later].map(({ entry }) => entry);
}
