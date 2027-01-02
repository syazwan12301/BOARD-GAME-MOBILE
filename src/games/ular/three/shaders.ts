/** GLSL ES 3.00. Everything on this table is cloth, felt or painted wood. Colours are authored in sRGB and lit squared. */
const common = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
const vec3 SUN = vec3(-0.42, 0.80, 0.43);
vec3 lin(vec3 c) { return c * c; }
vec3 finish(vec3 c) { c = c / (1.0 + max(max(c.r, max(c.g, c.b)) - 0.92, 0.0)); return sqrt(max(c, 0.0)); }
vec3 light(vec3 n) { float l = clamp((dot(normalize(n), normalize(SUN)) + 0.4) / 1.4, 0.0, 1.0); return mix(vec3(0.44, 0.42, 0.47), vec3(0.64, 0.64, 0.66), n.y * 0.5 + 0.5) + vec3(0.56, 0.52, 0.44) * l; }
float hash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
`;
const falling = /* glsl */ `
uniform vec4 uBlobs[6];        // xz, radius, strength: whatever moves
float shadow(vec2 p) {
  float s = 1.0;
  for (int i = 0; i < 6; i++) { vec4 b = uBlobs[i]; s *= 1.0 - 0.42 * b.w * smoothstep(b.z * 1.35, b.z * 0.35, length(p - b.xy - vec2(0.10, -0.07) * b.z * 2.0)); }
  return s;
}
`;
export const plainVert = /* glsl */ `${common}
layout(location = 0) in vec3 aPos; layout(location = 1) in vec3 aNor; layout(location = 2) in vec2 aUv;
uniform mat4 uViewProj, uModel;
uniform vec2 uBulge;           // along, how much
out vec3 vWorld, vNor, vObj; out vec2 vUv;
void main() {
  float d = aUv.x - uBulge.x; vec3 p = aPos + aNor * uBulge.y * exp(-d * d * 14.0);
  vObj = aPos; vUv = aUv; vec4 w = uModel * vec4(p, 1.0);
  vWorld = w.xyz; vNor = normalize(mat3(uModel) * aNor); gl_Position = uViewProj * w;
}`;
export const quiltFrag = /* glsl */ `${common}${falling}
in vec3 vWorld, vNor, vObj; in vec2 vUv; out vec4 o;
uniform sampler2D uShade, uDigits, uPlan;
uniform vec3 uCloth[5]; uniform vec3 uBg, uThread; uniform float uTable; uniform vec4 uMark;
float dashes(float along, float off) { return smoothstep(0.018, 0.008, abs(off)) * smoothstep(0.62, 0.5, abs(fract(along * 9.0) - 0.5) * 2.0); }
float digit(vec2 p, float n) { // p: 0..1 across the glyph, v down
  vec2 q = clamp(p, 0.0, 1.0); vec2 uv = vec2((n + q.x) / 10.0, q.y);
  return textureLod(uDigits, uv, clamp(log2(max(length(dFdx(p)), length(dFdy(p))) * 60.0) - 0.5, 0.0, 4.0)).r * step(0.0, p.x) * step(p.x, 1.0) * step(0.0, p.y) * step(p.y, 1.0);
}
void main() {
  float fell = texture(uShade, vWorld.xz / 12.0 + 0.5).r, move = shadow(vWorld.xz);
  if (uTable > 0.5) {
    vec2 q = abs(vWorld.xz - vec2(0.10, -0.05)) - 4.9; float d = length(max(q, 0.0)) - 0.46;
    o = vec4(finish(uBg * mix(0.60, 1.0, smoothstep(-0.25, 0.42, d)) * mix(vec3(0.86, 0.80, 0.86), vec3(1.0), move) * mix(0.9, 1.0, move)), 1.0); return;
  }
  vec3 n = normalize(vNor), c; vec2 p = vUv;
  float weave = noise(vec3(p.x * 46.0, p.y * 120.0, 1.0)) * 0.5 + noise(vec3(p.x * 120.0, p.y * 46.0, 2.0)) * 0.5;
  if (max(abs(p.x), abs(p.y)) >= 5.0) { // the binding
    c = uThread * mix(0.92, 1.06, step(0.5, fract((p.x + p.y) * 2.5)));
    if (max(abs(p.x), abs(p.y)) < 6.0) c = mix(c, vec3(1.0, 0.93, 0.85), 0.9 * max(dashes(p.x, abs(p.y) - 5.09) * step(abs(p.x), 5.1), dashes(p.y, abs(p.x) - 5.09) * step(abs(p.y), 5.1)));
    fell = 0.0;
  } else {
    vec2 id = floor(p), f = p - id - 0.5; vec4 plan = texelFetch(uPlan, ivec2(id + 5.0), 0) * 255.0;
    int a = int(plan.x + 0.5), kind = int(plan.y + 0.5), corner = int(plan.z + 0.5); float num = floor(plan.w + 0.5);
    vec3 base = uCloth[a], deep = base * base * vec3(0.96, 0.92, 0.92);
    c = base; float soft = 0.02;
    if (kind == 1) { vec2 g = fract(f * 4.0 + 0.5) - 0.5; c = mix(c, deep, 0.62 * smoothstep(0.20 + soft * 3.0, 0.20, length(g))); }
    if (kind == 2) { vec2 g = smoothstep(vec2(0.22), vec2(0.28), abs(fract(f * 3.0) - 0.5)); c = mix(c, deep, 0.26 * (g.x + g.y)); }
    if (kind == 3) c = mix(c, deep, 0.42 * smoothstep(0.20, 0.27, abs(fract((f.x + f.y) * 3.0) - 0.5)));
    if (kind == 4) { c = lin(vec3(1.0, 0.83, 0.30)); float r = length(f), w = atan(f.y, f.x); c = mix(c, lin(vec3(1.0, 0.93, 0.62)), smoothstep(0.02, -0.02, r - 0.36 - 0.07 * cos(w * 8.0))); }
    float edge = max(abs(f.x), abs(f.y));
    float st = max(dashes(f.x, abs(f.y) - 0.425) * step(abs(f.x), 0.43), dashes(f.y, abs(f.x) - 0.425) * step(abs(f.y), 0.43));
    c = mix(c, vec3(1.0), 0.75 * st);
    c *= mix(0.62, 1.0, smoothstep(0.5, 0.455, edge));
    // Its number, in whichever corner nothing lies on.
    float tens = floor(num / 10.0), two = step(10.0, num), three = step(100.0, num), h = 0.29, w = h * 0.80, gap = w * 0.84, wide = w + gap * (two + three);
    vec2 at = vec2((corner & 1) == 1 ? 0.385 - wide : -0.385, (corner & 2) == 2 ? 0.385 - h : -0.385); if (three > 0.5) at = vec2(-wide * 0.5, -0.40);
    vec2 g = vec2((f.x - at.x) / w, (f.y - at.y) / h); float step1 = gap / w;
    float ink = three > 0.5 ? max(max(digit(g, 1.0), digit(g - vec2(step1, 0.0), 0.0)), digit(g - vec2(step1 * 2.0, 0.0), 0.0))
      : two > 0.5 ? max(digit(g, tens), digit(g - vec2(step1, 0.0), num - tens * 10.0)) : digit(g, num);
    c = mix(c, vec3(0.004, 0.085, 0.060), ink * 0.94);
    float here = length(p - uMark.xy); c = mix(c, vec3(1.0), uMark.w * 0.65 * smoothstep(0.035, 0.015, abs(here - 0.43)));
  }
  c *= light(n) * mix(0.90, 1.05, weave);
  float s = mix(1.0, 0.50, fell) * move;
  o = vec4(finish(c * mix(vec3(0.95, 0.86, 0.93), vec3(1.0), s) * s), 1.0);
}`;
/** Stuffed snakes, painted ladders, button eyes, felt tongues, the die and scraps of cloth. */
export const thingFrag = /* glsl */ `${common}${falling}
in vec3 vWorld, vNor, vObj; in vec2 vUv; out vec4 o;
uniform int uKind, uPrint; uniform vec3 uA, uB, uEye; uniform float uAwake, uLong;
float pip(vec2 p, vec2 c, float r) { return smoothstep(0.03, -0.03, length(p - c) - r); }
void main() {
  vec3 n = normalize(vNor), V = normalize(uEye - vWorld), c = uA; float shine = 0.0, rim = pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 3.0);
  if (uKind == 0) { // snake: the print runs along its back
    float s = vUv.x, a = vUv.y, side = cos(a), top = sin(a), body = smoothstep(0.62, 0.72, s), m = 0.0;
    float back = (1.5707963 - abs(mod(a + 1.5707963, 6.2831853) - 3.1415927)) ; // 0 on the flanks, high on the spine
    if (uPrint == 0) m = smoothstep(0.06, 0.02, abs(fract(s * 2.4) - 0.5) - 0.22);
    if (uPrint == 1) { vec2 g = vec2(fract(s * 2.2) - 0.5, (a - 1.5707963) * 0.36); m = smoothstep(0.24, 0.20, length(g)); }
    if (uPrint == 2) m = smoothstep(0.05, -0.05, abs(top * 0.0 + (a - 1.5707963) * 0.32) - 0.05 - 0.22 * abs(fract(s * 1.5) - 0.5) * 2.0);
    if (uPrint == 3) { float u = (a - 1.5707963) * 0.40, v = fract(s * 1.7) - 0.5; m = smoothstep(0.03, -0.03, abs(u) + abs(v) - 0.34); m -= 0.999 * smoothstep(0.03, -0.03, abs(u) + abs(v) - 0.15); }
    if (uPrint == 4) m = smoothstep(0.04, -0.04, abs(fract(s * 2.0 + a * 0.159155 * 1.0) - 0.5) - 0.20);
    c = mix(uA, uB, clamp(m, 0.0, 1.0) * body * smoothstep(0.1, 0.5, uLong - s));
    // A seam down each flank, blush on the cheeks.
    float seam = smoothstep(0.05, 0.02, abs(top + 0.18)) * smoothstep(0.55, 0.4, abs(fract(s * 8.0) - 0.5) * 2.0);
    c = mix(c, vec3(1.0), 0.6 * seam * body);
    c = mix(c, lin(vec3(1.0, 0.62, 0.60)), 0.75 * smoothstep(0.085, 0.045, length(vec2(s - 0.27, (abs(side) - 0.86) * 0.3))) * step(0.2, top));
    c = mix(c, uA * 0.18, smoothstep(0.016, 0.006, abs(s - 0.075 - 0.02 * abs(side))) * step(0.15, top) * smoothstep(0.8, 0.6, abs(side)));
    c *= mix(0.90, 1.05, noise(vec3(s * 60.0, a * 22.0, 3.0))) * mix(0.55, 1.0, smoothstep(-0.9, 0.1, top));
  } else if (uKind == 1) { // ladder: candy-wound rails, pale rungs
    bool rung = vUv.x > 50.0; float s = rung ? vUv.x - 100.0 : vUv.x;
    c = rung ? uB : mix(uA, uB, smoothstep(0.03, -0.03, abs(fract(s * 2.2 + vUv.y * 0.159155) - 0.5) - 0.13)); shine = 0.25;
  } else if (uKind == 2) { // eye: a stitched lid that opens
    vec3 q = normalize(vObj); float lid = mix(1.1, -0.15, uAwake); // q.y is up, q.x is towards the nose
    c = vec3(0.98); c = mix(c, vec3(0.012, 0.010, 0.014), smoothstep(0.62, 0.66, dot(q, normalize(vec3(0.42, 0.9, 0.0)))));
    c = mix(c, uA * 0.82, smoothstep(0.04, -0.04, q.x - lid)); shine = 0.9;
    if (uAwake < 0.5) c = mix(c, uA * 0.15, smoothstep(0.10, 0.05, abs(q.x - 0.45)) * step(0.0, q.y));
    if (uAwake > 0.5) c = mix(c, vec3(1.0), smoothstep(0.93, 0.95, dot(q, normalize(vec3(0.15, 0.9, -0.38)))));
  } else if (uKind == 3) { c = uA; } else { // die: felt pips; the one is a paw
    vec3 a = abs(vObj); vec2 p; int f; c = lin(vec3(1.0, 0.975, 0.93));
    if (a.y > a.x && a.y > a.z) { p = vObj.xz; f = vObj.y > 0.0 ? 1 : 6; } else if (a.x > a.z) { p = vObj.zy; f = vObj.x > 0.0 ? 2 : 5; } else { p = vObj.xy; f = vObj.z > 0.0 ? 3 : 4; }
    float m = 0.0, k = 0.50, r = 0.175;
    if (f == 1) { m = max(pip(p * vec2(1.0, 1.12), vec2(0.0, 0.16), 0.26), max(max(pip(p, vec2(-0.36, -0.08), 0.115), pip(p, vec2(0.36, -0.08), 0.115)), max(pip(p, vec2(-0.14, -0.32), 0.125), pip(p, vec2(0.14, -0.32), 0.125)))); }
    else { if (f == 3 || f == 5) m = pip(p, vec2(0.0), r); m = max(m, max(pip(p, vec2(-k, k), r), pip(p, vec2(k, -k), r)));
      if (f > 3) m = max(m, max(pip(p, vec2(k), r), pip(p, vec2(-k), r))); if (f == 6) m = max(m, max(pip(p, vec2(-k, 0.0), r), pip(p, vec2(k, 0.0), r))); }
    c = mix(c, f == 1 ? lin(vec3(0.90, 0.36, 0.34)) : lin(vec3(0.05, 0.37, 0.29)), m); c *= mix(0.94, 1.03, noise(vObj * 40.0)); shine = 0.12;
  }
  vec3 col = c * light(n) * mix(1.0, shadow(vWorld.xz), uKind < 2 ? 0.6 : 0.0) + rim * 0.10 * (c + 0.15);
  col += shine * 0.5 * pow(max(dot(reflect(-V, n), normalize(SUN)), 0.0), 40.0);
  o = vec4(finish(col), 1.0);
}`;
