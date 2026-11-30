// The haunted house (Step 11, kickoff/acceptance/11-haunting.md): the pure API of R and the React pieces of C.
// Pure files: heights.ts, look.ts, bake.ts, shade.ts, scene.ts, lamp.ts, shader.ts.
export { smooth, bump, hash2, noise, fbm, faceHeight, bodyHeight, hairHeight, clothHeight, paperHeight } from './heights';
export type { FaceShape } from './heights';
export { seedOf, portraitKind, portraitLook, eyesOf, EYE_OPENNESS } from './look';
export type { PortraitKind, PortraitLook, Eyes } from './look';
export { HEIGHT_SCALE, heightAt, paleAt, bake } from './bake';
export type { Picture, BakeInput, BakeLook } from './bake';
export { shade, softCeiling } from './shade';
export type { ShadeOptions } from './shade';
export { VERTEX, FRAGMENT } from './shader';
export { approach, lightIn, gazeTo, watchersOf, faceAmount, BLACKOUT, VEIL_MAX, blackoutAt, needsFrame } from './scene';
export type { SceneBox, ScenePoint, BlackoutPhase, BlackoutState, FrameState } from './scene';
export { LAMP_KEY, readLamp, writeLamp, otherLamp, startLamp } from './lamp';
export type { Lamp, LampStorage } from './lamp';
export { READING_AMOUNT } from './settings';

// React pieces and the lamp in the page.
export { Portrait } from './Portrait';
export type { PortraitProps } from './Portrait';
export { CoveredFace } from './CoveredFace';
export { PaperFace } from './PaperFace';
export { LampSwitch } from './LampSwitch';
export { HauntLayer } from './HauntLayer';
export { canBlackout, useBlackout } from './use-blackout';
export { useLamp, setLamp, currentLamp } from './lamp-store';
