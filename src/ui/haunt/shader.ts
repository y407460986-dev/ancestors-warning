// The light on the GPU (kickoff/acceptance/11-haunting.md, R): one WebGL 1 program, lighting baked bytes exactly as
// shade.ts does, plus what only a moving picture needs: two pictures mixed (`uMix`), the head turning towards the
// candle, the oval mask with its darker rim, the eaten rim of silver pictures, and film grain that changes 12 times a
// second, and (Step 13 F1) the old plate's tone and the tarnish ring of a silver picture. All the shape work was done when baking: the program only reads the baked bytes, with one loop of 6 steps
// and one sampler line, and uses only plain arithmetic, `exp`, `sqrt` and `sin` (see R for what it must not use).

export const VERTEX = `
attribute vec2 aPosition;
varying vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

export const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform sampler2D uFrom, uTo;
uniform float uMix;
uniform float uAspect;
uniform float uScale;
uniform vec2 uCenter;
uniform vec2 uLight;
uniform float uLit;
uniform float uAmbient;
uniform float uOpen;
uniform vec2 uGaze;
uniform float uTone;
uniform float uDay;
uniform float uOval;
uniform float uRim;
uniform float uGrain;
uniform float uCeiling;
varying vec2 vUv;

vec4 baked(vec2 uv) {
  return mix(texture2D(uFrom, uv), texture2D(uTo, uv), uMix);
}

vec2 toFace(vec2 uv) {
  return vec2((uv.x - 0.5) * uAspect, uv.y - 0.5) * uScale + uCenter;
}

vec2 toUv(vec2 p) {
  vec2 q = (p - uCenter) / uScale;
  return vec2(q.x / uAspect + 0.5, q.y + 0.5);
}

void main() {
  vec2 uv = vUv;
  float h0 = baked(uv).b * 1.02;
  uv -= uGaze * (h0 - 0.25) * 0.34 / vec2(uAspect * uScale, uScale);
  vec4 t = baked(uv);
  vec2 n2 = t.rg * 2.0 - 1.0;
  vec3 N = vec3(n2, sqrt(max(0.02, 1.0 - dot(n2, n2))));
  float h = t.b * 1.02;
  float p = t.a;
  vec2 P = toFace(uv);

  vec3 L = vec3(uLight - P, 0.95 - h);
  float d = length(L);
  float fall = 1.0 / (1.0 + 0.34 * d * d);
  vec3 Ln = L / max(d, 0.000001);

  float s = 1.0;
  for (int k = 1; k <= 6; k++) {
    float along = 0.075 * float(k);
    float there = baked(toUv(P + Ln.xy * along)).b * 1.02;
    s = min(s, clamp(0.5 + 8.0 * (h + Ln.z * along - there), 0.0, 1.0));
  }

  float direct = uLit * max(dot(N, Ln), 0.0) * (0.1 + 0.9 * s) * fall * 1.75;
  float under = max(dot(N, vec3(0.0, -0.9216, 0.3871)), 0.0) * uAmbient + (0.5 + 0.5 * N.y) * uAmbient * 0.12;
  float light = direct + under;
  float lum = light * p;
  if (h < 0.004 && uTone < 1.5) {
    lum = uLit * fall * p * 1.1 + uDay * 0.34;
  }

  if (uOpen >= 0.0) {
    float side = P.x < 0.0 ? -1.0 : 1.0;
    vec2 e = P - vec2(side * 0.235, 0.112);
    float w = 1.0 - e.x * e.x / 0.0156;
    bool silver = uTone < 0.5;
    if (abs(e.x) <= 0.122) {
      if (uOpen < 0.05) {
        if (abs(e.x) < 0.11 && abs(e.y + 0.004) < 0.006 * w) {
          lum *= 0.35;
        }
      } else {
        float top = 0.052 * uOpen * w;
        float bottom = -0.038 * uOpen * w;
        if (e.y < top && e.y > bottom) {
          vec2 iris = e - uGaze * vec2(0.052, 0.03);
          float r = length(iris);
          float bright = clamp(uLit, 0.0, 1.0);
          float eye = 0.62 * light + 0.03;
          if (r < 0.05) {
            eye = silver ? 0.55 * light + 0.3 : 0.1 * light + 0.015;
            if (r > 0.042) {
              eye *= 0.6;
            }
          }
          float pupil = silver ? 0.015 - 0.004 * bright : 0.024 - 0.004 * bright;
          if (r < pupil) {
            eye = 0.01;
          }
          if (length(iris + vec2(0.016, -0.016)) < 0.007) {
            eye = silver ? 1.2 : max(eye, 0.9 * light + 0.05);
          }
          if (e.y > top - 0.008) {
            eye *= 0.2;
          }
          lum = eye;
        }
      }
    }
  }

  vec3 c;
  if (uTone > 1.5) {
    c = mix(vec3(0.02, 0.012, 0.006), vec3(1.0, 0.83, 0.58), 1.15 * lum);
  } else {
    float k = 1.0 - exp(-1.55 * lum);
    k = 0.07 + 0.86 * mix(k, sqrt(max(k, 0.0)), 0.5);
    c = uTone < 0.5
      ? mix(vec3(0.012, 0.016, 0.02), vec3(0.83, 0.92, 0.94), k)
      : mix(vec3(0.03, 0.016, 0.008), vec3(1.0, 0.84, 0.62), k);
  }

  if (uOval > 0.5) {
    float rr = length((vUv - 0.5) * 2.0);
    c *= 1.0 - 0.75 * smoothstep(0.78, 1.0, rr);
    if (uRim > 0.5) {
      c *= 1.0 - 0.85 * smoothstep(0.86, 1.0, rr + (t.a - 0.5) * 0.25);
    }
    if (uTone < 0.5) {
      float ring = smoothstep(0.72, 0.84, rr) * (1.0 - smoothstep(0.90, 0.98, rr));
      float band = clamp((rr - 0.72) / 0.26, 0.0, 1.0);
      vec3 tarnish = band < 0.5
        ? mix(vec3(0.28, 0.43, 0.75), vec3(0.69, 0.33, 0.6), band * 2.0)
        : mix(vec3(0.69, 0.33, 0.6), vec3(0.84, 0.63, 0.27), band * 2.0 - 1.0);
      c += tarnish * ring * 0.14;
    }
  }

  float grain = fract(sin(dot(gl_FragCoord.xy + vec2(uGrain, uGrain * 1.7), vec2(12.9898, 78.233))) * 43758.5453);
  c += (grain - 0.5) * 0.035;

  if (uCeiling < 0.999) {
    vec3 over = max(c - 0.7 * uCeiling, 0.0);
    c = min(c, vec3(0.7 * uCeiling)) + 0.3 * uCeiling * (1.0 - exp(-over / (0.3 * uCeiling)));
  }

  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}
`;
