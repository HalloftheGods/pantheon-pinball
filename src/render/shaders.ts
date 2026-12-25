export const QUAD_VS = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const SURFACE_GLSL = `
uniform sampler2D uStaticColor, uStaticData, uDynColor, uDynData;

struct Spot { vec3 albedo; vec3 normal; vec3 here; float glowing; };

Spot readSpot(ivec2 p) {
  vec4 dc = texelFetch(uDynColor, p, 0);
  vec4 data = dc.a > 0.9 ? texelFetch(uDynData, p, 0) : texelFetch(uStaticData, p, 0);
  vec3 albedo = dc.a > 0.9 ? dc.rgb : mix(texelFetch(uStaticColor, p, 0).rgb, dc.rgb, dc.a);
  vec2 nxy = (data.rg * 255.0 - 128.0) / 127.0;
  Spot s;
  s.albedo = albedo * albedo;
  s.normal = normalize(vec3(nxy, sqrt(max(0.05, 1.0 - dot(nxy, nxy)))));
  s.here = vec3(vec2(p) + 0.5, data.b * 64.0 + 0.5);
  s.glowing = data.a;
  return s;
}`;

/** Moonlight, self-light and glow. Runs at table resolution, so light lands on whole pixels. */
export const SCENE_FS = `#version 300 es
precision highp float;
${SURFACE_GLSL}
uniform sampler2D uGlow;
uniform vec3 uAmbient;
out vec4 outColor;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  Spot s = readSpot(p);
  vec3 moon = normalize(vec3(-0.5, -0.6, 0.75));
  vec3 light = uAmbient + vec3(0.34, 0.42, 0.66) * max(0.0, dot(s.normal, moon)) * 1.15;
  vec3 glow = texelFetch(uGlow, p, 0).rgb;
  outColor = vec4(s.albedo * light + s.albedo * s.glowing * 2.6 + glow * glow * 2.4, 1.0);
}`;

/** One lamp, added over the square it can reach. */
export const LIGHT_FS = `#version 300 es
precision highp float;
${SURFACE_GLSL}
uniform vec4 uPos;
uniform vec4 uTint;
out vec4 outColor;

float shadow(vec3 from, vec3 to) {
  const int STEPS = 9;
  float lit = 1.0;
  for (int i = 1; i < STEPS; i++) {
    float t = float(i) / float(STEPS);
    vec3 p = mix(from, to, t * t);
    ivec2 at = ivec2(p.xy);
    float height = texelFetch(uDynColor, at, 0).a > 0.9 ? texelFetch(uDynData, at, 0).b : texelFetch(uStaticData, at, 0).b;
    if (height * 64.0 - p.z > 0.8) lit = min(lit, 0.18 + t * 0.5);
  }
  return lit;
}

void main() {
  Spot s = readSpot(ivec2(gl_FragCoord.xy));
  vec3 d = uPos.xyz - s.here;
  float dist = length(d);
  float fall = max(0.0, 1.0 - dist / uPos.w);
  if (fall <= 0.02) discard;
  vec3 l = d / dist;
  float strength = fall * fall;
  if (uTint.a > 0.5) strength *= shadow(s.here, uPos.xyz);
  float gloss = s.here.z > 1.4 ? 0.55 : 0.22;
  float shine = pow(max(0.0, dot(s.normal, normalize(l + vec3(0.0, 0.0, 1.0)))), 34.0) * gloss;
  outColor = vec4(uTint.rgb * strength * (s.albedo * max(0.0, dot(s.normal, l)) + shine * (0.25 + s.albedo)), 1.0);
}`;

export const BLOOM_DOWN_FS = `#version 300 es
precision highp float;
uniform sampler2D uSource;
uniform vec2 uTexel;
uniform float uThreshold;
out vec4 outColor;
void main() {
  vec2 uv = gl_FragCoord.xy * 2.0 * uTexel;
  vec3 c = vec3(0.0);
  for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) c += texture(uSource, uv + (vec2(x, y) * 2.0 - 1.0) * uTexel).rgb;
  c *= 0.25;
  float peak = max(c.r, max(c.g, c.b));
  c *= uThreshold > 0.0 ? smoothstep(uThreshold, uThreshold * 2.4, peak) : 1.0;
  outColor = vec4(c, 1.0);
}`;

export const BLOOM_UP_FS = `#version 300 es
precision highp float;
uniform sampler2D uSource;
uniform vec2 uTexel;
out vec4 outColor;
void main() {
  vec2 uv = gl_FragCoord.xy * 0.5 * uTexel;
  vec3 c = texture(uSource, uv).rgb * 4.0;
  for (int i = 0; i < 4; i++) {
    float s = i < 2 ? -1.0 : 1.0;
    float t = (i & 1) == 0 ? -1.0 : 1.0;
    c += texture(uSource, uv + vec2(s, 0.0) * uTexel * (t > 0.0 ? 1.0 : 0.0) * 1.5).rgb;
    c += texture(uSource, uv + vec2(0.0, s) * uTexel * (t > 0.0 ? 1.0 : 0.0) * 1.5).rgb;
    c += texture(uSource, uv + vec2(s, t) * uTexel).rgb;
  }
  outColor = vec4(c / 16.0, 1.0);
}`;

/** Scales up with crisp pixel edges, then adds smooth bloom, camera and colour at screen resolution. */
export const FINAL_FS = `#version 300 es
precision highp float;
uniform sampler2D uScene, uBloom;
uniform vec2 uScreen, uView, uShake, uFocus;
uniform float uScale, uZoom, uAberration, uBloomPower;
uniform vec3 uFlash;
out vec4 outColor;

vec3 crisp(vec2 p) {
  vec2 inside = fract(p);
  vec2 edge = clamp(inside * uScale, 0.0, 0.5) + clamp((inside - 1.0) * uScale + 0.5, 0.0, 0.5);
  return texture(uScene, (floor(p) + edge) / uView).rgb;
}

void main() {
  vec2 frag = vec2(gl_FragCoord.x, uScreen.y - gl_FragCoord.y);
  vec2 p = frag / uScale;
  p = uFocus + (p - uFocus) / uZoom + uShake;
  vec2 q = frag / uScreen - 0.5;
  vec2 split = q * uAberration;
  vec3 c = uAberration > 0.01 ? vec3(crisp(p + split).r, crisp(p).g, crisp(p - split).b) : crisp(p);
  c += texture(uBloom, p / uView).rgb * uBloomPower;
  c += uFlash;
  c *= 1.0 - dot(q, q) * 0.55;
  c = c * (1.0 + c * 0.12) / (1.0 + c * 0.42);
  outColor = vec4(sqrt(max(c, 0.0)), 1.0);
}`;
