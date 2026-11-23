// Family insights: questions for older relatives (I1), letters to living blood relatives (I2), a "when to ask"
// timeline of the questions for the doctor (I3), and illness groups for the tree colours (I4).
// Pure TypeScript on top of src/core/graph, rules, glossary and tree (through their index.ts): no React, DOM, window,
// document, Date, storage or crypto. Every function is pure and never mutates its input. Spec: .kiro/specs/family-insights/

export type {
  ElderQuestionKind,
  ElderQuestion,
  FamilyLetter,
  TimelineEntry,
  ConditionGroup,
} from './types';

export { ELDER_QUESTION_KINDS, elderQuestions } from './elder-questions';
export { familyLetters } from './letters';
export { doctorTimeline } from './timeline';
export { CONDITION_GROUPS, conditionGroup, personGroups } from './groups';

export const MODULE_NAME = 'core/insights';
