import { hauntingCopy as copy } from '../../content/haunting';
import { runViewTransition } from '../motion';
import { otherLamp } from './lamp';
import { setLamp, useLamp } from './lamp-store';
import { getStage } from './stage';

const lampButton =
  'inline-flex min-h-11 items-center justify-center rounded-md border border-rule bg-card px-4 py-2 text-sm text-ink ' +
  'hover:border-ink';

/**
 * The lamp switch in the header (kickoff/acceptance/11-haunting.md, C): its words say what it switches to. The change
 * is a light change, so it cross-fades as a Step 10 `tab` transition (E1); every picture is redrawn inside the update,
 * so the new view already shows the new light. The choice stays in this browser.
 */
export function LampSwitch() {
  const lamp = useLamp();
  return (
    <button
      type="button"
      className={`haunt-lamp ${lampButton}`}
      onClick={() =>
        runViewTransition(() => {
          setLamp(otherLamp(lamp));
          getStage().redrawAll();
        }, 'tab')
      }
    >
      {lamp === 'night' ? copy.lamp.toDay : copy.lamp.toNight}
    </button>
  );
}
