// The motion language in numbers (kickoff/acceptance/10-motion.md, M and R). Equal to the CSS tokens in
// src/motion.css; the test motion-css.test.ts checks that they stay equal. Times in milliseconds.

export const MOTION = Object.freeze({
  press: 90,
  quick: 160,
  base: 240,
  exit: 160,
  tab: 160,
  page: 280,
  develop: 700,
  flash: 900,
  sweep: 1400,
  /** Step 13 W3: a detail flying from the certificate to its place. */
  flight: 900,
  delay: 200,
  stagger: 30,
  staggerMax: 300,
} as const);

export const EASE = Object.freeze({
  out: 'cubic-bezier(0.22, 1, 0.36, 1)',
  in: 'cubic-bezier(0.55, 0, 1, 0.45)',
  inOut: 'cubic-bezier(0.65, 0, 0.35, 1)',
  linear: 'linear',
} as const);

/** Pixels. */
export const DISTANCE = Object.freeze({ rise: 8, shift: 16 } as const);

export const SCALE = Object.freeze({ press: 0.97, zoom: 0.96 } as const);
