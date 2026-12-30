/** GLSL ES 3.00. Colours are authored in sRGB and lit in (approximately) linear space. */
const common = /* glsl */ `
precision highp float;
precision highp int;
uniform vec3 uEye;
uniform vec3 uBg;
uniform float uGrid;           // 1 = game tray, 0 = plain floor (hero scenes)
uniform vec4 uBlobs[24];       // xz, radius, +/-strength (sign = owner)
uniform int uBlobCount;
uniform vec4 uMarks[8];        // xz, amp, owner
uniform int uMarkCount;
uniform vec4 uWave;            // xz, radius, amp
uniform float uTime;

const vec3 SUN = vec3(-0.42, 0.80, 0.43);
const vec3 INK = vec3(0.004, 0.034, 0.026);

vec3 lin(vec3 c) { return c * c; }
vec3 sideTint(float owner) { return owner > 0.0 ? vec3(1.0, 0.40, 0.03) : vec3(0.09, 0.12, 0.19); }
float rrect(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }

/** The tray's outline: a rounded square with a pair of cat ears on its far edge. */
float ear(vec2 p) {
  p.x = abs(p.x);
  vec2 a = vec2(2.42, -2.95), ba = vec2(2.72, -3.98) - a, pa = p - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h) - mix(0.80, 0.17, h);
}
float tray(vec2 p) { return min(rrect(p, vec2(3.36), 0.62), ear(p)); }

/** Colour of whatever lies on y = 0. */
vec3 groundAt(vec2 p) {
  vec3 col = uBg;
  if (uGrid > 0.5) {
    col = mix(lin(vec3(1.0, 0.72, 0.68)), lin(vec3(0.985, 0.975, 0.94)), smoothstep(-0.215, -0.20, max(ear(p), p.y + 3.30)));
    if (max(abs(p.x), abs(p.y)) < 3.0) {
      vec2 id = floor(p), f = p - id - 0.5;
      float odd = mod(id.x + id.y, 2.0);
      float tile = rrect(f, vec2(0.475), 0.13);
      vec3 t = odd > 0.5 ? lin(vec3(0.74, 0.90, 0.82)) : lin(vec3(0.90, 0.955, 0.90));
      col = mix(t, col, smoothstep(-0.008, 0.012, tile));
      col *= 1.0 - 0.10 * smoothstep(0.05, 0.0, abs(tile));
    }
    for (int i = 0; i < uMarkCount; i++) {
      float d = rrect(p - uMarks[i].xy, vec2(0.475), 0.13);
      vec3 m = mix(vec3(1.0), sideTint(uMarks[i].w), 0.42);
      m = mix(m, mix(vec3(1.0), sideTint(uMarks[i].w), 0.9), smoothstep(-0.075, -0.06, d) * uMarks[i].z);
      col = mix(col, m, smoothstep(0.01, -0.01, d));
    }
  }
  float shade = 1.0;
  for (int i = 0; i < uBlobCount; i++) {
    vec4 b = uBlobs[i]; float k = abs(b.w), r = b.z;
    shade *= 1.0 - 0.50 * k * smoothstep(r * 1.10, r * 0.45, length(p - b.xy));
    vec2 o = p - b.xy - vec2(0.20, -0.17) * (r / 0.34); // cast shadow, away from the window
    shade *= 1.0 - 0.26 * k * smoothstep(r * 1.45, r * 0.45, length(o));
  }
  col *= mix(vec3(0.80, 0.95, 0.92), vec3(1.0), shade) * shade;
  float w = length(p - uWave.xy) - uWave.z;
  col += uWave.w * vec3(0.30) * smoothstep(0.13, 0.0, abs(w)) * (1.0 - 0.6 * smoothstep(0.0, 0.13, w));
  return col;
}
vec3 finish(vec3 c) { c = c / (1.0 + max(max(c.r, max(c.g, c.b)) - 0.92, 0.0)); return sqrt(max(c, 0.0)); }
`;

export const groundVert = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
out vec2 vNdc;
void main() { vNdc = aPos; gl_Position = vec4(aPos, 0.0, 1.0); }`;

export const groundFrag = /* glsl */ `#version 300 es
${common}
in vec2 vNdc;
out vec4 outColor;
uniform mat4 uViewProj;
uniform vec3 uRight, uUp, uFwd;
uniform vec2 uTan;
const float H = 0.20;                      // half thickness of the tray
float slab(vec3 p) {
  float d = tray(p.xz) + 0.10;
  vec2 w = vec2(d, abs(p.y + H) - H + 0.10);
  return min(max(w.x, w.y), 0.0) + length(max(w, 0.0)) - 0.10;
}
void main() {
  vec3 rd = normalize(uFwd + uRight * vNdc.x * uTan.x + uUp * vNdc.y * uTan.y);
  vec3 col = uBg; vec3 hit = uEye + rd * 100.0;
  vec3 top = uEye + rd * (-uEye.y / min(rd.y, -1e-4));
  if (uGrid < 0.5) {
    col = groundAt(top.xz);
    hit = top;
  } else if (rd.y < 0.0) {
    float inner = tray(top.xz);
    if (inner < -0.10) {
      hit = top;
      col = groundAt(top.xz);
    } else {
      float t = (0.1 - uEye.y) / rd.y; bool on = false;
      for (int i = 0; i < 22; i++) { float d = slab(uEye + rd * t); if (d < 0.004) { on = true; break; } t += d; if (d > 1.5) break; }
      if (on) {
        hit = uEye + rd * t; vec2 e = vec2(0.004, 0.0);
        vec3 n = normalize(vec3(slab(hit + e.xyy) - slab(hit - e.xyy), slab(hit + e.yxy) - slab(hit - e.yxy), slab(hit + e.yyx) - slab(hit - e.yyx)));
        float l = 0.70 + 0.30 * n.y;
        col = lin(vec3(0.985, 0.975, 0.94)) * l;
        col = mix(col, col * vec3(0.75, 0.92, 0.85), smoothstep(-0.1, -0.4, hit.y));
        col += 0.35 * smoothstep(0.75, 1.0, dot(reflect(rd, n), SUN));
      } else {
        vec3 fl = uEye + rd * ((-0.62 - uEye.y) / rd.y); hit = fl;
        float d = tray(fl.xz - vec2(0.14, 0.10));
        col = uBg * mix(0.50, 1.0, smoothstep(-0.30, 0.55, d));
      }
    }
  }
  vec4 c = uViewProj * vec4(hit, 1.0);
  gl_FragDepth = clamp(c.z / c.w * 0.5 + 0.5, 0.0, 1.0);
  outColor = vec4(finish(col), 1.0);
}`;

/** Fur shells per cat. The coat is short plush, so a few are enough. */
export const LAYERS = 5;

export const catVert = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec4 aPos;         // xyz + occlusion
layout(location = 1) in vec4 aNor;         // normal + (fur length | whisker flag)
uniform mat4 uViewProj;
uniform vec3 uPos;
uniform vec4 uBody;                        // scale, stretch, jiggle, yaw
uniform vec2 uBend;
uniform float uTime, uSeed, uFur, uCat, uPose;
out vec3 vWorld, vNor, vObj, vObjN;
out float vAo, vLayer, vExtra;
void main() {
  vec3 p = aPos.xyz * 2.0, n = normalize(aNor.xyz);
  vObj = p; vObjN = n; vAo = aPos.w * 2.0; vExtra = aNor.w;
  vLayer = 0.0;
  if (uFur > 0.5) {
    float h = float(gl_InstanceID + 1) / float(${LAYERS});
    vLayer = h;
    float reach = 0.013 * aNor.w;
    vec3 comb = vec3(0.0, -0.75, -0.45);   // fur lies down and back
    comb -= n * dot(comb, n);
    p += (n * h + comb * h * h * 1.15) * reach;
  }
  float cs = cos(uBody.w), sn = sin(uBody.w);
  p.xz = mat2(cs, -sn, sn, cs) * p.xz; n.xz = mat2(cs, -sn, sn, cs) * n.xz;
  // On the board, lean back with feet planted so the high camera still sees the whole pose.
  p.z -= uPose * p.y; n = normalize(vec3(n.x, n.y + uPose * n.z, n.z));
  // The coat is fur, the motion is jelly: volume-preserving squash, a lagging top, a shiver after impact.
  float h = max(p.y, 0.0), sy = uBody.y;
  float wide = 1.0 / sqrt(max(sy, 0.25)), bulge = mix(wide * wide, wide, smoothstep(0.0, 0.45, h));
  bulge = mix(1.0, bulge, 0.9);
  p.xz *= bulge; p.y *= sy;
  n = normalize(vec3(n.x / bulge, n.y / sy, n.z / bulge));
  p.xz += uBend * h * h * 1.6;
  p.y -= dot(uBend, uBend) * h * 0.35;
  n.y -= dot(n.xz, uBend) * h * 3.2;
  float ph = p.y * 9.0 - uTime * 22.0 + uSeed;
  p.xz *= 1.0 + uBody.z * 0.075 * sin(ph) * smoothstep(0.0, 0.15, h);
  p.x += uBody.z * 0.018 * sin(ph * 0.8 + 1.0) * h;
  p = p * uBody.x + uPos;
  vWorld = p; vNor = n;
  gl_Position = uViewProj * vec4(p, 1.0);
}`;

export const catFrag = /* glsl */ `#version 300 es
${common}
in vec3 vWorld, vNor, vObj, vObjN;
in float vAo, vLayer, vExtra;
out vec4 outColor;
uniform float uOwner;                      // +1 Oyen (ginger tabby), -1 Tompok (black and white)
uniform float uCat, uFur, uBlink, uSeed, uPuff;
uniform vec4 uBody;

float hash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float blob(vec2 p, vec2 c, vec2 r, float soft) { return smoothstep(1.0 + soft, 1.0 - soft, length((p - c) / r)); }

/** Coat colour. q = head space (nose is +z), head = 1 on the head. */
vec3 coat(vec3 p, vec3 q, float head) {
  float u = abs(q.x), body = 1.0 - head, wob = noise(p * 9.0 + 3.0) - 0.5;
  float toes = mix(max(smoothstep(0.245, 0.275, p.z), step(p.z, -0.1)), smoothstep(0.045, 0.075, p.z) * (1.0 - step(0.15, p.x) * step(0.158, p.z)) * step(p.x, 0.25), uCat);
  float paws = smoothstep(0.088, 0.072, p.y) * toes * body;
  float bib = blob(p.xy, vec2(0.0, 0.41), vec2(0.088, 0.17), 0.06) * smoothstep(0.05, 0.09, p.z) * uCat * body;
  float muzzle = blob(q.xy, vec2(0.0, -0.075), vec2(0.088, 0.060), 0.05) * smoothstep(0.05, 0.09, q.z) * head;
  // Tail coordinate: 0 at the root, 1 at the tip.
  float tail = mix(smoothstep(0.445, 0.47, p.y) * step(p.z, -0.3), max(smoothstep(0.262, 0.28, p.x + max(p.z - 0.1, 0.0) * 0.6), smoothstep(-0.345, -0.36, p.z)) * step(p.y, 0.115), uCat) * body;
  float along = mix((p.y - 0.42) / 0.30, (p.z + 0.36) / 0.62, uCat);
  if (uOwner > 0.0) {
    vec3 base = lin(vec3(1.0, 0.69, 0.36)), dark = lin(vec3(0.90, 0.46, 0.17)), cream = lin(vec3(1.0, 0.95, 0.86));
    // Bands wrap the rib cage square to the spine and fade out toward the belly.
    float axis = mix(-0.80 * p.z + 0.55 * p.y, 0.70 * p.y + 0.62 * p.z, uCat);
    float band = smoothstep(0.30, 0.50, sin(axis * mix(56.0, 46.0, uCat) + 0.9 + wob * 0.7));
    float flank = mix(smoothstep(0.13, 0.20, p.y), smoothstep(0.11, 0.17, abs(p.x) + max(-0.06 - p.z, 0.0) * 1.2) * smoothstep(0.10, 0.15, p.y), uCat);
    float s = band * flank * body * (1.0 - tail);
    s = max(s, tail * smoothstep(0.25, 0.45, sin(along * 19.0)));
    float crown = max(blob(q.xy, vec2(0.0, 0.150), vec2(0.014, 0.050), 0.12), blob(vec2(u, q.y), vec2(0.048, 0.146), vec2(0.013, 0.036), 0.12));
    float cheek = blob(vec2(u, q.y), vec2(0.215, 0.010), vec2(0.036, 0.0105), 0.15);
    s = max(s, max(crown, cheek) * head * smoothstep(-0.06, 0.0, q.z));
    return mix(mix(base, dark, s), cream, max(max(muzzle, bib), paws));
  }
  vec3 black = lin(vec3(0.255, 0.265, 0.32)), white = lin(vec3(0.99, 0.98, 0.96));
  float mask = smoothstep(0.012, -0.006, u - 0.010 - max(0.0, 0.085 - q.y) * 0.42) * smoothstep(0.04, 0.08, q.z) * smoothstep(-0.13, -0.11, q.y) * smoothstep(0.135, 0.12, q.y) * head;
  mask *= smoothstep(0.135, 0.12, u);
  vec3 spotAt = mix(vec3(-0.12, 0.39, -0.24), vec3(-0.21, 0.27, -0.13), uCat);
  float spot = smoothstep(0.012, -0.008, length(p - spotAt) - 0.105 + wob * 0.03) * body * (1.0 - tail);
  return mix(black, white, max(max(max(muzzle, mask), max(bib, paws)), max(spot, tail * smoothstep(0.66, 0.70, along))));
}

void main() {
  vec3 N = normalize(vNor), V = normalize(uEye - vWorld), L = normalize(SUN);
  float nv = clamp(dot(N, V), 0.0, 1.0);
  if (uPuff > 0.5) { outColor = vec4(finish(vec3(0.97) * (0.72 + 0.28 * dot(N, L))), 1.0); return; }

  // Head space, matching HEADS in scripts/bake-cats.mjs.
  float tilt = mix(0.42, 0.30, uCat), hs = mix(0.98, 1.06, uCat);
  vec3 hc = mix(vec3(0.0, 0.285, 0.17), vec3(0.0, 0.675, 0.10), uCat), d0 = vObj - hc;
  float ct = cos(tilt), st = sin(tilt);
  vec3 q = vec3(d0.x, d0.y * ct - d0.z * st, d0.y * st + d0.z * ct) / hs;
  float head = smoothstep(0.02, -0.02, length(q * vec3(0.80, 0.98, q.z > 0.0 ? 0.80 : 0.95)) - 0.190);
  head = max(head, smoothstep(0.09, 0.11, q.y) * step(-0.12, q.z));
  float u = abs(q.x);

  if (uFur < 0.5 && vExtra > 0.5) { outColor = vec4(0.97, 0.97, 0.95, 1.0); return; } // whisker

  float light = clamp((dot(N, L) + 0.45) / 1.45, 0.0, 1.0);
  vec3 sky = mix(vec3(0.42, 0.47, 0.45), vec3(0.70, 0.73, 0.74), N.y * 0.5 + 0.5);
  float ground = mix(0.62, 1.0, smoothstep(0.0, 0.14, vWorld.y));
  vec3 lit = (sky * vAo + vec3(0.78, 0.72, 0.62) * light * mix(0.55, 1.0, vAo)) * ground;

  vec3 c = coat(vObj, q, head);
  if (uFur > 0.5) {
    if (vExtra < 0.10) discard;
    // Strands: stretched noise that thins toward the tips.
    vec3 sp = vObj * vec3(235.0, 96.0, 150.0);
    float strand = noise(sp) * 0.62 + noise(sp * 2.1 + 9.0) * 0.38;
    float clump = noise(vObj * 34.0 + uSeed);
    if (strand + clump * 0.22 < 0.16 + vLayer * 0.42) discard;
    c *= mix(0.90, 1.04, vLayer) * mix(0.95, 1.04, strand);
    float rim = pow(1.0 - nv, 2.2) * vLayer;
    vec3 col = c * lit + (0.30 * c + 0.035) * rim * (0.5 + light);
    outColor = vec4(finish(col), 1.0);
    return;
  }

  float grain = noise(vObj * vec3(235.0, 96.0, 150.0));
  vec3 col = c * lit * mix(0.92, 1.0, grain);

  if (head > 0.5) {
    float px = 0.003, front = smoothstep(0.05, 0.08, q.z);
    vec3 ink = lin(vec3(0.17, 0.12, 0.13));
    // Inner ears, as rounded triangles.
    vec2 er = vec2(u - 0.142 - (q.y - 0.15) * 0.32, q.y - 0.158);
    float inner = smoothstep(0.004, -0.004, max(abs(er.x) - 0.030 + max(er.y + 0.02, 0.0) * 0.42, -er.y - 0.032)) * smoothstep(0.15, 0.45, dot(vObjN, vec3(0.0, st, ct)));
    col = mix(col, lin(vec3(1.0, 0.74, 0.70)) * lit, inner);
    // Blush, nose, small smile.
    col = mix(col, lin(vec3(1.0, 0.55, 0.50)) * lit, 0.55 * front * smoothstep(1.25, 0.55, length((vec2(u, q.y) - vec2(0.150, -0.050)) / vec2(0.030, 0.019))));
    vec2 m = vec2(u - 0.0175, q.y + 0.060);
    float smile = max(abs(length(m) - 0.0175) - 0.0036, m.y);
    col = mix(col, ink, smoothstep(px, -px, smile) * front);
    float nose = (length((vec2(q.x, q.y) - vec2(0.0, -0.043)) / vec2(0.0155, 0.0105)) - 1.0) * 0.0105;
    col = mix(col, lin(vec3(0.95, 0.50, 0.50)) * lit, smoothstep(px, -px, nose) * front);
    // Big dark button eyes with a glow of colour low down.
    vec2 g = vec2(u - 0.098, q.y + 0.004);
    float ry = mix(0.0425, 0.0045, uBlink), rx = 0.0335;
    float eye = (length(g / vec2(rx, ry)) - 1.0) * min(rx, ry);
    vec3 glow = uOwner > 0.0 ? lin(vec3(0.42, 0.62, 0.30)) : lin(vec3(0.95, 0.66, 0.20));
    vec3 ball = mix(ink * 0.5, glow, smoothstep(0.030, 0.012, length((g - vec2(0.0, -0.026)) * vec2(0.85, 1.35))) * 0.85 * (1.0 - uBlink));
    vec2 hl = vec2(q.x - sign(q.x) * 0.098, q.y + 0.004);
    ball += (1.0 - uBlink) * smoothstep(0.0105, 0.0080, length(hl - vec2(-0.008, 0.015)));
    ball += (1.0 - uBlink) * 0.7 * smoothstep(0.0055, 0.0035, length(hl - vec2(0.011, -0.006)));
    col = mix(col, ball, smoothstep(px, -px, eye) * front);
  }
  outColor = vec4(finish(col), 1.0);
}`;
