// Who looks like what (kickoff/acceptance/11-haunting.md, R). The only pure file that reads a person, and it reads
// only the id, sex, living, placeholder and the birth and death years. A face is never chosen, aged or coloured
// because of an illness, and never depends on what the person is called or where they lived.
import type { Person } from '../../core/graph';
import type { FaceShape } from './heights';

/** 32-bit FNV-1a over the UTF-16 code units of `id`, divided by 2³²: a number in [0, 1), the same on every visit. */
export function seedOf(id: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return (hash >>> 0) / 4294967296;
}

export type PortraitKind = 'living' | 'dead' | 'covered';

/** The facts of a person a portrait may use. */
type LookFacts = Pick<Person, 'id' | 'sex' | 'living' | 'placeholder' | 'birthYear' | 'deathYear'>;

/** A placeholder is under a cloth (whatever `living` says); everyone else is living or dead. */
export function portraitKind(person: Pick<Person, 'living' | 'placeholder'>): PortraitKind {
  if (person.placeholder === true) return 'covered';
  return person.living === true ? 'living' : 'dead';
}

export interface PortraitLook extends FaceShape {
  kind: PortraitKind;
  woman: boolean;
  beard: boolean;
}

/**
 * The look of a portrait: the seed from the id; a woman's face for sex female (or, with the sex unknown, half of the
 * seeds); gaunt 0.12 for the living and 0.95 otherwise; a beard for some dead men born before 1900 (or, with no
 * birth year, who died before 1930). Nothing else about the person may change it.
 */
export function portraitLook(person: LookFacts): PortraitLook {
  const kind = portraitKind(person);
  const seed = seedOf(person.id);
  const woman = person.sex === 'female' || (person.sex === 'unknown' && seed < 0.5);
  const gaunt = kind === 'living' ? 0.12 : 0.95;
  const old =
    person.birthYear !== undefined ? person.birthYear < 1900 : person.deathYear !== undefined && person.deathYear < 1930;
  const beard = kind === 'dead' && !woman && old && (seed * 7) % 1 < 0.6;
  return { kind, seed, gaunt, woman, beard };
}

export type Eyes = 'closed' | 'open' | 'staring';

/** How far each kind of eyes is open (1 is the eye's natural opening). */
export const EYE_OPENNESS: Readonly<Record<Eyes, number>> = Object.freeze({ closed: 0, open: 0.82, staring: 1.45 });

/** Covered faces have no eyes to open; the living look out; the dead stare while watching or in the blackout. */
export function eyesOf(kind: PortraitKind, watching: boolean, blackout: boolean): Eyes {
  if (kind === 'covered') return 'closed';
  if (kind === 'living') return 'open';
  return watching || blackout ? 'staring' : 'closed';
}
