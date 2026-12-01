// Step 13 A2: the two programs of the desk (GLSL ES 3.00, WebGL 2), ported from
// kickoff/acceptance/13-reading-room/prototype.html. RELIEF runs once, when the picture has loaded, into a texture:
// the surface normal (r, g), the ink (b) and the sheet (a, 0 on the desk around it). LIGHT runs every frame and only
// reads that texture and the picture: one candle low over the paper, its fall-off, a sheen on the ink, the flame's own
// glow, the room fading into the page colour at every edge, and film grain.

export const DESK_VERTEX = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const NOISE = `
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return s;
}`;

/** Once: the relief of the sheet. Ink and pressed type sink in, the paper cockles, a vertical and a horizontal fold. */
export const DESK_RELIEF = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uTex;
uniform vec2 uTexel;
${NOISE}
float inkAt(vec2 uv, float lod) { return 1.0 - smoothstep(0.22, 0.70, luma(textureLod(uTex, uv, lod).rgb)); }
float heightAt(vec2 uv) {
  float h = -0.10 * inkAt(uv, 1.0);
  h += 3.0 * fbm(uv * vec2(2.2, 2.4));
  h += 0.012 * vnoise(uv * 300.0);
  float fx = uv.x - 0.497;
  h += -0.40 * exp(-fx * fx / 0.000012) + 0.18 * exp(-fx * fx / 0.0004);
  float fy = uv.y - 0.497;
  h += -0.30 * exp(-fy * fy / 0.000012) + 0.12 * exp(-fy * fy / 0.0004);
  return h;
}
void main() {
  vec2 e = uTexel * 1.5;
  float hx = heightAt(vUv + vec2(e.x, 0.0)) - heightAt(vUv - vec2(e.x, 0.0));
  float hy = heightAt(vUv + vec2(0.0, e.y)) - heightAt(vUv - vec2(0.0, e.y));
  vec2 g = vec2(hx / (2.0 * e.x), hy / (2.0 * e.y)) * 0.0035;
  vec3 n = normalize(vec3(-g, 1.0));
  float sheet = smoothstep(0.16, 0.30, luma(textureLod(uTex, vUv, 5.0).rgb));
  n = normalize(mix(vec3(0.0, 0.0, 1.0), n, sheet));
  o = vec4(n.xy * 0.5 + 0.5, inkAt(vUv, 0.0), sheet);
}`;

/** Every frame: one candle, low over the paper. `uNight` is the page colour the room fades into. */
export const DESK_LIGHT = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uTex, uNrm;
uniform float uAspect, uGain, uAmbient, uTime;
uniform vec3 uLight;
uniform vec3 uNight;
const vec3 FLAME = vec3(1.0, 0.69, 0.40);
${NOISE}
void main() {
  vec2 uv = vUv;
  vec4 nt = texture(uNrm, vec2(uv.x, 1.0 - uv.y));
  vec2 nxy = nt.xy * 2.0 - 1.0;
  vec3 N = vec3(nxy, sqrt(max(0.0, 1.0 - dot(nxy, nxy))));
  float ink = nt.z, sheet = nt.w;
  vec3 base = texture(uTex, uv).rgb;
  vec3 aged = mix(vec3(0.075, 0.055, 0.045), vec3(0.95, 0.86, 0.70), smoothstep(0.05, 0.90, luma(base)));
  vec3 albedo = mix(aged, base * vec3(1.02, 0.95, 0.84), 0.28);
  float grain = vnoise(vec2(uv.x * 3.0, uv.y * 90.0)) * 0.6 + vnoise(vec2(uv.x * 9.0, uv.y * 260.0)) * 0.4;
  albedo = mix(vec3(0.060, 0.040, 0.030) * (0.75 + 0.5 * grain), albedo, sheet);

  vec3 P = vec3(uv.x * uAspect, uv.y, 0.0);
  vec3 Lv = vec3(uLight.x * uAspect, uLight.y, uLight.z) - P;
  float d = length(Lv);
  vec3 Ln = Lv / d;
  float diff = max(dot(N, Ln), 0.0);
  float att = 1.0 / (1.0 + 14.0 * d * d) * (1.0 - smoothstep(0.2, 1.2, d));
  vec3 H = normalize(Ln + vec3(0.0, 0.0, 1.0));
  float spec = pow(max(dot(N, H), 0.0), 36.0) * ink * 0.55 * sheet;
  vec3 col = albedo * (uAmbient * vec3(0.80, 0.86, 1.0) + FLAME * diff * att * uGain * 2.1) + FLAME * spec * att * uGain;

  vec2 fd = (uv - uLight.xy) * vec2(uAspect, 1.0);
  float f2 = dot(fd, fd);
  col += FLAME * uGain * (0.16 * exp(-f2 / 0.0012) + 0.5 * exp(-f2 / 0.00006));
  col = 1.0 - exp(-col * 1.25);
  vec2 q = vUv - 0.5;
  float r = length(q * vec2(1.0, 1.08));
  float edge = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
  float room = (1.0 - smoothstep(0.50, 0.80, r) * (1.0 - clamp(uAmbient * 2.2, 0.0, 0.7))) * smoothstep(0.0, 0.05, edge);
  col = mix(uNight, col, room);
  col += (hash(gl_FragCoord.xy + fract(uTime) * 91.0) - 0.5) * 0.022;
  o = vec4(col, 1.0);
}`;
