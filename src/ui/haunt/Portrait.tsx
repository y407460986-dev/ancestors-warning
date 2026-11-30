import { useLayoutEffect, useMemo, useRef } from 'react';
import type { Person } from '../../core/graph';
import { portraitLook } from './look';
import { PORTRAIT_SIZE } from './settings';
import { getStage } from './stage';
import type { StageHandle, StageInput } from './stage';

export interface PortraitProps {
  person: Person;
  /** The face looks at the candle: this person's record is part of a question for the doctor (tree only). */
  watching: boolean;
  size: 'tree' | 'list';
  /** A colour group is chosen and this person is not in it. */
  dimmed?: boolean;
  /** Step 11 blackout: the portrait starts as a cloth and the blackout turns it into the face. */
  reveal?: boolean;
}

/**
 * One ancestor's portrait: an oval in a wooden frame with a thin brass line (kickoff/acceptance/11-haunting.md, C).
 * The frame has its final size from the start and stays dark until the picture is ready; then the picture fades in
 * (`data-ready`, src/motion.css). The picture is drawn by the stage; it is decorative (`aria-hidden`), because
 * everything a face says is also said in the text next to it.
 */
export function Portrait({ person, watching, size, dimmed = false, reveal = false }: PortraitProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const handle = useRef<StageHandle | null>(null);
  // A face depends only on these facts, never on illnesses, names or places (look.ts).
  const { id, sex, living, placeholder, birthYear, deathYear } = person;
  const look = useMemo(
    () => portraitLook({ id, sex, living, placeholder, birthYear, deathYear }),
    [id, sex, living, placeholder, birthYear, deathYear],
  );
  const input: StageInput = { kind: 'portrait', look, watching, dimmed, reveal };
  const latest = useRef(input);
  latest.current = input;

  useLayoutEffect(() => {
    if (canvas.current === null) return;
    const added = getStage().add(canvas.current, latest.current);
    handle.current = added;
    return () => {
      added.remove();
      handle.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    handle.current?.update(latest.current);
  });

  const [width, height] = PORTRAIT_SIZE[size];
  return (
    <span className="haunt haunt-portrait" data-size={size} data-kind={look.kind}>
      <canvas ref={canvas} aria-hidden="true" className="haunt-canvas" width={width} height={height} />
    </span>
  );
}
