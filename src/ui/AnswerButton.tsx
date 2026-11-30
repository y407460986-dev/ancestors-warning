import { useEffect, useState } from 'react';
import { CheckMark, CrossFade } from './motion';

/** How long a button shows its answer (Step 12 B6). */
export const ANSWER_MS = 2000;

interface AnswerButtonProps {
  className: string;
  label: string;
  /** What the button says for two seconds after it worked, with a tick ("Copied", "Saved"). */
  done: string;
  ariaLabel?: string;
  /** Does the work; true (or a promise of true) when it worked. */
  onPress: () => boolean | Promise<boolean>;
}

/**
 * Step 12 B6: the button answers on itself: its text cross-fades to `done` with a CheckMark for two seconds, then back.
 * The answer is also said once to screen readers (a polite live region beside the button).
 */
export function AnswerButton({ className, label, done, ariaLabel, onPress }: AnswerButtonProps) {
  const [answered, setAnswered] = useState(0);
  const showing = answered > 0;

  useEffect(() => {
    if (answered === 0) return;
    const timer = setTimeout(() => setAnswered(0), ANSWER_MS);
    return () => clearTimeout(timer);
  }, [answered]);

  async function press() {
    let worked = false;
    try {
      worked = await onPress();
    } catch {
      worked = false;
    }
    if (worked) setAnswered((count) => count + 1);
  }

  return (
    <>
      <button type="button" className={className} aria-label={ariaLabel} onClick={() => void press()}>
        <CrossFade swapKey={showing ? 'done' : 'label'}>
          {showing ? (
            <span className="inline-flex items-center gap-1.5">
              <CheckMark />
              {done}
            </span>
          ) : (
            label
          )}
        </CrossFade>
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {showing ? done : ''}
      </span>
    </>
  );
}
