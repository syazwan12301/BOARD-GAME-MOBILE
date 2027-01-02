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
export const catVert = /* glsl */ `${common}
layout(location = 0) in vec4 aPos; layout(location = 1) in vec4 aNor;
uniform mat4 uViewProj; uniform vec3 uPos; uniform vec4 uBody; // scale, stretch, lean, yaw
out vec3 vWorld, vNor, vObj, vObjN; out float vAo, vExtra;
void main() {
  vec3 p = aPos.xyz * 2.0, n = normalize(aNor.xyz); vObj = p; vObjN = n; vAo = aPos.w * 2.0; vExtra = aNor.w;
  float cs = cos(uBody.w), sn = sin(uBody.w); p.xz = mat2(cs, -sn, sn, cs) * p.xz; n.xz = mat2(cs, -sn, sn, cs) * n.xz;
  p.z -= uBody.z * p.y; n = normalize(vec3(n.x, n.y + uBody.z * n.z, n.z));
  float w = 1.0 / sqrt(uBody.y); p *= vec3(w, uBody.y, w); n = normalize(n / vec3(w, uBody.y, w));
  vWorld = p * uBody.x + uPos; vNor = n; gl_Position = uViewProj * vec4(vWorld, 1.0);
}`;
/** The same kitten as Kucing Jeli, in any of four coats. */
export const catFrag = /* glsl */ `${common}
in vec3 vWorld, vNor, vObj, vObjN; in float vAo, vExtra; out vec4 o;
uniform vec3 uFur, uDark, uMuzzle, uIris, uEye; uniform int uCoat; uniform float uBlink; // 0 tabby, 1 tuxedo, 2 plain
float blob(vec2 p, vec2 c, vec2 r, float soft) { return smoothstep(1.0 + soft, 1.0 - soft, length((p - c) / r)); }
void main() {
  if (vExtra > 0.5) { o = vec4(0.97, 0.97, 0.95, 1.0); return; }
  vec3 N = normalize(vNor), d0 = vObj - vec3(0.0, 0.285, 0.17); float ct = cos(0.42), st = sin(0.42);
  vec3 q = vec3(d0.x, d0.y * ct - d0.z * st, d0.y * st + d0.z * ct) / 0.98, p = vObj;
  float head = smoothstep(0.02, -0.02, length(q * vec3(0.80, 0.98, q.z > 0.0 ? 0.80 : 0.95)) - 0.190);
  head = max(head, smoothstep(0.09, 0.11, q.y) * step(-0.12, q.z));
  float u = abs(q.x), body = 1.0 - head, wob = noise(p * 9.0 + 3.0) - 0.5, front = smoothstep(0.05, 0.08, q.z), px = 0.005;
  float paws = smoothstep(0.088, 0.072, p.y) * max(smoothstep(0.245, 0.275, p.z), step(p.z, -0.1)) * body;
  float muzzle = blob(q.xy, vec2(0.0, -0.075), vec2(0.088, 0.060), 0.05) * smoothstep(0.05, 0.09, q.z) * head;
  float tail = smoothstep(0.445, 0.47, p.y) * step(p.z, -0.3) * body, along = (p.y - 0.42) / 0.30;
  vec3 c = uFur;
  if (uCoat == 0) {
    float s = smoothstep(0.30, 0.50, sin((-0.80 * p.z + 0.55 * p.y) * 56.0 + 0.9 + wob * 0.7)) * smoothstep(0.13, 0.20, p.y) * body * (1.0 - tail);
    s = max(s, tail * smoothstep(0.25, 0.45, sin(along * 19.0)));
    float crown = max(blob(q.xy, vec2(0.0, 0.150), vec2(0.018, 0.050), 0.12), blob(vec2(u, q.y), vec2(0.052, 0.146), vec2(0.016, 0.036), 0.12));
    s = max(s, max(crown, blob(vec2(u, q.y), vec2(0.215, 0.010), vec2(0.036, 0.0125), 0.15)) * head * smoothstep(-0.06, 0.0, q.z));
    c = mix(mix(uFur, uDark, s), uMuzzle, max(muzzle, paws));
  } else if (uCoat == 1) {
    float mask = smoothstep(0.012, -0.006, u - 0.010 - max(0.0, 0.085 - q.y) * 0.42) * smoothstep(0.04, 0.08, q.z) * smoothstep(-0.13, -0.11, q.y) * smoothstep(0.135, 0.12, q.y) * head * smoothstep(0.135, 0.12, u);
    c = mix(uFur, uMuzzle, max(max(max(muzzle, mask), paws), tail * smoothstep(0.66, 0.70, along)));
  }
  c *= mix(0.92, 1.03, noise(vObj * vec3(150.0, 70.0, 100.0)));
  vec3 lit = light(N) * mix(0.45, 1.05, vAo), col = c * lit, ink = lin(vec3(0.17, 0.12, 0.13));
  if (head > 0.5) {
    vec2 er = vec2(u - 0.142 - (q.y - 0.15) * 0.32, q.y - 0.158);
    col = mix(col, lin(vec3(1.0, 0.72, 0.68)) * lit, smoothstep(0.004, -0.004, max(abs(er.x) - 0.030 + max(er.y + 0.02, 0.0) * 0.42, -er.y - 0.032)) * smoothstep(0.15, 0.45, dot(vObjN, vec3(0.0, st, ct))));
    col = mix(col, lin(vec3(1.0, 0.55, 0.50)) * lit, 0.6 * front * smoothstep(1.25, 0.55, length((vec2(u, q.y) - vec2(0.150, -0.050)) / vec2(0.032, 0.021))));
    vec2 m = vec2(u - 0.0195, q.y + 0.062); col = mix(col, ink, smoothstep(px, -px, max(abs(length(m) - 0.0195) - 0.005, m.y)) * front);
    col = mix(col, lin(vec3(0.95, 0.50, 0.50)) * lit, smoothstep(px, -px, (length((q.xy - vec2(0.0, -0.043)) / vec2(0.018, 0.0125)) - 1.0) * 0.0125) * front);
    vec2 g = vec2(u - 0.098, q.y + 0.004); float ry = mix(0.046, 0.0055, uBlink), rx = 0.036;
    vec3 ball = mix(ink * 0.5, uIris, smoothstep(0.032, 0.012, length((g - vec2(0.0, -0.026)) * vec2(0.85, 1.35))) * 0.85 * (1.0 - uBlink));
    vec2 hl = vec2(q.x - sign(q.x) * 0.098, q.y + 0.004); ball += (1.0 - uBlink) * smoothstep(0.0135, 0.0095, length(hl - vec2(-0.008, 0.015)));
    col = mix(col, ball, smoothstep(px, -px, (length(g / vec2(rx, ry)) - 1.0) * min(rx, ry)) * front);
  }
  o = vec4(finish(col), 1.0);
}`;
