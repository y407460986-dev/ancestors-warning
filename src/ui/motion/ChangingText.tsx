import { useState } from 'react';
import { numberDirection } from './helpers';
import type { NumberDirection } from './helpers';

interface Shown {
  text: string;
  value: number | undefined;
  /** Null for the first text, which does not animate. */
  direction: NumberDirection | null;
  key: number;
}

/**
 * A value that changes in place (class H). The new text fades in with a 0.35em roll: from below when the number went
 * up, from above when it went down, a plain fade otherwise or under reduced motion (`.changing-text` in
 * src/motion.css). `tabular-nums`; the roll is a `translate`, so the line keeps its height.
 */
export function ChangingText({ text, value }: { text: string; value?: number }) {
  const [shown, setShown] = useState<Shown>({ text, value, direction: null, key: 0 });
  if (shown.text !== text) {
    setShown({
      text,
      value,
      direction: numberDirection(shown.value ?? null, value ?? Number.NaN),
      key: shown.key + 1,
    });
  }
  return (
    <span className="changing-text">
      <span key={shown.key} className="changing-text-value" data-direction={shown.direction ?? undefined}>
        {shown.text}
      </span>
    </span>
  );
}
