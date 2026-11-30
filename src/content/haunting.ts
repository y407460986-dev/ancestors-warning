// All new user-facing text of Step 11 (the haunted house), word for word as the contract's T, in one place so it can
// be reviewed against .kiro/steering/medical-safety.md. src/ui/haunting-copy.test.ts checks it, including for banned
// phrases. Everything a face says is also said in these words (E6).
export const hauntingCopy = {
  lamp: { toDay: 'Switch to daylight', toNight: 'Switch to candlelight' },
  tree: {
    watching: 'Silver face, open eyes: their record is part of a question for your doctor.',
    covered: 'Under a cloth: not recorded yet.',
    drawn: 'All faces are drawings. They are not real photos of your family.',
  },
  card: { watching: 'Part of a question for your doctor' },
  details: { heading: 'Part of these questions for your doctor', open: 'Open Questions for your doctor' },
  paper: { check: 'Each detail you check makes the face clearer.' },
} as const;

export type HauntingCopy = typeof hauntingCopy;
