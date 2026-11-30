// The stage of the haunted house (kickoff/acceptance/11-haunting.md, C): one requestAnimationFrame loop that draws
// every picture on screen, only when needsFrame says so. Each frame it measures every registered canvas once, eases
// gaze, eyelids, reveals and paper amounts with approach(), and draws through the one renderer. React only passes
// inputs in when it renders; nothing here sets React state. Under reduced motion, or without WebGL, there is no loop:
// a change draws the changed pictures once, with a still light.
import { requestBake } from './bake-client';
import type { Baked } from './bake-client';
import type { BakeInput, Picture } from './bake';
import { currentLamp, subscribeLamp } from './lamp-store';
import { EYE_OPENNESS, eyesOf } from './look';
import type { PortraitLook } from './look';
import { MOTION } from '../motion/tokens';
import { getRenderer } from './renderer';
import type { DrawInput, Renderer } from './renderer';
import { BLACKOUT, VEIL_MAX, approach, blackoutAt, gazeTo, lightIn, needsFrame } from './scene';
import {
  HEADER_CEILING,
  HEADER_LIGHT,
  PAPER,
  PORTRAIT,
  PORTRAIT_LIGHT,
  PORTRAIT_TAU,
  SCENE,
  STILL_LIGHT,
  flicker,
  paperCenterX,
} from './settings';

export type StageInput =
  | { kind: 'portrait'; look: PortraitLook; watching: boolean; dimmed: boolean; reveal: boolean }
  | { kind: 'scene'; tall: boolean }
  | { kind: 'paper'; amount: number };

export interface StageHandle {
  update(input: StageInput): void;
  remove(): void;
}

interface Entry {
  canvas: HTMLCanvasElement;
  input: StageInput;
  rect: DOMRect | null;
  onScreen: boolean;
  /** The bake inputs wanted now, and the pictures that have arrived for them. */
  want: { from: BakeInput; to: BakeInput | null } | null;
  wantKey: string;
  from: Baked | null;
  to: Baked | null;
  /** Eased values. */
  gazeX: number;
  gazeY: number;
  open: number;
  reveal: number;
  amount: number;
  /** Needs a draw even if nothing moves (new pictures, a new input, a new lamp, a scroll). */
  dirty: boolean;
  drawn: boolean;
}

/** How long a blackout waits for its new portraits to be baked before it starts anyway (design.md H11). */
const BLACKOUT_WAIT = 1500;
/** Without a loop (CPU or reduced motion), at most this much drawing per frame; the rest follows in the next frames. */
const STILL_BUDGET_MS = 24;
/** The opacity of a hidden flame (Step 12 P4): painted, but not to be seen. Equal to `.haunt-flame` in index.css. */
export const FLAME_HIDDEN = 0.01;
/** The zones where the flame may show, and the controls it hides over (design.md H9). */
const FLAME_ZONES = '.site-header[data-haunted], .tree-wall';
const CONTROLS = 'button, a[href], input, select, textarea, summary, label, [role="button"], [role="link"]';

const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

function prefersReduced(): boolean {
  try {
    return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  } catch {
    return false;
  }
}

function pictureInput(picture: Picture, look: PortraitLook, width: number, height: number, scale: number, centerX: number, centerY: number): BakeInput {
  return { picture, look, width, height, scale, centerX, centerY };
}

const SCENE_LOOK: PortraitLook = { kind: 'covered', seed: SCENE.seed, gaunt: 0.95, woman: false, beard: false };
const PAPER_LOOK: PortraitLook = { kind: 'covered', seed: PAPER.seed, gaunt: 0.95, woman: false, beard: false };

/** The paper's width in face units, rounded to the re-bake step. */
function paperUnits(rect: DOMRect): number {
  const units = (rect.width / Math.max(1, rect.height)) * PAPER.scale;
  return Math.max(PAPER.widthStep, Math.round(units / PAPER.widthStep) * PAPER.widthStep);
}

/** The scale and centre an entry's pictures were baked with. */
function frameOf(entry: Entry): { scale: number; centerX: number; centerY: number } {
  if (entry.input.kind === 'portrait') return { scale: PORTRAIT.scale, centerX: PORTRAIT.centerX, centerY: PORTRAIT.centerY };
  if (entry.input.kind === 'scene') return { scale: SCENE.scale, centerX: SCENE.centerX, centerY: SCENE.centerY };
  return { scale: PAPER.scale, centerX: entry.want?.from.centerX ?? 0, centerY: 0 };
}

/** What to bake for an entry now; null while a paper sheet has not been measured. */
function wanted(entry: Entry): { from: BakeInput; to: BakeInput | null } | null {
  const input = entry.input;
  if (input.kind === 'portrait') {
    const p = PORTRAIT;
    const face = pictureInput('face', input.look, p.width, p.height, p.scale, p.centerX, p.centerY);
    const cloth = pictureInput('cloth', input.look, p.width, p.height, p.scale, p.centerX, p.centerY);
    if (input.look.kind === 'covered') return { from: cloth, to: null };
    return input.reveal ? { from: cloth, to: face } : { from: face, to: null };
  }
  if (input.kind === 'scene') {
    const s = SCENE;
    return {
      from: pictureInput('cloth', SCENE_LOOK, s.width, s.height, s.scale, s.centerX, s.centerY),
      to: pictureInput('cloth-breath', SCENE_LOOK, s.width, s.height, s.scale, s.centerX, s.centerY),
    };
  }
  if (entry.rect === null || entry.rect.width < 1 || entry.rect.height < 1) return entry.want;
  const units = paperUnits(entry.rect);
  const width = Math.max(1, Math.round((PAPER.bakeHeight * units) / PAPER.scale));
  const centerX = paperCenterX(units);
  return {
    from: pictureInput('paper', PAPER_LOOK, width, PAPER.bakeHeight, PAPER.scale, centerX, 0),
    to: pictureInput('paper-face', PAPER_LOOK, width, PAPER.bakeHeight, PAPER.scale, centerX, 0),
  };
}

interface Blackout {
  armedAt: number;
  /** When the view transition to the tree was over. */
  readyAt: number | null;
  startedAt: number | null;
}

class Stage {
  private readonly entries = new Set<Entry>();
  private renderer: Renderer | null = null;
  private frameId = 0;
  private lastEase = 0;
  private lastDraw = 0;
  private reduced = prefersReduced();
  private pointer: { x: number; y: number } | null = null;
  private pointerAt = Number.NEGATIVE_INFINITY;
  private pointerFine = false;
  private overFlameZone = false;
  private overControl = false;
  private blackoutState: Blackout | null = null;
  /** The candle: 1 lit, 0 out (eased back to 1 after a skipped blackout). */
  private candle = 1;
  private eyesOpen = false;
  private revealValue = 1;
  private flame: HTMLElement | null = null;
  private veil: HTMLElement | null = null;
  private listening = false;
  private readonly skip = () => this.endBlackout();

  private ensureRenderer(): Renderer {
    if (this.renderer === null) {
      this.renderer = getRenderer();
      this.renderer.onModeChange(() => this.invalidate());
    }
    return this.renderer;
  }

  /** Picture work without a loop: reduced motion, or no WebGL. */
  private still(): boolean {
    return this.reduced || this.ensureRenderer().mode === 'cpu';
  }

  private listen(): void {
    if (this.listening || typeof window === 'undefined') return;
    this.listening = true;
    const onPointer = (event: PointerEvent) => {
      this.pointer = { x: event.clientX, y: event.clientY };
      this.pointerAt = event.timeStamp > 0 ? event.timeStamp : now();
      this.pointerFine = event.pointerType === 'mouse' || event.pointerType === 'pen';
      const target = event.target instanceof Element ? event.target : null;
      this.overFlameZone = target?.closest(FLAME_ZONES) != null;
      this.overControl = target?.closest(CONTROLS) != null;
      this.wake();
    };
    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('pointerdown', onPointer, { passive: true });
    // A scroll moves every picture against the candle; a still picture (no loop) does not depend on where it is.
    window.addEventListener('scroll', () => (this.still() ? this.wake() : this.invalidate()), { passive: true, capture: true });
    window.addEventListener('resize', () => this.invalidate(), { passive: true });
    document.addEventListener('visibilitychange', () => this.wake());
    try {
      const query = window.matchMedia('(prefers-reduced-motion: reduce)');
      query.addEventListener('change', () => {
        this.reduced = query.matches;
        this.invalidate();
      });
    } catch {
      // without matchMedia, motion stays as it started
    }
    subscribeLamp(() => this.invalidate());
  }

  add(canvas: HTMLCanvasElement, input: StageInput): StageHandle {
    this.listen();
    const entry: Entry = {
      canvas,
      input,
      rect: null,
      onScreen: false,
      want: null,
      wantKey: '',
      from: null,
      to: null,
      gazeX: 0,
      gazeY: 0,
      open: 0,
      reveal: input.kind === 'portrait' && input.reveal ? 0 : 1,
      amount: input.kind === 'paper' ? input.amount : 0,
      dirty: true,
      drawn: false,
    };
    if (input.kind === 'portrait') entry.open = this.openGoal(entry);
    this.entries.add(entry);
    this.request(entry);
    this.wake();
    return {
      update: (next) => {
        const before = entry.input;
        entry.input = next;
        if (JSON.stringify(before) !== JSON.stringify(next)) {
          entry.dirty = true;
          this.request(entry);
          this.wake();
        }
      },
      remove: () => {
        this.entries.delete(entry);
      },
    };
  }

  /** Asks for the pictures an entry needs, if they changed. */
  private request(entry: Entry): void {
    const want = wanted(entry);
    if (want === null) return;
    const key = JSON.stringify(want);
    if (key === entry.wantKey) return;
    entry.want = want;
    entry.wantKey = key;
    // the portraits a blackout is about to reveal are baked first
    const urgent = entry.input.kind === 'portrait' && entry.input.reveal;
    const pictures = Promise.all([requestBake(want.from, urgent), want.to === null ? Promise.resolve(null) : requestBake(want.to, urgent)]);
    pictures.then(
      ([from, to]) => {
        if (entry.wantKey !== key || !this.entries.has(entry)) return;
        entry.from = from;
        entry.to = to;
        entry.dirty = true;
        this.wake();
      },
      (error: unknown) => console.error('A haunt picture could not be baked:', error),
    );
  }

  /** Every picture needs drawing again (new lamp, scroll, resize, new mode). */
  invalidate(): void {
    for (const entry of this.entries) entry.dirty = true;
    this.wake();
  }

  /** Draws everything now, inside the caller's task (the lamp switch's view transition update). */
  redrawAll(): void {
    for (const entry of this.entries) entry.dirty = true;
    if (this.frameId !== 0) cancelAnimationFrame(this.frameId);
    this.frameId = 0;
    this.frame(now(), true);
  }

  bindLayer(flame: HTMLElement | null, veil: HTMLElement | null): void {
    this.flame = flame;
    this.veil = veil;
  }

  /** Whether a blackout can play now: at night, with motion welcome and WebGL (S). */
  canBlackout(): boolean {
    return currentLamp() === 'night' && !this.reduced && this.ensureRenderer().mode === 'webgl';
  }

  /** Arms the blackout: it starts once the new portraits are baked (at most 1.5 s later). */
  blackout(): void {
    if (!this.canBlackout()) return;
    this.blackoutState = { armedAt: now(), readyAt: null, startedAt: null };
    document.documentElement.dataset.haunt = 'blackout';
    for (const type of ['keydown', 'pointerdown', 'wheel', 'touchstart'] as const) {
      window.addEventListener(type, this.skip, { capture: true, passive: true });
    }
    this.wake();
  }

  /** Ends the blackout (at its end, or at once on a key, press, wheel or touch); the light eases back. */
  endBlackout(): void {
    if (this.blackoutState === null) return;
    this.blackoutState = null;
    this.eyesOpen = false;
    delete document.documentElement.dataset.haunt;
    for (const type of ['keydown', 'pointerdown', 'wheel', 'touchstart'] as const) {
      window.removeEventListener(type, this.skip, { capture: true });
    }
    this.invalidate();
  }

  wake(): void {
    if (this.frameId !== 0 || typeof requestAnimationFrame !== 'function') return;
    this.frameId = requestAnimationFrame((time) => {
      this.frameId = 0;
      this.frame(time);
    });
  }

  /** Where the candle is on the page: the pointer, or (before any pointer) a slow drift near the middle. */
  private candlePoint(time: number): { x: number; y: number } {
    if (this.pointer !== null) return this.pointer;
    const seconds = time / 1000;
    const width = window.innerWidth;
    const height = window.innerHeight;
    return {
      x: width / 2 + 0.16 * width * Math.sin(seconds * 0.23),
      y: height * 0.32 + 0.08 * height * Math.sin(seconds * 0.17 + 1),
    };
  }

  private openGoal(entry: Entry): number {
    if (entry.input.kind !== 'portrait') return 0;
    const eyes = eyesOf(entry.input.look.kind, entry.input.watching, this.eyesOpen);
    if (this.still()) return eyes === 'closed' ? EYE_OPENNESS.closed : EYE_OPENNESS.open;
    return EYE_OPENNESS[eyes];
  }

  /** Moves the blackout's clock; returns whether one is running. */
  private stepBlackout(time: number): boolean {
    const state = this.blackoutState;
    if (state === null) return false;
    if (state.startedAt === null) {
      // wait for the view transition to the tree (at most 2 s), then for the new portraits' pictures (at most 1.5 s)
      const waited = time - state.armedAt;
      const transitioning = document.documentElement.dataset.motion !== undefined && waited < 2000;
      if (transitioning) state.readyAt = null;
      else state.readyAt ??= time;
      const baking = [...this.entries].some((e) => e.input.kind === 'portrait' && e.input.reveal && (e.from === null || e.to === null));
      if (transitioning || (baking && time - (state.readyAt ?? time) < BLACKOUT_WAIT)) {
        this.eyesOpen = false;
        this.revealValue = 0;
        return true;
      }
      state.startedAt = time;
    }
    const at = blackoutAt(time - state.startedAt);
    if (at.phase === 'done' || time - state.startedAt >= BLACKOUT.total) {
      this.candle = 1;
      this.revealValue = 1;
      this.endBlackout();
      return false;
    }
    this.candle = at.lit;
    this.eyesOpen = at.eyes;
    this.revealValue = at.reveal;
    return true;
  }

  private frame(time: number, force = false): void {
    if (typeof window === 'undefined') return;
    // While a view transition runs (Step 10), nothing is drawn: the browser shows its snapshots, and the pictures catch
    // up as soon as it is over (P1: the long list stays smooth). The lamp switch draws inside its own update (force).
    if (!force && document.documentElement.dataset.motion !== undefined) {
      this.lastEase = time;
      this.wake();
      return;
    }
    const renderer = this.ensureRenderer();
    // Step 12 P3: until the renderer has started (after the first paint), every picture stays dark at its final size.
    // The mode change invalidates every entry and wakes the loop.
    if (renderer.mode === 'pending') {
      this.updateLayer(this.candlePoint(time), this.candle);
      return;
    }
    const still = this.still();
    const day = currentLamp() === 'day';
    const viewW = window.innerWidth;
    const viewH = window.innerHeight;

    // 1. measure every canvas once
    let anyOnScreen = false;
    let breathing = false;
    for (const entry of this.entries) {
      const rect = entry.canvas.getBoundingClientRect();
      entry.rect = rect;
      entry.onScreen = rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < viewH && rect.right > 0 && rect.left < viewW;
      if (entry.onScreen) anyOnScreen = true;
      if (entry.onScreen && entry.input.kind === 'scene') breathing = true;
      if (entry.input.kind === 'paper') this.request(entry);
    }

    // 2. the blackout and the candle
    const inBlackout = !still && this.stepBlackout(time);
    if (!inBlackout) {
      // after a skipped blackout the candle comes back over about three --motion-base (E1: never in a flash)
      const dt = Math.min(100, Math.max(0, time - this.lastEase));
      this.candle = still ? 1 : approach(this.candle, 1, dt, MOTION.base);
      this.revealValue = 1;
    }

    // 3. goals, and whether anything is still on its way
    let settling = this.candle !== 1;
    const point = this.candlePoint(time);
    const goals = new Map<Entry, { gaze: [number, number]; open: number; reveal: number; amount: number }>();
    /** Entries that need drawing even when only the cloth breathes: new pictures or values still easing. */
    const moving = new Set<Entry>();
    for (const entry of this.entries) {
      let gaze: [number, number] = [0, 0];
      const input = entry.input;
      if (!still && entry.rect !== null) {
        if (input.kind === 'scene') gaze = gazeTo(entry.rect, point);
        if (input.kind === 'portrait' && (input.watching || (this.eyesOpen && input.look.kind === 'dead'))) gaze = gazeTo(entry.rect, point);
      }
      const goal = {
        gaze,
        open: this.openGoal(entry),
        reveal: input.kind === 'portrait' && input.reveal ? this.revealValue : 1,
        amount: input.kind === 'paper' ? input.amount : 0,
      };
      goals.set(entry, goal);
      // only what is on screen keeps the loop going; the rest catches up when it scrolls into view
      if (!entry.onScreen || entry.from === null) continue;
      // Before any pointer the candle only drifts: following it is not a reason to draw (a resting page stays still).
      const gazeMoves = this.pointer !== null || inBlackout;
      if (
        entry.dirty ||
        (gazeMoves && (entry.gazeX !== gaze[0] || entry.gazeY !== gaze[1])) ||
        entry.open !== goal.open ||
        entry.reveal !== goal.reveal ||
        entry.amount !== goal.amount
      ) {
        settling = true;
        moving.add(entry);
      }
    }

    const pageVisible = document.visibilityState !== 'hidden';
    if (still) {
      // No loop: draw what changed, once, with everything at its goal. On the CPU each picture takes a while, so the
      // pictures of one change are drawn a few per frame (on screen first), never in one long task.
      const started = now();
      let more = false;
      const order = [...this.entries].sort((a, b) => Number(b.onScreen) - Number(a.onScreen));
      for (const entry of order) {
        const goal = goals.get(entry);
        if (goal === undefined || entry.from === null || !entry.dirty || entry.rect === null || entry.rect.width < 1) continue;
        if (now() - started > STILL_BUDGET_MS) {
          more = true;
          break;
        }
        entry.gazeX = 0;
        entry.gazeY = 0;
        entry.open = goal.open;
        entry.reveal = goal.reveal;
        entry.amount = goal.amount;
        if (this.drawEntry(renderer, entry, STILL_LIGHT, time, day, true)) entry.dirty = false;
      }
      this.updateLayer(point, 1);
      if (more) this.wake();
      return;
    }

    const msSincePointer = time - this.pointerAt;
    const draw = needsFrame({
      pageVisible,
      reducedMotion: false,
      anyOnScreen,
      settling,
      blackout: inBlackout,
      breathing,
      msSincePointer,
      msSinceDraw: time - this.lastDraw,
    });
    if (draw) {
      const dt = Math.min(100, Math.max(0, time - this.lastEase));
      this.lastEase = time;
      const amountTau = PAPER.tau;
      // When only the cloth breathes (the candle has rested for a while), the other pictures stay as they are.
      const lightMoves = inBlackout || this.candle !== 1 || msSincePointer <= 1500;
      for (const entry of this.entries) {
        const goal = goals.get(entry);
        if (goal === undefined) continue;
        entry.gazeX = approach(entry.gazeX, goal.gaze[0], dt, PORTRAIT_TAU);
        entry.gazeY = approach(entry.gazeY, goal.gaze[1], dt, PORTRAIT_TAU);
        entry.open = approach(entry.open, goal.open, dt, PORTRAIT_TAU);
        entry.reveal = inBlackout ? goal.reveal : approach(entry.reveal, goal.reveal, dt, PORTRAIT_TAU);
        entry.amount = approach(entry.amount, goal.amount, dt, amountTau);
        if (!entry.onScreen || entry.from === null || entry.rect === null) continue;
        if (!lightMoves && entry.input.kind !== 'scene' && !moving.has(entry)) continue;
        const { scale, centerX, centerY } = frameOf(entry);
        const light = lightIn(entry.rect, point, scale, centerX, centerY);
        if (this.drawEntry(renderer, entry, light, time, day, false)) entry.dirty = false;
      }
      this.lastDraw = time;
    } else {
      this.lastEase = time;
    }
    this.updateLayer(point, this.candle);

    const keepGoing =
      pageVisible && anyOnScreen && (inBlackout || settling || msSincePointer <= 1500 || breathing || this.blackoutState !== null);
    if (keepGoing) this.wake();
  }

  /** Lights one entry's pictures into its canvas. */
  private drawEntry(renderer: Renderer, entry: Entry, light: readonly [number, number], time: number, day: boolean, still: boolean): boolean {
    const { from, to, rect, canvas, input } = entry;
    if (from === null || rect === null) return false;
    if (renderer.mode === 'webgl') {
      const ratio = Math.min(1.5, Math.max(1, window.devicePixelRatio || 1));
      const factor = input.kind === 'scene' ? 0.5 : input.kind === 'paper' ? 1 : ratio;
      const width = Math.max(1, Math.round(rect.width * factor));
      const height = Math.max(1, Math.round(rect.height * factor));
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
    }
    const flick = still ? 1 : flicker(time / 1000);
    const { scale, centerX, centerY } = frameOf(entry);
    const base = {
      from,
      to,
      scale,
      centerX,
      centerY,
      light: [light[0], light[1]] as [number, number],
      gaze: [entry.gazeX, entry.gazeY] as [number, number],
      day,
      grain: still ? 0 : Math.floor(time / (1000 / 12)) % 997,
    };
    let draw: DrawInput;
    if (input.kind === 'portrait') {
      const kind = input.look.kind;
      const dim = input.dimmed;
      const ambient = (day ? PORTRAIT_LIGHT.day : PORTRAIT_LIGHT.ambient[kind]) * (dim ? PORTRAIT_LIGHT.dimmedAmbient : 1);
      const lit = (PORTRAIT_LIGHT.lit + (kind === 'living' ? PORTRAIT_LIGHT.living : 0)) * flick * this.candle * (dim ? PORTRAIT_LIGHT.dimmedLit : 1);
      const face = kind !== 'covered' && (to === null || entry.reveal > 0.6);
      draw = {
        ...base,
        mix: to === null ? 0 : entry.reveal,
        lit,
        ambient,
        open: face ? entry.open : null,
        tone: kind === 'living' ? 'warm' : 'silver',
        oval: true,
        rim: kind !== 'living',
        ceiling: 1,
      };
    } else if (input.kind === 'scene') {
      const light = input.tall ? 1 : HEADER_LIGHT;
      draw = {
        ...base,
        mix: still ? 0.5 : 0.5 + 0.5 * Math.sin(SCENE.breath * (time / 1000)),
        lit: SCENE.lit * flick * light * this.candle,
        ambient: SCENE.ambient * light,
        open: null,
        tone: 'silver',
        oval: false,
        rim: false,
        ceiling: input.tall ? 1 : HEADER_CEILING,
      };
    } else {
      draw = {
        ...base,
        gaze: [0, 0],
        mix: Math.min(1, Math.max(0, entry.amount)),
        lit: PORTRAIT_LIGHT.lit * flick * this.candle,
        ambient: day ? PORTRAIT_LIGHT.day : PAPER.ambient,
        open: null,
        tone: 'paper',
        oval: false,
        rim: false,
        ceiling: 1,
      };
    }
    const ok = renderer.draw(canvas, draw);
    if (ok && !entry.drawn) {
      entry.drawn = true;
      canvas.dataset.ready = '';
    }
    return ok;
  }

  /** The flame follows a fine pointer over the header scene and the tree; the veil dims the page in a blackout. */
  private updateLayer(point: { x: number; y: number }, candle: number): void {
    const night = currentLamp() === 'night';
    if (this.flame !== null) {
      const on = night && !this.reduced && this.pointer !== null && this.pointerFine && this.overFlameZone && !this.overControl && candle > 0.05;
      if (on) {
        this.flame.style.translate = `${Math.round(point.x)}px ${Math.round(point.y)}px`;
        this.flame.style.opacity = String(Math.min(1, candle));
        this.flame.dataset.on = '';
      } else if (this.flame.dataset.on !== undefined) {
        // Step 12 P4: a hidden flame is still painted (0.01, not 0), so the GPU keeps its gradients and the next
        // move does not stall a frame building them again.
        this.flame.style.opacity = String(FLAME_HIDDEN);
        delete this.flame.dataset.on;
      }
    }
    if (this.veil !== null) {
      const dark = this.blackoutState !== null || candle < 1 ? VEIL_MAX * (1 - Math.min(1, Math.max(0, candle))) : 0;
      const value = dark.toFixed(3);
      if (this.veil.style.opacity !== value) this.veil.style.opacity = value;
    }
  }
}

let stage: Stage | null = null;

/** The one stage of the page, created on first use. */
export function getStage(): Stage {
  stage ??= new Stage();
  return stage;
}

export type { Stage };
