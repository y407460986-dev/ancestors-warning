// Step 13 A2, A3: the desk's WebGL 2 renderer. `createDesk` bakes the relief once and then only lights it; it fails
// when WebGL 2, a shader or the framebuffer is missing, and the component shows the plain picture instead (A4).
// A3 (no task over 100 ms on a first visit): the picture is decoded off the main thread (an ImageBitmap), both
// programs are linked while the GPU is idle (in the background where KHR_parallel_shader_compile allows), the relief
// is baked at half the picture's size, and each step waits for the next frame, so no step blocks for long.
import type { Candle } from './candle';
import { DESK_LIGHT, DESK_RELIEF, DESK_VERTEX } from './desk-shaders';

/** At most this many pixels are drawn each frame (A3). */
export const MAX_PIXELS = 1.8e6;
/** The relief is baked at this share of the picture's size (it is smooth; the light needs no more). */
export const RELIEF_SCALE = 0.5;

export interface Desk {
  /** Fits the drawing buffer to the canvas's size on screen (at most MAX_PIXELS). */
  resize(): void;
  draw(candle: Candle, gain: number, now: number): void;
  /** True once the context was lost: the component falls back to the plain picture. */
  lost(): boolean;
  destroy(): void;
}

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

function program(gl: WebGL2RenderingContext, fragment: string): WebGLProgram {
  const made = gl.createProgram();
  if (made === null) throw new Error('no program');
  for (const [type, source] of [
    [gl.VERTEX_SHADER, DESK_VERTEX],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type);
    if (shader === null) throw new Error('no shader');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(made, shader);
  }
  gl.bindAttribLocation(made, 0, 'aPos');
  gl.linkProgram(made);
  return made;
}

/** Waits until the programs are linked, without blocking when the extension allows it; throws if one failed. */
async function linked(gl: WebGL2RenderingContext, programs: readonly WebGLProgram[]): Promise<void> {
  const parallel = gl.getExtension('KHR_parallel_shader_compile') as { COMPLETION_STATUS_KHR: number } | null;
  if (parallel !== null) {
    for (let frames = 0; frames < 600; frames++) {
      if (programs.every((p) => gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR) === true)) break;
      await nextFrame();
    }
  }
  for (const p of programs) if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link failed');
}

function texture(gl: WebGL2RenderingContext): WebGLTexture {
  const t = gl.createTexture();
  if (t === null) throw new Error('no texture');
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return t;
}

/** `night` is the page colour (0..1 per channel) the room fades into at the edges. Rejects to fall back (A4). */
export async function createDesk(
  canvas: HTMLCanvasElement,
  picture: ImageBitmap,
  night: readonly [number, number, number],
  ambient: number,
  stillWanted: () => boolean = () => true,
): Promise<Desk> {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: 'low-power' });
  if (gl === null) {
    picture.close();
    throw new Error('no webgl2');
  }
  let isLost = false;
  const onLost = (event: Event) => {
    event.preventDefault();
    isLost = true;
  };
  canvas.addEventListener('webglcontextlost', onLost);

  // Review fix: a build that stops halfway deletes what it made at once, and the decoded picture is let go when the
  // build ends either way (it has been uploaded by then, or is not wanted). Not by losing the context: a second build
  // on the same canvas (React's development double effect) shares it.
  const made: Array<() => void> = [];
  try {
    // 1. Both programs, while the GPU is idle.
    const bake = program(gl, DESK_RELIEF);
    const light = program(gl, DESK_LIGHT);
    made.push(() => gl.deleteProgram(bake), () => gl.deleteProgram(light));
    await linked(gl, [bake, light]);
    if (!stillWanted() || isLost) throw new Error('not wanted');

    const quad = gl.createBuffer();
    made.push(() => gl.deleteBuffer(quad));
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const vao = gl.createVertexArray();
    made.push(() => gl.deleteVertexArray(vao));
    gl.bindVertexArray(vao);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    // 2. The picture (already decoded), with its smaller sizes for the relief's wider samples.
    const width = picture.width;
    const height = picture.height;
    const colour = texture(gl);
    made.push(() => gl.deleteTexture(colour));
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    await nextFrame();
    if (!stillWanted() || isLost) throw new Error('not wanted');

    // 3. The relief, once, at half size (decision 1).
    const rw = Math.max(2, Math.round(width * RELIEF_SCALE));
    const rh = Math.max(2, Math.round(height * RELIEF_SCALE));
    const relief = texture(gl);
    made.push(() => gl.deleteTexture(relief));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, rw, rh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, relief, 0);
    gl.useProgram(bake);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, colour);
    gl.uniform1i(gl.getUniformLocation(bake, 'uTex'), 0);
    gl.uniform2f(gl.getUniformLocation(bake, 'uTexel'), 1 / rw, 1 / rh);
    gl.viewport(0, 0, rw, rh);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(frame);
    await nextFrame();
    if (!stillWanted() || isLost) throw new Error('not wanted');

    // 4. The light, every frame.
    gl.useProgram(light);
    const at = (name: string) => gl.getUniformLocation(light, name);
    const u = { light: at('uLight'), gain: at('uGain'), time: at('uTime') };
    gl.uniform1i(at('uTex'), 0);
    gl.uniform1i(at('uNrm'), 1);
    gl.uniform1f(at('uAspect'), width / height);
    gl.uniform1f(at('uAmbient'), ambient);
    gl.uniform3f(at('uNight'), night[0], night[1], night[2]);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, colour);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, relief);

    function resize() {
      const rect = canvas.getBoundingClientRect();
      let ratio = Math.min(globalThis.devicePixelRatio || 1, 2);
      if (rect.width * rect.height * ratio * ratio > MAX_PIXELS) ratio = Math.sqrt(MAX_PIXELS / Math.max(1, rect.width * rect.height));
      const w = Math.max(2, Math.round(rect.width * ratio));
      const h = Math.max(2, Math.round(rect.height * ratio));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    }
    resize();

    return {
      resize,
      draw(candle, gain, now) {
        if (isLost) return;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform3f(u.light, candle.x, candle.y, candle.z);
        gl.uniform1f(u.gain, gain);
        gl.uniform1f(u.time, now / 1000);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      },
      lost: () => isLost,
      destroy() {
        canvas.removeEventListener('webglcontextlost', onLost);
        gl.deleteTexture(colour);
        gl.deleteTexture(relief);
        gl.deleteProgram(bake);
        gl.deleteProgram(light);
        gl.deleteBuffer(quad);
        gl.deleteVertexArray(vao);
      },
    };
  } catch (error) {
    canvas.removeEventListener('webglcontextlost', onLost);
    for (const undo of made) undo();
    throw error;
  } finally {
    picture.close();
  }
}
