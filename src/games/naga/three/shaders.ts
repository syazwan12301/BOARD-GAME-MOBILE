import { rigGlsl } from './rig.ts';

/**
 * GLSL ES 3.00. The paint is still watercolour: washes that pool, cool shade, pigment at the edges. The light on it is a film's:
 * a low warm key, a cool fill, a rim, and every open cave glowing out over its own floor.
 */

/** The light of the moment, sixteen colours or directions. See `days` in scene.ts for what each one is. */
const light = /* glsl */ `
uniform vec3 uDay[16];
#define KEYDIR uDay[0]
#define KEY uDay[1]
#define FILL uDay[2]
#define BOUNCE uDay[3]
#define RIM uDay[4]
#define FOG uDay[5]
#define TOP uDay[6]
#define MID uDay[7]
#define LOW uDay[8]
#define PEAK uDay[9]
#define RIDGE uDay[10]
#define POWER uDay[11]
#define SUN uDay[12]
#define MOON uDay[13]
#define SHAFT uDay[14]
#define GRADE uDay[15]
`;
/** Noise read from a small picture: one look instead of eight sums. `noise2` gives two that have nothing to do with each other. */
const lib = /* glsl */ `
uniform sampler2D uNoise;
vec2 noise2(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  vec4 t = textureLod(uNoise, (i.xy + vec2(37.0, 17.0) * i.z + f.xy + 0.5) / 256.0, 0.0);
  return mix(t.xz, t.yw, f.z);
}
float noise(vec3 p) { return noise2(p).x; }
float cloud(vec3 p) { return noise(p) * 0.6 + noise(p * 2.7 + 7.0) * 0.4; }
vec3 lin(vec3 c) { return c * c; }
`;
/** From light to screen: a film curve, a tint, darker corners. Alpha is 1 for matter and less for what shines; the bloom reads it. */
const finish = /* glsl */ `
uniform vec4 uFrame;                       // width, height, how dark the corners, 1 when there is bloom
vec3 film(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
float corners() { vec2 q = gl_FragCoord.xy / uFrame.xy - vec2(0.5, 0.54); return 1.0 - uFrame.z * smoothstep(0.30, 0.86, length(q * vec2(0.92, 1.0))); }
vec3 develop(vec3 c) { c = sqrt(film(c)); float l = dot(c, vec3(0.3, 0.59, 0.11)); return mix(vec3(l), c, 1.08) * mix(GRADE, vec3(1.0), smoothstep(0.0, 0.75, l)); }
float shine(float g) { return 1.0 - clamp(g, 0.0, 1.0) * uFrame.w; }
`;
/** Light on a surface at `p` on ledge `row`: what the caves and lanterns throw on it. */
const spill = /* glsl */ `
uniform vec4 uLit[3];                      // how bright every space shines, ledge by ledge
uniform float uTime;
vec3 tintOf(float r) { return r < 0.5 ? vec3(0.95, 0.17, 0.26) : r < 1.5 ? vec3(1.0, 0.52, 0.10) : vec3(0.42, 0.20, 0.95); }
float flicker(float k) { return 0.93 + 0.14 * noise(vec3(uTime * 1.7, k * 7.3, 0.5)); }
vec3 spill(vec3 p, vec3 N, float row) {
  float top = (2.0 - row) * 1.15, zc = -3.3 + row * 3.3, i0 = floor((p.x + 3.45) / 2.3), s = 0.0;
  vec4 lit = row < 0.5 ? uLit[0] : row < 1.5 ? uLit[1] : uLit[2];
  for (int j = 0; j < 2; j++) {
    float i = i0 + float(j); if (i < 0.0 || i > 3.0) continue;
    float a = i < 0.5 ? lit.x : i < 1.5 ? lit.y : i < 2.5 ? lit.z : lit.w;
    vec3 L = vec3(-3.45 + i * 2.3, top + 0.5, zc - 1.12) - p; float d = dot(L, L);
    s += a * flicker(i + row * 4.0) * (0.10 + 0.90 * clamp(dot(N, L) / sqrt(d) * 0.8 + 0.3, 0.0, 1.0)) / (0.16 + d * d * 0.55 + d * 0.35);
  }
  vec3 A = vec3(clamp(floor(p.x / 2.3 + 0.5), -1.0, 1.0) * 2.3, top + 0.66, zc - 0.55) - p; float e = dot(A, A);
  return tintOf(row) * s * POWER.x + vec3(1.0, 0.50, 0.16) * POWER.y * flicker(A.x + row) * (0.3 + 0.7 * clamp(dot(N, A) / sqrt(e) + 0.2, 0.0, 1.0)) / (0.10 + e * 2.4);
}
`;

const place = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec4 aPos;         // position / 16, occlusion
layout(location = 1) in vec4 aNor;         // normal, paint
layout(location = 2) in vec4 iPos;         // world position, scale
layout(location = 3) in vec4 iPose;        // yaw, how much of it is there, seed, how much it shines (or the sign on it)
layout(location = 4) in vec3 iBody;
layout(location = 5) in vec3 iBelly;
layout(location = 6) in vec3 iTrim;
layout(location = 7) in vec4 iAct;         // see rig.ts
layout(location = 8) in vec3 iFx;          // squash, flash, how far it has fallen apart
layout(location = 9) in vec4 aBone;
uniform mat4 uViewProj;
uniform highp float uKind;
uniform float uTime;
out vec3 vWorld, vNor, vObj, vBody, vBelly, vTrim, vFx;
out float vAo, vPaint;
flat out vec4 vPose;
flat out float vRow;
void hand() { vObj = aPos.xyz * 16.0; vAo = aPos.w; vPaint = aNor.w; vPose = iPose; vBody = iBody; vBelly = iBelly; vTrim = iTrim; vFx = iFx; vRow = iPos.z < -1.6 ? 0.0 : iPos.z < 1.7 ? 1.0 : 2.0; }
`;
export const figureVert = place + rigGlsl + /* glsl */ `
/** The middles of the six stones that seal a cave, in props.json. */
const vec3 LUMP[6] = vec3[6](vec3(-0.56, 0.20, 0.06), vec3(0.55, 0.22, 0.05), vec3(0.0, 0.17, 0.10), vec3(-0.44, 0.58, -0.05), vec3(0.45, 0.56, -0.05), vec3(0.02, 0.62, -0.02));
void main() {
  hand();
  vec3 p = vObj, n = aNor.xyz;
  if (uKind > 0.5) {                       // plants lean a little in the wind; the root stays
    float w = uKind > 1.5 ? -min(p.y, 0.0) : max(p.y, 0.0);
    p.xz += w * w * iAct.w * vec2(0.055, 0.03) * sin(uTime * vec2(1.1, 0.83) + iPos.x * 1.7 + iPos.z + p.y * 1.5);
  } else rig(p, n, aBone, iAct, uTime);
  if (iFx.z > 0.0) {                       // a heap coming apart: each boulder hops, falls and rolls on its own
    int k = int(clamp(aNor.w / 0.08, 0.0, 5.0)); vec3 m = LUMP[k]; float s = float(k), t = max(0.0, iFx.z * 1.12 - 0.03 * s), a = t * (3.0 + s) * (mod(s, 2.0) < 0.5 ? 1.0 : -1.0);
    vec3 q = p - m; q.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * q.xy; n.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * n.xy;
    vec3 out_ = vec3(m.x * 1.5 + 0.12 * sin(s * 4.0), 0.0, 0.55 + 0.35 * sin(s * 2.3)) * t; float y = m.y + 1.5 * t - 4.6 * t * t, floor_ = 0.12;
    if (aNor.w > 0.9) q *= 0.0;              // the light behind them goes out
    p = q * (1.0 - 0.75 * smoothstep(0.45, 1.0, t)) + m + out_; p.y += max(y, floor_ + 0.18 * abs(sin(t * 9.0)) * (1.0 - t)) - m.y;
  }
  p.y *= iFx.x; p.xz *= 2.0 - iFx.x;
  float c = cos(iPose.x), s = sin(iPose.x); mat2 R = mat2(c, s, -s, c);
  p.xz = R * p.xz; n.xz = R * n.xz;
  vWorld = p * iPos.w + iPos.xyz; vNor = n;
  gl_Position = uViewProj * vec4(vWorld, 1.0);
}`;
export const groundVert = place + /* glsl */ `
void main() { hand(); vWorld = vObj; vNor = aNor.xyz; gl_Position = uViewProj * vec4(vWorld, 1.0); }`;
/** Flat things: signs, shadows, rings, flames, water. */
export const flatVert = place + /* glsl */ `
uniform vec3 uRight, uUp;
void main() {
  hand(); vec3 p = vObj; float c = cos(iPose.x), s = sin(iPose.x);
  if (uKind > 8.5) vWorld = p;
  else if (uKind > 5.5 && uKind < 6.5) vWorld = iPos.xyz + (uRight * p.x * 0.62 + vec3(0.0, 1.0, 0.0) * (p.z + 0.46)) * iPos.w;
  else { p.x *= max(iFx.x, 0.01); p.xz = mat2(c, s, -s, c) * p.xz; vWorld = p * iPos.w + iPos.xyz; }
  vNor = aNor.xyz; gl_Position = uViewProj * vec4(vWorld, 1.0);
}`;
/** The whole screen in one triangle's worth of quad. */
export const screenVert = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec4 aPos;
out vec2 vUv;
void main() { vec2 q = aPos.xz * 32.1; vUv = q * 0.5 + 0.5; gl_Position = vec4(q, 0.99999, 1.0); }`;

const head = /* glsl */ `#version 300 es
precision highp float;
in vec3 vWorld, vNor, vObj, vBody, vBelly, vTrim, vFx;
in float vAo, vPaint;
flat in vec4 vPose;
flat in float vRow;
out vec4 outColor;
uniform vec3 uEye;
uniform highp float uKind;
`;

export const figureFrag = head + light + lib + finish + spill + /* glsl */ `
uniform float uStudio, uBeast;             // uBeast: 1 for a figure, 2 for the door of a sealed cave
/** A coat as a painter would mix it: bright pigments are brought down so that light still has somewhere to go. */
vec3 coat(vec3 c) { c = lin(c); float l = dot(c, vec3(0.3, 0.59, 0.11)); c = mix(vec3(l), c, 0.92); return c * max(0.5, 0.42 / (0.42 + 0.75 * max(l - 0.10, 0.0))) * vec3(1.0, 0.95, 1.0); }
                                           // 1 for a portrait: its own steady light, nothing thrown on it by the caves
void main() {
  // What arrives or leaves does so as paint: it soaks in from blots.
  float there = vPose.y; vec3 blot = vObj * 4.0 + vPose.z;
  float soak = cloud(blot) * 0.7 + 0.15 - there; if (there < 0.999 && soak > 0.0) discard;
  vec3 V = normalize(uEye - vWorld), N = normalize(vNor); if (dot(N, V) < 0.0) N = -N;
  vec3 at = vObj * 3.2 + vPose.z * 5.0, base; float w = vPaint, glow = 0.0, beast = step(0.5, uBeast) * step(uBeast, 1.5);
  vec2 b = noise2(at * 0.9), g = noise2(at * 2.6 + 3.0);
  float ao = clamp(vAo, 0.0, 1.0), k = dot(N, KEYDIR), face = max(dot(N, V), 0.0), eye = 0.0, gloss = 0.10, tight = 14.0;
  if (beast > 0.5) {
    // A figure. The coat is dark and full of colour along the back, paler towards the belly and the face.
    float hind = smoothstep(0.55, -0.65, vObj.z) * 0.6 + smoothstep(0.1, 0.95, N.y) * 0.4;
    vec3 body = coat(vBody), dark = body * (0.35 + 0.65 * body / max(max(body.r, body.g), max(body.b, 0.01))) * vec3(0.50, 0.44, 0.56), pale = lin(vBelly) * 0.80, trim = coat(vTrim);
    if (w < 0.56) {
      base = mix(mix(body * 1.06, dark, hind * 0.88), pale, smoothstep(0.05, 0.44, w));
      base = mix(base, dark, 0.34 * smoothstep(0.56, 0.72, noise(vObj * 4.2 + vPose.z * 9.0)) * smoothstep(0.16, 0.0, w)); // a few broad markings
      gloss = 0.16; tight = 9.0;
    }
    else if (w < 0.72) { base = mix(trim * 0.70, mix(trim, pale, 0.30), smoothstep(0.35, 1.25, vObj.y) * 0.7); gloss = 0.22; tight = 12.0; }
    else if (w < 0.775) { base = mix(vec3(0.42, 0.11, 0.015), vec3(1.0, 0.58, 0.10), smoothstep(0.35, -0.55, N.y)); if (vBody.r > 0.72 && vBody.b < 0.45) base = vBody.g > 0.5 ? mix(vec3(0.20, 0.045, 0.012), vec3(0.85, 0.36, 0.07), smoothstep(0.35, -0.55, N.y)) : mix(vec3(0.50, 0.17, 0.02), vec3(1.0, 0.78, 0.22), smoothstep(0.35, -0.55, N.y)); eye = 1.0; }
    else if (w < 0.81) { base = vec3(0.010, 0.007, 0.016); eye = 1.0; }
    else if (w < 0.835) { base = vec3(0.060, 0.014, 0.026); gloss = 0.0; }
    else if (w < 0.87) { base = vec3(0.62, 0.10, 0.13); gloss = 0.45; tight = 30.0; }
    else if (w < 0.92) { base = mix(vec3(0.40, 0.22, 0.12), vec3(0.92, 0.80, 0.58), smoothstep(0.15, 0.95, ao) * (0.75 + 0.25 * noise(vObj * vec3(4.0, 13.0, 4.0)))); gloss = 0.42; tight = 24.0; }
    else if (w < 0.97) { base = vec3(0.93, 0.89, 0.80); gloss = 0.25; tight = 20.0; }
    else { base = vec3(1.0, 0.62, 0.22); glow = 1.0; }
    base *= mix(0.94, 1.05, b.x);
  } else {
    if (w < 0.56) base = mix(vBody, vBelly, smoothstep(0.04, 0.42, w)); else if (w < 0.72) base = mix(vTrim, vBody, 0.18 * g.x); else if (w < 0.87) base = vec3(0.10, 0.075, 0.12); else base = vPose.w > 0.0 ? vBelly : vec3(0.99, 0.97, 0.93);
    if (uBeast > 1.5 && w < 0.56) base = mix(vBody, vBelly, 0.06 + 0.22 * b.x + 0.12 * fract(floor(w / 0.08) * 0.618)) * mix(0.80, 1.0, smoothstep(0.35, 0.65, noise(vObj * vec3(2.0, 7.0, 2.0))));
    base = lin(base); base *= mix(0.86, 1.10, b.x * 0.8 + g.x * 0.2);
  }
  float lit = smoothstep(-0.10, 0.62, k + (b.y - 0.5) * mix(0.18, 0.05, beast)) * mix(0.55, 1.0, ao);
  vec3 sky = mix(BOUNCE, FILL, clamp(N.y * 0.5 + 0.5, 0.0, 1.0)) * mix(0.35, 1.0, ao);
  // Warm where the key falls, violet where it does not.
  sky *= mix(vec3(1.0), mix(vec3(1.18, 0.92, 1.42), vec3(1.0), lit), beast); vec3 L = KEY * lit * mix(vec3(1.0), vec3(1.12, 1.02, 0.90), beast) + sky;
  // A thin warm band where light turns to shade, as skin and wax have.
  L += KEY * vec3(0.30, 0.07, 0.04) * smoothstep(0.0, 0.25, lit) * smoothstep(0.75, 0.25, lit);
  if (uStudio < 0.5) L += spill(vWorld, N, vRow) * mix(1.15, 0.85, beast);
  vec3 c = base * L * mix(0.86, 1.0, beast);
  c = mix(c, base * base * 0.10, 0.55 * pow(1.0 - face, 3.2) * (1.0 - eye) * (1.0 - lit));
  // The rim cuts it out of the ground: key colour from behind, and the cave's own colour from below.
  float edge = pow(1.0 - face, mix(2.6, 2.2, beast)) * (1.0 - eye), back = clamp(dot(N, normalize(vec3(0.62, 0.55, -0.62))) * 0.8 + 0.35, 0.0, 1.0);
  c += RIM * mix(1.1, 1.5, beast) * edge * back * (0.30 + base * 0.9) * mix(0.4, 1.0, ao);
  // Soft sheen on scales; a wet shine on eyes, one light from the key and a small one across from it.
  vec3 R = reflect(-V, N); float sp = pow(max(dot(R, KEYDIR), 0.0), tight);
  if (eye > 0.5) { c += vec3(1.5) * smoothstep(0.90, 0.95, dot(R, normalize(KEYDIR + vec3(0.0, 0.25, 0.35)))) + vec3(0.55, 0.60, 0.80) * smoothstep(0.93, 0.97, dot(R, normalize(vec3(-KEYDIR.x, -0.15, 0.9)))) + FILL * 0.35 * pow(1.0 - face, 2.0); }
  else c += KEY * sp * gloss * ao;
  if (beast > 0.5 && w > 0.97) { c = vec3(1.0, 0.56, 0.18) * 2.4 * flicker(vPose.z); glow = 0.9; }
  if (uBeast > 1.5 && w < 0.56) {
    // The door of a sealed cave: three claw marks that still glow in the cave's colour.
    vec2 q = vec2(vObj.x + vObj.y * 0.28 - 0.16, vObj.y - 0.42); float line = 9.0;
    for (int i = -1; i <= 1; i++) { float dx = q.x - float(i) * 0.17 - 0.05 * sin(q.y * 4.0), l = 0.25 - 0.05 * abs(float(i)); line = min(line, abs(dx) / (0.045 * sqrt(max(1.0 - q.y * q.y / (l * l), 0.0001)))); }
    float mark = smoothstep(1.15, 0.75, line) * smoothstep(0.15, 0.45, vNor.z), halo = smoothstep(4.5, 0.9, line) * smoothstep(0.15, 0.45, vNor.z);
    c = mix(c, tintOf(vRow) * (0.45 + 0.35 * POWER.y), mark); c += tintOf(vRow) * halo * 0.05; glow = max(glow, mark * 0.15);
  }
  if (vPose.w > 0.0) {
    float on = w > 0.87 ? min(vPose.w, 1.0) * 2.6 : max(0.0, vPose.w - 1.0) * (0.35 + 1.3 * smoothstep(0.05, 0.5, w)) * (0.55 + 0.45 * face);
    on *= flicker(vPose.z); c += lin(mix(vBody, vBelly, w > 0.87 ? 1.0 : 0.6)) * on * mix(0.55, 1.3, POWER.y); glow = min(1.0, on * 0.55);
  }
  c += (lin(vBelly) * 0.5 + vec3(0.5, 0.42, 0.3)) * vFx.y; glow = max(glow, vFx.y * 0.5);
  if (there < 0.999) { float line = smoothstep(-0.10, 0.0, soak); c = mix(c, vec3(1.6, 1.15, 0.6), line * 0.8); glow = max(glow, line * 0.7); }
  c = develop(c);
  if (uStudio < 0.5) c = mix(c, mix(FOG, RIDGE * 0.55, smoothstep(5.2, 7.0, vWorld.z) * 0.85), max(0.16 * smoothstep(1.5, -4.0, vWorld.z), 0.78 * smoothstep(0.3, 4.4, max(max(vWorld.z - 5.0, abs(vWorld.x) - 6.6), -4.9 - vWorld.z) + max(0.0, -0.4 - vWorld.y) * 0.3))) * corners();
  outColor = vec4(c, uStudio > 0.5 ? 1.0 : shine(glow));
}`;

export const groundFrag = head + light + lib + finish + spill + /* glsl */ `
void main() {
  vec3 p = vWorld, N = normalize(vNor), V = normalize(uEye - p); if (dot(N, V) < 0.0) N = -N;
  float land = step(0.5, uKind), row = p.z < -1.75 + 0.1 * (p.y > 2.4 ? 1.0 : 0.0) && p.y > 1.6 ? 0.0 : p.z < 1.55 && p.y > 0.55 ? 1.0 : 2.0;
  if (land > 0.5) row = p.z < -1.6 ? 0.0 : p.z < 1.7 ? 1.0 : 2.0;
  float top = (2.0 - row) * 1.15, zc = -3.3 + row * 3.3, h = p.y - top, flat_ = smoothstep(0.70, 0.92, N.y), ao = clamp(vAo, 0.0, 1.0), glow = 0.0, gone = 0.0;
  // Broad brush marks, then small ones, push the surface about so light catches on them.
  vec2 a = noise2(p * vec3(1.1, 0.8, 1.1)), b = noise2(p * vec3(3.1, 1.7, 3.1) + 9.0), g = noise2(p * vec3(8.0, 3.0, 8.0) + 4.0);
  vec3 tint = lin(row < 0.5 ? vec3(0.88, 0.32, 0.40) : row < 1.5 ? vec3(0.92, 0.62, 0.24) : vec3(0.56, 0.42, 0.86));
  vec3 bump = vec3(b.x + 0.3 * g.x - 0.65, 0.0, b.y + 0.3 * g.y - 0.65); N = normalize(N + bump * mix(0.62, 0.20, flat_));
  float pool = a.x * 0.62 + b.x * 0.33 + g.x * 0.05, wet = 0.0;
  // Rock: cold stone with the cave's pigment soaked into it, in slanting strokes.
  float strata = noise(vec3(p.x * 0.8 + p.y * 0.5, p.y * 5.0 + 0.6 * a.y, p.z * 0.8));
  vec3 rock = mix(vec3(0.085, 0.060, 0.105), vec3(0.22, 0.17, 0.23), pool); rock = mix(rock, tint * mix(0.14, 0.52, strata), 0.55);
  float vein = abs(noise(p * vec3(1.9, 0.7, 1.9) + 3.0) - 0.5) + 0.05 * g.y; rock *= 1.0 - 0.62 * smoothstep(0.05, 0.012, vein) * (1.0 - flat_);
  // Moss on top: deep green that keeps a little of the ledge's colour.
  vec3 green = mix(vec3(0.020, 0.075, 0.062), vec3(0.105, 0.20, 0.095), smoothstep(0.25, 0.85, pool)); green = mix(green, tint * 0.45, 0.16);
  green = mix(green, vec3(0.24, 0.33, 0.13), 0.16 * smoothstep(0.5, 0.95, g.x) * smoothstep(0.4, 0.7, a.y));
  vec3 c;
  if (land > 0.5) {
    c = mix(rock * mix(0.45, 0.25, a.y), green * 0.42, smoothstep(0.62, 0.86, N.y + (b.x - 0.5) * 0.4));
    float far = max(max(abs(p.x) - 6.4, p.z - 5.2), -5.0 - p.z);
    gone = smoothstep(0.2, 4.4, far + (a.x - 0.5) * 2.4 + max(0.0, -p.y - 0.8) * 0.55);
    if (gone > 0.985) discard;
  } else {
    vec3 floor_ = mix(vec3(dot(tint, vec3(0.33))), tint, 0.70) * mix(0.11, 0.26, pool); floor_ = mix(floor_, green, 0.34 * smoothstep(0.35, 0.85, a.y));
    c = mix(rock, floor_, flat_ * step(h, 0.35)); 
    float crown = smoothstep(0.42, 0.72, N.y + (b.x - 0.5) * 0.5 + 0.55 * smoothstep(1.0, 1.35, h + 0.5 * (a.x - 0.5))) * step(0.35, h); c = mix(c, green, crown);
    float u = p.x + 3.45 - clamp(floor((p.x + 3.45) / 2.3 + 0.5), 0.0, 3.0) * 2.3, i = floor((p.x + 3.45) / 2.3 + 0.5);
    vec4 lits = row < 0.5 ? uLit[0] : row < 1.5 ? uLit[1] : uLit[2]; float lit = i < 0.5 ? lits.x : i < 1.5 ? lits.y : i < 2.5 ? lits.z : lits.w; if (i < -0.5 || i > 3.5) lit = 0.0;
    float mouth = length(vec2(u / 0.93, (h - 0.3) / 0.83)) + 0.05 * (b.x - 0.5), in_ = smoothstep(1.0, 0.94, mouth) * step(zc - 1.67, p.z) * step(p.z, zc - 0.62) * step(0.03, h);
    float lip = smoothstep(0.075, 0.0, abs(mouth - 1.02)) * step(p.z, zc - 0.55) * step(0.05, h);
    c *= 1.0 - 0.75 * smoothstep(1.35, 0.98, mouth) * step(p.z, zc - 0.55) * step(0.05, h) * (1.0 - in_);
    if (in_ > 0.0) {
      // Inside: dark rock at the rim, and light welling up from deeper in.
      float deep = smoothstep(1.02, 0.12, length(vec2(u * 0.95, h - 0.34)) + 0.20 * (b.y - 0.5)), pulse_ = flicker(i + row * 4.0) * lit * POWER.x;
      vec3 hole = rock * 0.12 + tintOf(row) * (0.02 + 0.10 * deep); vec3 fire = mix(tintOf(row), vec3(1.0, 0.80, 0.50), 0.07 * deep * deep) * (0.10 + 0.70 * deep * deep) * (0.55 + 0.6 * strata) * smoothstep(0.98, 0.50, h) * pulse_;
      c = mix(c, hole, in_); glow = in_ * clamp(deep * pulse_ * 0.55 * smoothstep(0.98, 0.50, h), 0.0, 0.8); wet = in_; ao = mix(ao, 1.0, in_);
      c = c * (1.0 - in_) + in_ * hole + 0.0; vec3 e = fire * in_;
      c = develop(c * (KEY * 0.12 + FILL) * (1.0 - in_ * 0.4) + e + c * (1.0 - in_) * KEY * 0.4); c = mix(c, FOG, 0.10 * smoothstep(1.5, -4.0, p.z)) * corners();
      if (in_ > 0.6) { outColor = vec4(c, shine(glow)); return; }
      c = rock * 0.25;
    }
    if (flat_ > 0.5 && h < 0.3) {
      // The path along the front of the ledge, trodden pale, and a round clearing for every space.
      float way = abs(p.z - (zc + 1.02 + 0.06 * sin(p.x * 1.9 + row))) - 0.24 - 0.07 * (b.x - 0.3);
      vec3 sand = mix(tint, vec3(0.62, 0.50, 0.42), 0.45) * mix(0.30, 0.46, b.y);
      c = mix(c, sand, smoothstep(0.05, -0.05, way)); c *= 1.0 - 0.5 * smoothstep(0.05, 0.0, abs(way));
      float ring = length(vec2(u, (p.z - (zc - 0.28)) * 1.12)) - 0.93 + 0.09 * (b.y - 0.4);
      vec3 clear_ = mix(tint, vec3(0.66, 0.56, 0.50), 0.38) * mix(0.20, 0.36, b.x * 0.8 + g.y * 0.2);
      clear_ *= mix(0.55, 1.0, smoothstep(0.05, 0.5, lit)); c = mix(c, clear_, smoothstep(0.03, -0.06, ring) * 0.9); c *= 1.0 - 0.45 * smoothstep(0.06, 0.0, abs(ring));
      float brink = smoothstep(1.52, 1.78, p.z - zc + 0.25 * (b.x - 0.5)); c = mix(c, green * 1.2, brink);
      ao *= mix(0.42, 1.0, smoothstep(-1.0, -0.35, p.z - zc));  // the foot of the wall lies in shade
    } else if (h > 0.0) ao *= mix(0.45, 1.0, smoothstep(0.0, 0.85, h));
  }
  float k = dot(N, KEYDIR), face = max(dot(N, V), 0.0), lit = smoothstep(-0.08, 0.72, k + (a.y - 0.5) * 0.45) * mix(0.3, 1.0, ao);
  // Clouds go over: large soft patches where the key is weaker.
  lit *= mix(0.45, 1.0, smoothstep(0.30, 0.62, noise(vec3(p.x * 0.22 - uTime * 0.03, p.z * 0.30, 2.0)) + 0.12));
  if (land < 0.5 && row > 1.5) ao *= mix(1.0, 0.25, smoothstep(0.02, -0.12, p.y)); lit *= mix(0.25, 1.0, smoothstep(-0.35, 0.02, h));
  vec3 L = KEY * lit + mix(BOUNCE, FILL, clamp(N.y * 0.5 + 0.5, 0.0, 1.0)) * mix(0.25, 1.0, ao);
  if (land < 0.5) L += spill(p, N, row) * mix(0.6, 1.0, ao); 
  c *= L; c += RIM * pow(1.0 - face, 3.0) * 0.16 * ao * ao * (0.2 + c);
  c = develop(c); float haze = land > 0.5 ? 0.80 * smoothstep(0.0, 4.2, max(max(abs(p.x) - 6.4, p.z - 5.0), 0.0) + (a.x - 0.5)) : 0.0;
  c = mix(c, mix(FOG, RIDGE * 0.55, smoothstep(5.0, 7.0, p.z) * 0.85), max(haze, 0.17 * smoothstep(1.5, -4.0, p.z))) * corners();
  outColor = vec4(c, land > 0.5 ? 1.0 - gone : shine(glow));
}`;

export const flatFrag = head + light + lib + finish + spill + /* glsl */ `
uniform sampler2D uSigns;
void main() {
  float r = length(vObj.xz) * 2.0;
  if (uKind < 2.5) {                       // a sign: always easy to read, whatever the hour
    vec2 uv = vObj.xz + 0.5; vec4 s = texture(uSigns, vec2((vPose.w + clamp(uv.x, 0.01, 0.99)) / 8.0, uv.y));
    // Each lies on its own pale disc, so it is as clear at night as by day. What gives nothing yet is dimmer, never unreadable.
    float disc = smoothstep(0.50, 0.45, length(uv - 0.5)); vec3 ink = s.rgb / max(s.a, 0.001); float lum = dot(ink, vec3(0.3, 0.59, 0.11)); ink = max(mix(vec3(lum), ink, 1.25), 0.0) * mix(0.80, 0.95, smoothstep(0.4, 0.9, lum));
    outColor = vec4(mix(mix(vec3(0.80, 0.75, 0.80), vec3(1.0, 0.97, 0.88), smoothstep(0.65, 0.95, vPose.y)), ink, s.a), max(s.a, disc) * smoothstep(0.0, 0.5, vPose.y)); if (outColor.a < 0.02) discard; return;
  }
  if (uKind < 3.5) { float n = 0.12 * (noise(vWorld * 5.0) - 0.5); outColor = vec4(FOG * 0.05 + vec3(0.02, 0.008, 0.03), vPose.y * smoothstep(1.0, 0.12, r + n)); return; }
  if (uKind < 4.5) {                       // the ring round a space that may be chosen: a hand-drawn gilt line and a soft light inside
    float n = 0.03 * (noise(vec3(normalize(vObj.xz + 1e-4) * 3.0, 1.0)) - 0.5), band = smoothstep(0.045, 0.02, abs(r + n - 0.90)), thin = smoothstep(0.018, 0.006, abs(r + n - 0.80));
    float in_ = smoothstep(0.90, 0.3, r) * 0.10 + smoothstep(0.35, 0.0, abs(r - 0.90)) * 0.30 * step(r, 1.0);
    float al = max(max(band, thin * 0.7), in_) * vPose.y; outColor = vec4(mix(vBody, vBelly, band), al); return;
  }
  if (uKind < 6.5) {                       // fire, painted in three flat tongues
    vec2 q = vec2(vObj.x * 2.0, vObj.z + 0.5); float t = uTime * 1.6 + vPose.z, n = noise(vec3(q.x * 2.2, q.y * 2.6 - t, vPose.z)) - 0.5;
    float d = abs(q.x + n * 0.75 * q.y) / max(0.02, 0.62 * pow(1.0 - q.y, 0.85) * smoothstep(-0.06, 0.18, q.y)) + max(0.0, n) * 0.5;
    vec3 c = d < 0.42 ? vec3(1.0, 0.93, 0.62) : d < 0.72 ? vec3(1.0, 0.66, 0.20) : vec3(0.95, 0.32, 0.12);
    float al = smoothstep(1.0, 0.9, d); if (al < 0.02) discard; outColor = vec4(c, al * vPose.y); return;
  }
  if (uKind < 7.5) {                       // the pool, lit from below
    float t = uTime * 0.35, n = noise(vec3(vWorld.xz * 3.0, t)), m = noise(vec3(vWorld.xz * 7.0 + n, t * 1.6)); float shore = smoothstep(1.0, 0.86, r + 0.16 * (n - 0.5)); if (shore < 0.02) discard;
    vec3 c = mix(vec3(0.03, 0.22, 0.28), vec3(0.20, 0.78, 0.76), smoothstep(1.0, 0.1, r) * 0.7); c = mix(c, vec3(0.85, 1.0, 0.95), smoothstep(0.045, 0.01, abs(m - 0.52)) * 0.6 + smoothstep(0.80, 0.93, r + 0.16 * (n - 0.5)) * 0.5);
    outColor = vec4(c * corners() * mix(0.85, 1.0, POWER.z), shore); return;
  }
  // The fall. Paint runs across it, occlusion along it.
  float v = vAo * 10.0, u = vPaint * 2.0 - 1.0, steep = 1.0 - smoothstep(0.35, 0.8, abs(normalize(vNor).y)), t = uTime * mix(0.7, 2.2, steep);
  float n = noise(vec3(u * 5.0, v * mix(2.2, 0.9, steep) - t, 0.3)), m = noise(vec3(u * 11.0, v * 1.6 - t * 1.4, 5.0)), side = 1.0 - smoothstep(0.62, 0.98, abs(u) + 0.35 * (n - 0.5));
  if (side < 0.03) discard;
  vec3 c = mix(vec3(0.05, 0.34, 0.42), vec3(0.35, 0.82, 0.82), n); c = mix(c, vec3(0.92, 1.0, 0.98), smoothstep(0.52, 0.7, m) * mix(0.35, 0.8, steep) + 0.4 * smoothstep(0.5, 0.9, abs(u)));
  outColor = vec4(mix(c * (0.45 + 0.55 * sqrt(film(KEY + FILL * 2.0))), c, 0.35) * corners(), side * 0.94);
}`;

/** The world behind the hill: a painted cloth of sky, cloud, ranges and mist. `uFar`: width over height, turn, where the hill's top is, tilt. */
export const skyFrag = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform vec4 uFar; uniform float uTime;
` + light + lib + finish + /* glsl */ `
float crest(float x, float k) { float a = 1.0 - abs(2.0 * noise(vec3(x, k * 3.1, 0.5)) - 1.0), b = 1.0 - abs(2.0 * noise(vec3(x * 2.3 + 4.0, k * 3.1, 2.5)) - 1.0); return a * a * 0.58 + b * 0.24 + (1.0 - abs(2.0 * noise(vec3(x * 5.3, k, 4.5)) - 1.0)) * 0.11 + noise(vec3(x * 14.0, k, 6.5)) * 0.07; }
void main() {
  float asp = uFar.x, fit = 0.36 / clamp((1.0 - uFar.z) / asp, 0.085, 0.36), side = (vUv.x - 0.5) * min(asp, 1.4) * sqrt(fit), x = side + uFar.y, y = (vUv.y - uFar.z) / asp * fit + uFar.w; // shares of the width, squeezed when little sky shows
  float up = clamp(y / 0.42 + 0.06, 0.0, 1.0);
  vec3 c = up < 0.42 ? mix(LOW, MID, up / 0.42) : mix(MID, TOP, smoothstep(0.42, 1.0, up));
  vec2 q = vec2(side, y), sd = q - SUN.xy, md = q - MOON.xy;
  float sr = length(sd); c += SHAFT * (0.55 * exp(-sr * 5.0) + 0.9 * smoothstep(0.046, 0.041, sr)) * SUN.z;
  // Stars, in two sizes. Only where there is night.
  if (POWER.z > 0.02) { for (int i = 0; i < 2; i++) { float s = i == 0 ? 34.0 : 17.0; vec2 g = vec2(x, y) * s, id = floor(g); vec4 h = textureLod(uNoise, (id * 7.0 + float(i) * 31.0 + 0.5) / 256.0, 0.0); float d = length(fract(g) - 0.25 - h.xy * 0.5); c += vec3(0.92, 0.9, 1.0) * POWER.z * step(0.62, h.z) * smoothstep(i == 0 ? 0.10 : 0.075, 0.0, d) * (0.45 + 0.55 * noise(vec3(id, uTime * 0.6))) * smoothstep(0.05, 0.4, up); } }
  float mr = length(md); if (MOON.z > 0.01) { float disc = smoothstep(0.050, 0.047, mr), pit = noise(vec3(md * 34.0, 1.0)); c += vec3(0.42, 0.46, 0.75) * exp(-mr * 7.5) * 0.55 * MOON.z; c = mix(c, vec3(0.98, 0.95, 0.86) * (0.72 + 0.26 * smoothstep(0.3, 0.6, pit)), disc * MOON.z); }
  // Clouds in long strokes, bright on the side of the light.
  float drift = uTime * 0.004; vec3 cp = vec3(x * 2.1 + drift, y * 6.5, 1.0); vec2 w = noise2(cp); float cl = noise(cp + vec3(w * 1.3, 0.0)) * 0.6 + noise(vec3(x * 6.0 + drift * 2.0, y * 15.0, 3.0) + w.xyx) * 0.4, cl2 = noise(cp + vec3(w * 1.3 + vec2(0.16, -0.30), 0.0)) * 0.6 + 0.2;
  float body = smoothstep(0.46, 0.66, cl) * smoothstep(0.02, 0.16, y) * smoothstep(1.4, 0.6, up); c = mix(c, mix(mix(MID, LOW, 0.55), min(LOW * 1.12 + SHAFT * 0.25, vec3(1.0)), smoothstep(-0.10, 0.14, cl - cl2)), body * 0.62);
  float glow = SUN.z * smoothstep(0.050, 0.03, sr) * 0.4 + MOON.z * smoothstep(0.052, 0.04, mr) * 0.22;
  for (int i = 0; i < 4; i++) {
    float k = float(i), xx = x * (2.3 + k * 0.5) + k * 5.7 + uFar.y * k * 0.35, h0 = crest(xx, k), line = 0.165 - 0.045 * k + (h0 - 0.35) * (0.26 - 0.03 * k), under = line - y;
    float on = smoothstep(-0.0012, 0.0022, under); if (on <= 0.0) continue;
    vec3 hue = mix(PEAK, RIDGE, k / 3.0); vec2 f = noise2(vec3(xx * 9.0 + y * 21.0, y * 5.0, k)), f2 = noise2(vec3(xx * 9.0 - y * 21.0, y * 5.0, k + 3.0)), f3 = noise2(vec3(xx * 30.0 + y * 40.0, y * 34.0, k + 9.0));
    // Light comes from the left. Spurs run down from the crest both ways; the side that faces it catches it, broken up by dry strokes.
    float e = 0.05, slope = (crest(xx + e, k) - crest(xx - e, k)) / e * 0.10 + (f.x - f2.x) * 0.9 + (f3.x - 0.5) * 0.45, sun = smoothstep(0.0, 0.16, slope) * (0.7 + 0.3 * f3.y);
    vec3 m = mix(hue * 0.72, mix(hue, LOW, 0.38) * 1.10 + SHAFT * 0.10, sun); m = mix(m, mix(m, vec3(1.0, 0.98, 0.98), 0.55), smoothstep(0.045, 0.0, under + (f3.y - 0.5) * 0.05) * sun * (1.0 - k * 0.3));
    if (k > 1.5) { float tree = noise(vec3(xx * 46.0, k, 1.0)) * 0.014; m = mix(m, hue * 0.55, smoothstep(0.016, 0.0, under - tree) * 0.7); }
    m = mix(m, mix(FOG, LOW, 0.4), smoothstep(0.02, 0.17 - 0.015 * k, under + (w.x - 0.5) * 0.08) * (0.92 - 0.1 * k)); // mist lies in the valleys
    c = mix(c, m, on); glow *= 1.0 - on;
  }
  // Down past the foot of the hill there is only depth and slow mist.
  float down = smoothstep(0.02, -0.75, y); vec2 r = noise2(vec3(x * 2.4 + uTime * 0.008, y * 5.0, 7.0)); vec3 deep = mix(FOG, RIDGE * 0.42, smoothstep(0.1, 1.0, down)); c = mix(c, mix(deep, FOG, 0.55 * smoothstep(0.45, 0.8, r.x * 0.7 + r.y * 0.3) * (1.0 - 0.5 * down)), smoothstep(0.03, -0.12, y));
  c *= 0.975 + 0.05 * noise(vec3(gl_FragCoord.xy * 0.31, 0.0));
  outColor = vec4(c * mix(GRADE, vec3(1.0), 0.6) * corners(), shine(glow));
}`;

/** Air in front of the hill: shafts of light from the upper left and mist at its foot. `uAir`: where the foot is on screen, how much air there is, width over height. */
export const airFrag = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform vec3 uAir; uniform float uTime;
` + light + lib + finish + /* glsl */ `
/** One big leaf from o along the angle a: x is how much of it covers here, y how near its lit edge. */
vec2 leaf(vec2 p, vec2 o, float a, float l, float w, float soft) {
  p -= o; float c = cos(a), s = sin(a); p = vec2(c * p.x + s * p.y, -s * p.x + c * p.y); float t = p.x / l; p.y -= 0.16 * l * t * t * sign(c);
  float half_ = w * sin(3.1416 * clamp(pow(max(t, 0.0), 0.8), 0.0, 1.0)), d = abs(p.y) - half_; float in_ = smoothstep(soft, -soft, d) * smoothstep(0.0, 0.06, t) * smoothstep(1.0, 0.92, t);
  return vec2(in_, in_ * smoothstep(-0.35 * half_, 0.0, p.y * sign(c)) * 0.8 + in_ * 0.35 * smoothstep(soft * 1.6, 0.0, abs(p.y)));
}
void main() {
  vec2 q = vec2((vUv.x + 0.30) * uAir.z, 1.32 - vUv.y); float a = atan(q.x, q.y), far = length(q);
  float ray = noise(vec3(a * 11.0 + uTime * 0.03, 0.5, uTime * 0.05)) * 0.6 + noise(vec3(a * 27.0 - uTime * 0.04, 3.5, uTime * 0.04)) * 0.4;
  vec3 c = SHAFT * smoothstep(0.44, 0.82, ray) * smoothstep(1.7, 0.35, far) * 0.34 * uAir.y;
  float low = smoothstep(uAir.x + 0.015, uAir.x - 0.20, vUv.y), n = noise(vec3(vUv.x * 3.0 * uAir.z + uTime * 0.02, vUv.y * 7.0, uTime * 0.03)); float mist = low * smoothstep(0.2, 0.75, n + low * 0.35) * 0.50;
  vec4 o = vec4(c + mix(FOG, LOW, 0.25) * mist * corners(), mist);
  // When the picture is tall there is room below the hill: far lights in the mist, then leaves and rock close to the eye, out of focus.
  float room = smoothstep(0.10, 0.24, uAir.x);
  if (room > 0.0 && vUv.y < uAir.x) {
    float u = vUv.y / uAir.x, tall = uAir.x / uAir.z; vec2 p = vec2(vUv.x, u * tall); // in shares of the width
    for (int i = 0; i < 9; i++) { float k = float(i); vec2 at = vec2(fract(k * 0.618 + 0.13) * 0.84 + 0.08, tall * (0.22 + 0.55 * fract(k * 0.382 + 0.2))) + 0.010 * vec2(sin(uTime * 0.21 + k * 2.0), cos(uTime * 0.17 + k * 3.0)); float r = 0.006 + 0.014 * fract(k * 0.731), d = length(p - at); vec3 hue = i % 3 == 0 ? vec3(1.0, 0.62, 0.25) : i % 3 == 1 ? vec3(0.45, 0.85, 0.80) : vec3(0.75, 0.50, 1.0); o.rgb += hue * (smoothstep(r, r * 0.7, d) * 0.22 + 0.10 * exp(-d * d / (r * r * 7.0))) * room * (0.7 + 0.5 * POWER.y); }
    vec3 near = RIDGE * RIDGE * 0.55 + vec3(0.012, 0.010, 0.022), rim = mix(LOW, RIDGE, 0.50) * 0.42;
    // A lit hollow far down, and soft grass along the very edge.
    vec2 h_ = (p - vec2(0.52, tall * 0.34)) / vec2(0.42, tall * 0.30); float hollow = exp(-dot(h_, h_) * 1.6) * (0.55 + 0.45 * noise(vec3(p * vec2(5.0, 16.0), uTime * 0.05))); o.rgb += (mix(FOG, LOW, 0.55) * 0.30 + vec3(0.10, 0.16, 0.15) * POWER.y) * hollow * room; o.a = mix(o.a, 1.0, hollow * 0.25 * room);
    float blades = (0.035 + 0.050 * noise(vec3(p.x * 9.0, 4.0, 0.0)) + 0.040 * pow(noise(vec3(p.x * 46.0 + 0.6 * sin(uTime * 0.4 + p.x * 6.0), 1.0, 0.0)), 2.0)) * min(1.0, tall * 3.0); o = mix(o, vec4(near + rim * 0.45 * smoothstep(0.0, blades, p.y), 1.0), smoothstep(0.012, -0.012, p.y - blades) * room);
    for (int e = 0; e < 2; e++) {
      vec2 m = vec2(e == 0 ? p.x : 1.0 - p.x, p.y); float s = e == 0 ? 0.0 : 0.13; vec2 l = vec2(0.0);
      float rock = m.x * 1.15 + 0.035 * sin(m.x * 23.0 + s * 40.0), top = 0.17 - s * 0.35 - rock * rock * 3.1 + 0.018 * noise(vec3(m * 14.0, 2.0 + s)), stone_ = smoothstep(-0.010, 0.010, top * min(1.0, tall * 3.2) - m.y);
      o = mix(o, vec4(near * 1.2 + rim * 0.5 * smoothstep(0.045, 0.0, top * min(1.0, tall * 3.2) - m.y), 1.0), stone_ * room);
      for (int i = 0; i < 5; i++) { float k = float(i), sway = 0.02 * sin(uTime * 0.5 + k + s * 9.0); l = leaf(m, vec2(-0.05 + 0.030 * k, -0.03), 1.50 - 0.27 * k + s + sway, (0.40 - 0.035 * k - s * 0.5) * min(1.0, tall * 2.6), 0.034 + 0.004 * k, 0.007 + 0.0025 * k); o = mix(o, vec4(near + rim * l.y, 1.0), l.x * room); }
    }
  }
  outColor = o;
}`;
