import { useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { hauntingCopy } from "../../content/haunting";
import { useFirstContentfulPaint } from "../haunt/first-paint";
import { LOW, STILL, flicker, stepCandle } from "./candle";
import type { Candle } from "./candle";
import { createDesk } from "./desk";
import type { Desk } from "./desk";

/** A 1600 px copy of the public-domain sample `kane-1912` (decision 2: no 3188 px texture on a phone). */
export const DESK_PICTURE = "/arrival/1912-kane-1600.jpg";
const PICTURE_WIDTH = 1600;
const PICTURE_HEIGHT = 1486;

/** `waiting` until the first contentful paint and the picture; `lit` with WebGL 2; `flat` without; `plain` by day. */
export type DeskMode = "waiting" | "lit" | "flat" | "plain";

const copy = hauntingCopy.arrival;
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** The page colour the room fades into (`--page`), 0..1 per channel. */
function pageColour(): [number, number, number] {
  const raw = getComputedStyle(document.documentElement)
    .getPropertyValue("--page")
    .trim();
  const hex = /^#([0-9a-f]{6})$/i.exec(raw)?.[1];
  if (hex === undefined) return [0.043, 0.035, 0.039];
  const n = Number.parseInt(hex, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/**
 * Step 13 A: the first visit's reading desk. The sample certificate lies on a dark desk, lit only by the candle the
 * person carries (the pointer), low over the paper, so the folds, the pen strokes and the pressed type rise. It draws
 * only while in view and the page is visible; with reduced motion it draws once per pointer move; by day it is a
 * plain picture; without WebGL 2 the picture lies under a CSS light that follows the pointer.
 */
export function ReadingDesk({ lamp }: { lamp: "night" | "day" }) {
  const painted = useFirstContentfulPaint();
  const sheet = useRef<HTMLDivElement>(null);
  // Review fix: the canvas as state, so the desk is built once it is mounted (by day it is not; switching to night
  // mounts it a render after the lamp changes).
  const [target, setTarget] = useState<HTMLCanvasElement | null>(null);
  const [mode, setMode] = useState<DeskMode>(
    lamp === "day" ? "plain" : "waiting",
  );
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const movedAt = useRef(Number.NEGATIVE_INFINITY);
  const moved = useRef<() => void>(() => {});

  useEffect(() => {
    if (lamp === "day") {
      setMode("plain");
      return;
    }
    setMode((current) => (current === "plain" ? "waiting" : current));
    if (!painted || target === null) return;
    let cancelled = false;
    let desk: Desk | null = null;
    let frame = 0;
    let running = false;
    let visible = true;
    let last = performance.now();
    let candle: Candle = { ...STILL };
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");

    const stop = () => {
      running = false;
      cancelAnimationFrame(frame);
    };
    const fail = () => {
      stop();
      desk?.destroy();
      desk = null;
      if (!cancelled) setMode("flat");
    };
    const draw = (now: number) => {
      if (desk === null) return;
      desk.draw(candle, reduce.matches ? 1 : flicker(now), now);
      if (desk.lost()) fail();
    };
    const loop = (now: number) => {
      if (!running) return;
      const dt = (now - last) / 1000;
      last = now;
      candle = stepCandle(
        candle,
        { pointer: pointer.current, sinceMove: now - movedAt.current, now },
        dt,
      );
      draw(now);
      frame = requestAnimationFrame(loop);
    };
    const start = () => {
      if (
        running ||
        desk === null ||
        reduce.matches ||
        !visible ||
        document.hidden
      )
        return;
      running = true;
      last = performance.now();
      frame = requestAnimationFrame(loop);
    };
    moved.current = () => {
      if (desk === null) return;
      if (!reduce.matches) return start();
      const at = pointer.current;
      if (at !== null) candle = { x: at.x, y: at.y, z: LOW };
      draw(performance.now());
    };
    // Review fix: drawn only while in view and the page is visible, also for a resize; with reduced motion, the still
    // frame is drawn again when it comes back into view (a resize clears the canvas).
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? true;
      if (!visible) stop();
      else if (reduce.matches) draw(performance.now());
      else start();
    });
    const resized = new ResizeObserver(() => {
      desk?.resize();
      if (!running && visible && !document.hidden) draw(performance.now());
    });
    // Review fix: a lost context falls back at once, not at the next draw (with reduced motion there may be none).
    const onLost = () => fail();
    const onVisibility = () => (document.hidden ? stop() : start());
    const onMotion = () => {
      stop();
      candle = { ...STILL };
      draw(performance.now());
      start();
    };

    // A3: the picture is decoded off the main thread, and the desk is built a step a frame.
    fetch(DESK_PICTURE, { credentials: "same-origin" })
      .then((response) =>
        response.ok
          ? response.blob()
          : Promise.reject(new Error(`HTTP ${response.status}`)),
      )
      .then((blob) => createImageBitmap(blob))
      .then((bitmap) => {
        if (cancelled) {
          bitmap.close();
          throw new Error("not wanted");
        }
        return createDesk(
          target,
          bitmap,
          pageColour(),
          0.035,
          () => !cancelled,
        );
      })
      .then(
        (made) => {
          if (cancelled) {
            made.destroy();
            return;
          }
          desk = made;
          target.addEventListener("webglcontextlost", onLost);
          setMode("lit");
          draw(performance.now());
          seen.observe(target);
          resized.observe(target);
          document.addEventListener("visibilitychange", onVisibility);
          reduce.addEventListener("change", onMotion);
          start();
        },
        () => {
          if (!cancelled) setMode("flat");
        },
      );

    return () => {
      cancelled = true;
      stop();
      seen.disconnect();
      resized.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      reduce.removeEventListener("change", onMotion);
      target.removeEventListener("webglcontextlost", onLost);
      desk?.destroy();
      desk = null;
      moved.current = () => {};
    };
  }, [painted, lamp, target]);

  // L: the candle follows the pointer 1:1 (the flat light, too).
  function aim(event: ReactPointerEvent<HTMLDivElement>) {
    const box = sheet.current;
    if (box === null) return;
    const rect = box.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const at = {
      x: clamp01((event.clientX - rect.left) / rect.width),
      y: clamp01((event.clientY - rect.top) / rect.height),
    };
    pointer.current = at;
    movedAt.current = performance.now();
    box.style.setProperty("--lx", `${(at.x * 100).toFixed(1)}%`);
    box.style.setProperty("--ly", `${(at.y * 100).toFixed(1)}%`);
    moved.current();
  }

  const picture = mode === "flat" || mode === "plain";
  return (
    <div className="reading-desk print:hidden" data-mode={mode}>
      <div
        ref={sheet}
        className="reading-desk-sheet"
        onPointerMove={aim}
        onPointerDown={aim}
        onPointerLeave={() => {
          pointer.current = null;
        }}
      >
        {picture ? (
          <img
            src={DESK_PICTURE}
            alt={copy.alt}
            width={PICTURE_WIDTH}
            height={PICTURE_HEIGHT}
            decoding="async"
          />
        ) : (
          painted && <canvas ref={setTarget} role="img" aria-label={copy.alt} />
        )}
        {mode === "flat" && (
          <div className="reading-desk-shade" aria-hidden="true" />
        )}
      </div>
      {mode !== "plain" && <p className="reading-desk-hint">{copy.hint}</p>}
    </div>
  );
}
