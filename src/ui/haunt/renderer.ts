// The one renderer of the haunted house (kickoff/acceptance/11-haunting.md, C). This file holds the app's only WebGL
// context: one canvas off the page, shared by every picture. Each picture is drawn there at its own size and copied
// with drawImage into the picture's own 2D canvas. Without WebGL, or after the context is lost, every picture is
// lit on the CPU with shade() instead, once per change.
import type { Baked } from './bake-client';
import { FRAGMENT, VERTEX } from './shader';
import { shade, softCeiling } from './shade';
import type { ShadeOptions } from './shade';

export interface DrawInput {
  from: Baked;
  /** A second picture of the same size, mixed in by `mix` (breathing, a reveal, the paper face). */
  to: Baked | null;
  mix: number;
  scale: number;
  centerX: number;
  centerY: number;
  light: [number, number];
  lit: number;
  ambient: number;
  open: number | null;
  gaze: [number, number];
  tone: ShadeOptions['tone'];
  day: boolean;
  /** Portraits: mask to an oval with a darker rim; `rim` also eats the rim of silver pictures a little. */
  oval: boolean;
  rim: boolean;
  /** A soft ceiling for every colour channel (1 = none). */
  ceiling: number;
  /** Changes 12 times a second: the film grain. */
  grain: number;
}

/** `pending` until the renderer has started after the first paint (Step 12 P3): nothing is drawn then. */
export type RenderMode = 'pending' | 'webgl' | 'cpu';

export interface Renderer {
  readonly mode: RenderMode;
  /** Draws a picture into `target` (a 2D canvas); false when nothing could be drawn (also while pending). */
  draw(target: HTMLCanvasElement, input: DrawInput): boolean;
  /** Called when the mode changes (the renderer is ready, or the WebGL context was lost). */
  onModeChange(listener: () => void): () => void;
}

const TONES: Record<ShadeOptions['tone'], number> = { silver: 0, warm: 1, paper: 2 };
const UNIFORMS = [
  'uFrom',
  'uTo',
  'uMix',
  'uAspect',
  'uScale',
  'uCenter',
  'uLight',
  'uLit',
  'uAmbient',
  'uOpen',
  'uGaze',
  'uTone',
  'uDay',
  'uOval',
  'uRim',
  'uGrain',
  'uCeiling',
] as const;
type UniformName = (typeof UNIFORMS)[number];
const MAX_TEXTURES = 48;

const contexts = new WeakMap<HTMLCanvasElement, CanvasRenderingContext2D>();

function context2d(target: HTMLCanvasElement): CanvasRenderingContext2D | null {
  let ctx = contexts.get(target);
  if (ctx === undefined) {
    const created = target.getContext('2d');
    if (created === null) return null;
    ctx = created;
    contexts.set(target, ctx);
  }
  return ctx;
}

/** The CPU way: mix the two pictures' bytes, shade them, and put them into the target at the baked size. */
function drawOnCpu(target: HTMLCanvasElement, input: DrawInput): boolean {
  const { from, to } = input;
  let bytes = from.bytes;
  if (to !== null && to.bytes.length === from.bytes.length && input.mix > 0) {
    const mix = Math.min(1, Math.max(0, input.mix));
    bytes = new Uint8ClampedArray(from.bytes.length);
    for (let k = 0; k < bytes.length; k++) bytes[k] = (from.bytes[k] as number) + ((to.bytes[k] as number) - (from.bytes[k] as number)) * mix;
  }
  const out = shade(bytes, {
    width: from.width,
    height: from.height,
    scale: input.scale,
    centerX: input.centerX,
    centerY: input.centerY,
    light: input.light,
    lit: input.lit,
    ambient: input.ambient,
    open: input.open,
    tone: input.tone,
    day: input.day,
  });
  if (input.ceiling < 0.999) {
    for (let k = 0; k < out.length; k++) if ((k & 3) !== 3) out[k] = softCeiling((out[k] as number) / 255, input.ceiling) * 255;
  }
  if (target.width !== from.width) target.width = from.width;
  if (target.height !== from.height) target.height = from.height;
  const ctx = context2d(target);
  if (ctx === null) return false;
  ctx.putImageData(new ImageData(out as Uint8ClampedArray<ArrayBuffer>, from.width, from.height), 0, 0);
  return true;
}

interface Gpu {
  gl: WebGLRenderingContext;
  canvas: HTMLCanvasElement;
  program: WebGLProgram;
  uniforms: Record<UniformName, WebGLUniformLocation | null>;
  textures: Map<string, WebGLTexture>;
}

/** A program that was compiled and linked, and whose status has not been read yet (Step 12 P3). */
interface Building {
  gl: WebGLRenderingContext;
  canvas: HTMLCanvasElement;
  vertex: WebGLShader;
  fragment: WebGLShader;
  program: WebGLProgram;
}

/** The WebGL context, or null without WebGL. Its own task: creating it waits for the GPU process (P3). */
function createContext(onLost: () => void): { gl: WebGLRenderingContext; canvas: HTMLCanvasElement } | null {
  const doc = (globalThis as { document?: Document }).document;
  if (doc === undefined) return null;
  const canvas = doc.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  let gl: WebGLRenderingContext | null = null;
  try {
    gl = canvas.getContext('webgl', {
      preserveDrawingBuffer: true,
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      powerPreference: 'low-power',
    });
  } catch {
    gl = null;
  }
  if (gl === null) return null;
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    onLost();
  });
  return { gl, canvas };
}

/**
 * The shaders compiled and the program linked, without waiting for either (the next task after createContext: the
 * first getExtension also waits for the GPU process, so the two never share one long task).
 */
function startProgram({ gl, canvas }: { gl: WebGLRenderingContext; canvas: HTMLCanvasElement }): Building | null {
  if (gl.isContextLost()) return null;
  // Asking for the extension turns on background compiling where the browser has it.
  gl.getExtension('KHR_parallel_shader_compile');
  const vertex = gl.createShader(gl.VERTEX_SHADER);
  const fragment = gl.createShader(gl.FRAGMENT_SHADER);
  const program = gl.createProgram();
  if (vertex === null || fragment === null || program === null) return null;
  gl.shaderSource(vertex, VERTEX);
  gl.compileShader(vertex);
  gl.shaderSource(fragment, FRAGMENT);
  gl.compileShader(fragment);
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  return { gl, canvas, vertex, fragment, program };
}

/** Reads the link status (which waits for the compile unless it is complete) and finishes the set-up. */
function finishGpu({ gl, canvas, vertex, fragment, program }: Building): Gpu | null {
  if (gl.isContextLost()) return null;
  if (gl.getProgramParameter(program, gl.LINK_STATUS) !== true) {
    console.error(
      'The haunt program did not link:',
      gl.getProgramInfoLog(program),
      gl.getShaderInfoLog(vertex),
      gl.getShaderInfoLog(fragment),
    );
    return null;
  }
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'aPosition');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const uniforms = Object.fromEntries(UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)])) as Gpu['uniforms'];
  gl.uniform1i(uniforms.uFrom, 0);
  gl.uniform1i(uniforms.uTo, 1);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  return { gl, canvas, program, uniforms, textures: new Map() };
}

/**
 * Step 12 P3: the renderer starts after the first paint, two frames after it was first asked for and then when the
 * browser is idle (or soon after, at the latest), so the page paints before any WebGL work. Without a page it starts
 * at once.
 */
function afterFirstPaint(begin: (next: (step: () => void) => void) => void): void {
  const raf = (globalThis as { requestAnimationFrame?: (callback: (time: number) => void) => number }).requestAnimationFrame;
  if (typeof raf !== 'function' || (globalThis as { document?: unknown }).document === undefined) {
    begin((step) => step());
    return;
  }
  const idle = (globalThis as { requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number }).requestIdleCallback;
  const later = (step: () => void) => {
    if (typeof idle === 'function') idle(step, { timeout: START_TIMEOUT_MS });
    else setTimeout(step, 0);
  };
  const start = () => begin(later);
  /** Three frames in a row of at most SMOOTH_FRAME_MS: the GPU process keeps up again (at most SMOOTH_WAIT_MS). */
  const whenSmooth = (then: () => void) => {
    let last = -1;
    let smooth = 0;
    let first = -1;
    const tick = (time: number) => {
      if (first < 0) first = time;
      if (last >= 0) smooth = time - last <= SMOOTH_FRAME_MS ? smooth + 1 : 0;
      last = time;
      if (smooth >= 3 || time - first > SMOOTH_WAIT_MS) then();
      else raf(tick);
    };
    raf(tick);
  };
  const doc = (globalThis as { document: Document }).document;
  // Measured on this machine (.kiro/specs/ease/design.md, Verification): getContext takes 7–14 ms on a quiet page,
  // but about 150 ms while the first frames are still rastered and the heading font arrives, because it waits for
  // the GPU process. So the renderer starts once the page has loaded and its fonts are ready, two frames later, idle.
  const loaded = new Promise<void>((resolve) => {
    if (doc.readyState === 'complete') resolve();
    else globalThis.addEventListener('load', () => resolve(), { once: true });
  });
  const fonts = (doc as { fonts?: { ready?: Promise<unknown> } }).fonts?.ready ?? Promise.resolve();
  // The first contentful paint: the page's text is on screen (at most SMOOTH_WAIT_MS).
  const painted = new Promise<void>((resolve) => {
    const perf = (globalThis as { performance?: Performance }).performance;
    if (perf === undefined || typeof PerformanceObserver !== 'function') return resolve();
    if (perf.getEntriesByName('first-contentful-paint').length > 0) return resolve();
    const timer = setTimeout(resolve, SMOOTH_WAIT_MS);
    try {
      const observer = new PerformanceObserver((list) => {
        if (!list.getEntries().some((entry) => entry.name === 'first-contentful-paint')) return;
        observer.disconnect();
        clearTimeout(timer);
        resolve();
      });
      observer.observe({ type: 'paint', buffered: true });
    } catch {
      clearTimeout(timer);
      resolve();
    }
  });
  void Promise.all([loaded, painted])
    .then(() => Promise.race([fonts, new Promise((resolve) => setTimeout(resolve, START_TIMEOUT_MS))]))
    .catch(() => undefined)
    .then(() => whenSmooth(() => later(start)));
}

/** A frame no longer than this means the GPU process keeps up (two frames at 60 Hz, a little slack). */
const SMOOTH_FRAME_MS = 34;
/** The longest the renderer waits for smooth frames. */
const SMOOTH_WAIT_MS = 3000;

/** The longest the renderer waits for the fonts, and then for the browser to be idle. */
const START_TIMEOUT_MS = 1000;

/** The texture of a baked picture, uploaded once (row 0 of the bytes is the top of the picture). */
function textureOf(gpu: Gpu, baked: Baked): WebGLTexture | null {
  const { gl, textures } = gpu;
  const known = textures.get(baked.key);
  if (known !== undefined) {
    textures.delete(baked.key);
    textures.set(baked.key, known);
    return known;
  }
  const texture = gl.createTexture();
  if (texture === null) return null;
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    baked.width,
    baked.height,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    new Uint8Array(baked.bytes.buffer, baked.bytes.byteOffset, baked.bytes.byteLength),
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  textures.set(baked.key, texture);
  while (textures.size > MAX_TEXTURES) {
    const oldest = textures.keys().next().value as string;
    gl.deleteTexture(textures.get(oldest) ?? null);
    textures.delete(oldest);
  }
  return texture;
}

function drawOnGpu(gpu: Gpu, target: HTMLCanvasElement, input: DrawInput): boolean {
  const { gl, canvas, uniforms: u } = gpu;
  if (gl.isContextLost()) return false;
  const width = Math.max(1, target.width);
  const height = Math.max(1, target.height);
  // The shared canvas only grows: resizing clears it and costs more than a larger viewport.
  if (canvas.width < width || canvas.height < height) {
    canvas.width = Math.max(canvas.width, width);
    canvas.height = Math.max(canvas.height, height);
  }
  const from = textureOf(gpu, input.from);
  const to = input.to === null ? from : textureOf(gpu, input.to);
  if (from === null || to === null) return false;
  gl.viewport(0, 0, width, height);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, from);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, to);
  gl.uniform1f(u.uMix, input.to === null ? 0 : Math.min(1, Math.max(0, input.mix)));
  gl.uniform1f(u.uAspect, input.from.width / input.from.height);
  gl.uniform1f(u.uScale, input.scale);
  gl.uniform2f(u.uCenter, input.centerX, input.centerY);
  gl.uniform2f(u.uLight, input.light[0], input.light[1]);
  gl.uniform1f(u.uLit, input.lit);
  gl.uniform1f(u.uAmbient, input.ambient);
  gl.uniform1f(u.uOpen, input.open === null ? -1 : input.open);
  gl.uniform2f(u.uGaze, input.gaze[0], input.gaze[1]);
  gl.uniform1f(u.uTone, TONES[input.tone]);
  gl.uniform1f(u.uDay, input.day ? 1 : 0);
  gl.uniform1f(u.uOval, input.oval ? 1 : 0);
  gl.uniform1f(u.uRim, input.rim ? 1 : 0);
  gl.uniform1f(u.uGrain, input.grain);
  gl.uniform1f(u.uCeiling, input.ceiling);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  const ctx = context2d(target);
  if (ctx === null) return false;
  ctx.drawImage(canvas, 0, canvas.height - height, width, height, 0, 0, width, height);
  return true;
}

let renderer: Renderer | null = null;

/** The renderer of the page, created on first use (WebGL when the browser has it). */
export function getRenderer(): Renderer {
  if (renderer !== null) return renderer;
  const listeners = new Set<() => void>();
  let gpu: Gpu | null = null;
  let mode: RenderMode = 'pending';
  const setMode = (next: RenderMode) => {
    if (mode === next) return;
    mode = next;
    for (const listener of [...listeners]) listener();
  };
  const lose = () => {
    gpu = null;
    setMode('cpu');
  };
  afterFirstPaint((next) => {
    const context = createContext(lose);
    if (context === null) {
      setMode('cpu');
      return;
    }
    next(() => {
    const building = startProgram(context);
    if (building === null) {
      setMode('cpu');
      return;
    }
    const finish = () => {
      gpu = finishGpu(building);
      setMode(gpu === null ? 'cpu' : 'webgl');
    };
    const parallel = building.gl.getExtension('KHR_parallel_shader_compile') as { COMPLETION_STATUS_KHR: number } | null;
    const raf = (globalThis as { requestAnimationFrame?: (callback: () => void) => number }).requestAnimationFrame;
    if (parallel === null || typeof raf !== 'function') {
      finish(); // without the extension: compile now, as before, but after the first paint
      return;
    }
    // With it: the compile runs in the background; its completion is read once per frame, the link status only after.
    const poll = () => {
      if (building.gl.isContextLost()) {
        setMode('cpu');
        return;
      }
      if (building.gl.getProgramParameter(building.program, parallel.COMPLETION_STATUS_KHR) === true) finish();
      else raf(poll);
    };
    raf(poll);
    });
  });
  renderer = {
    get mode() {
      return mode;
    },
    draw(target, input) {
      try {
        if (mode === 'pending') return false;
        if (gpu !== null && mode === 'webgl') return drawOnGpu(gpu, target, input);
        return drawOnCpu(target, input);
      } catch (error) {
        console.error('A haunt picture could not be drawn:', error);
        return false;
      }
    },
    onModeChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  return renderer;
}
