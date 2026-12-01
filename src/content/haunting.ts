// All new user-facing text of Step 11 (the haunted house) and Step 13 (the reading room), word for word as the contract's T, in one place so it can
// be reviewed against .kiro/steering/medical-safety.md. src/ui/haunting-copy.test.ts checks it, including for banned
// phrases. Everything a face says is also said in these words (E6).
export const hauntingCopy = {
  lamp: { toDay: 'Switch to daylight', toNight: 'Switch to candlelight' },
  // Step 13 X1: the cards say what the faces mean, so the tree keeps only this line.
  tree: {
    drawn: 'All faces are drawings. They are not real photos of your family.',
  },
  card: { watching: 'Part of a question for your doctor' },
  details: { heading: 'Part of these questions for your doctor', open: 'Open Questions for your doctor' },
  paper: { check: 'Each detail you check makes the face clearer.' },
  // Step 13 V: the first visit's reading desk.
  arrival: {
    lede: 'A real death certificate from 1912, filled in by hand. Hold your candle low over it.',
    alt: 'A 1912 death certificate from Pennsylvania, filled in by hand, on a dark desk lit by a candle.',
    hint: 'Move the pointer, or drag a finger, to carry the candle.',
    read: 'Read this certificate',
  },
} as const;

export type HauntingCopy = typeof hauntingCopy;
