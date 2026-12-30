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
vec3 jellyTint(float owner) { return owner > 0.0 ? vec3(1.0, 0.44, 0.012) : vec3(0.07, 0.17, 0.92); }
float rrect(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }

/** Colour of whatever lies on y = 0. Shared with the jelly so it can refract the tray. */
vec3 groundAt(vec2 p) {
  vec3 col = uBg;
  if (uGrid > 0.5) {
    col = lin(vec3(0.985, 0.975, 0.94));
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
      vec3 m = mix(vec3(1.0), jellyTint(uMarks[i].w), 0.42);
      m = mix(m, mix(vec3(1.0), jellyTint(uMarks[i].w), 0.9), smoothstep(-0.075, -0.06, d) * uMarks[i].z);
      col = mix(col, m, smoothstep(0.01, -0.01, d));
    }
  }
  float shade = 1.0; vec3 glow = vec3(0.0);
  for (int i = 0; i < uBlobCount; i++) {
    vec4 b = uBlobs[i]; float k = abs(b.w), r = b.z;
    float d = length(p - b.xy);
    shade *= 1.0 - 0.42 * k * smoothstep(r * 1.18, r * 0.55, d);
    vec2 o = p - b.xy - vec2(0.21, -0.19) * (r / 0.34);       // light that went through the cat
    glow += jellyTint(b.w) * k * smoothstep(r * 1.55, 0.0, length(o)) * 0.34;
    shade *= 1.0 - 0.16 * k * smoothstep(r * 1.6, r * 0.4, length(o));
  }
  col = col * shade; col += glow * (0.25 + col);
  float w = length(p - uWave.xy) - uWave.z;
  col += uWave.w * vec3(0.30) * smoothstep(0.13, 0.0, abs(w)) * (1.0 - 0.6 * smoothstep(0.0, 0.13, w));
  return col;
}
float softbox(vec3 r) {
  if (r.y < 0.05) return 0.0;
  vec2 q = r.xz / r.y;
  float a = smoothstep(0.06, -0.06, rrect(q - vec2(-0.62, 0.42), vec2(0.30, 0.24), 0.10));
  float b = smoothstep(0.10, -0.10, rrect(q - vec2(1.35, -0.35), vec2(0.20, 0.55), 0.10));
  return a + 0.22 * b;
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
  float d = rrect(p.xz, vec2(3.36), 0.62) + 0.10;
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
    float inner = rrect(top.xz, vec2(3.36), 0.62);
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
        float d = rrect(fl.xz - vec2(0.14, 0.10), vec2(3.36), 0.7);
        col = uBg * mix(0.50, 1.0, smoothstep(-0.30, 0.55, d));
      }
    }
  }
  vec4 c = uViewProj * vec4(hit, 1.0);
  gl_FragDepth = clamp(c.z / c.w * 0.5 + 0.5, 0.0, 1.0);
  outColor = vec4(finish(col), 1.0);
}`;

export const jellyVert = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec4 aPos;         // xyz + thickness
layout(location = 1) in vec3 aNor;
uniform mat4 uViewProj;
uniform vec3 uPos;
uniform vec4 uBody;                        // scale, stretch, jiggle, yaw
uniform vec2 uBend;
uniform float uTime, uSeed, uDrop;
out vec3 vWorld, vNor, vObj, vObjN;
out float vThick;
void main() {
  vec3 p = aPos.xyz * 2.0, n = normalize(aNor);
  vObj = p; vObjN = n; vThick = aPos.w * 2.0;
  float cs = cos(uBody.w), sn = sin(uBody.w);
  p.xz = mat2(cs, -sn, sn, cs) * p.xz; n.xz = mat2(cs, -sn, sn, cs) * n.xz;
  if (uDrop < 0.5) {
    float h = max(p.y, 0.0), sy = uBody.y;
    // Volume-preserving squash that bulges at the base, like something soft and heavy.
    float wide = 1.0 / sqrt(max(sy, 0.25)), bulge = mix(wide * wide, wide, smoothstep(0.0, 0.45, h));
    bulge = mix(1.0, bulge, 0.9);
    p.xz *= bulge; p.y *= sy;
    n = normalize(vec3(n.x / bulge, n.y / sy, n.z / bulge));
    p.xz += uBend * h * h * 1.6;
    p.y -= dot(uBend, uBend) * h * 0.35;
    n.y -= dot(n.xz, uBend) * h * 3.2;
    // Travelling surface wave: the wet shiver after an impact.
    float ph = p.y * 15.0 - uTime * 24.0 + atan(p.x, p.z) * 2.0 + uSeed;
    p += n * uBody.z * 0.030 * sin(ph) * smoothstep(0.0, 0.12, h);
    n.y -= uBody.z * 0.30 * cos(ph) * smoothstep(0.0, 0.12, h);
  }
  p = p * uBody.x + uPos;
  vWorld = p; vNor = n;
  gl_Position = uViewProj * vec4(p, 1.0);
}`;

export const jellyFrag = /* glsl */ `#version 300 es
${common}
in vec3 vWorld, vNor, vObj, vObjN;
in float vThick;
out vec4 outColor;
uniform float uOwner;                      // +1 mango, -1 blue pea
uniform float uCat, uDrop, uBlink, uSeed;
uniform vec4 uBody;
void main() {
  vec3 N = normalize(vNor), V = normalize(uEye - vWorld), L = normalize(SUN);
  bool mango = uOwner > 0.0;
  float size = uBody.x;
  float T = vThick * size;
  float nv = clamp(dot(N, V), 0.0, 1.0);

  vec3 shallow = mango ? vec3(1.0, 0.66, 0.07) : vec3(0.26, 0.60, 1.0);
  vec3 deep    = mango ? vec3(1.0, 0.27, 0.0) : vec3(0.045, 0.10, 0.85);

  // See through the body: bend the view ray, find where it leaves onto the tray, tint by distance.
  vec3 R = refract(-V, N, 1.0 / 1.32);
  float down = max(-R.y, 0.18);
  vec2 exitP = vWorld.xz + R.xz / down * max(vWorld.y, 0.0) * 0.75;
  vec3 behind = groundAt(exitP);
  float path = mix(T, max(vWorld.y, 0.02) / down, 0.4);
  vec3 absorb = mango ? vec3(0.0, 1.25, 6.0) : vec3(4.2, 2.1, 0.05);
  vec3 through = behind * exp(-absorb * path * 1.5);

  // Milky scattering inside the jelly.
  float wrap = clamp((dot(N, L) + 0.65) / 1.65, 0.0, 1.0);
  float thin = exp(-T * 3.4);
  float back = pow(clamp(dot(V, -normalize(L + N * 0.55)), 0.0, 1.0), 2.0);
  float lowGlow = smoothstep(0.42 * size, 0.0, vWorld.y) * 0.35;
  vec3 scatter = mix(deep, shallow, clamp(wrap * 0.72 + thin * 0.75 + lowGlow, 0.0, 1.0));
  // Light focused through the body pools on the side away from the sun.
  vec3 flat_ = normalize(vec3(-SUN.x, 0.0, -SUN.z));
  float pool = smoothstep(-0.1, 1.0, dot(N, normalize(flat_ * 0.55 + V * 0.35 + vec3(0.0, -0.45, 0.0)))) * smoothstep(0.62 * size, 0.0, vWorld.y - uBody.x * 0.1);
  scatter *= 0.66 + 0.50 * wrap;
  scatter += shallow * pool * 0.85;
  scatter += shallow * (thin * 0.35 + back * 0.6 * (0.3 + thin));
  vec3 col = mix(scatter, through * 1.25, mix(0.62, 0.34, smoothstep(0.1, 0.6, T)));

  // Little bubbles hanging inside.
  vec3 bp = (vObj - R * 0.12) * 7.0 + uSeed; vec3 bi = floor(bp);
  float rnd = fract(sin(dot(bi, vec3(12.9, 78.2, 37.7))) * 43758.5);
  float bub = length(fract(bp) - 0.5 - 0.22 * (rnd - 0.5));
  if (rnd > 0.80 && uDrop < 0.5) col += shallow * 0.32 * smoothstep(0.035, 0.0, abs(bub - 0.09)) * nv;

  // Face, painted on the skin in the cat's own space.
  float faceInk = 0.0;
  if (uDrop < 0.5) {
    float tilt = mix(0.62, 0.50, uCat), ct = cos(tilt), st = sin(tilt);
    vec3 c = mix(vec3(0.0, 0.285, 0.20), vec3(0.0, 0.565, 0.27), uCat);
    vec3 q = vObj - c;
    vec2 f = vec2(q.x, dot(q, vec3(0.0, ct, -st)));
    float front = smoothstep(0.15, 0.35, dot(vObjN, vec3(0.0, st, ct)));
    float sep = mix(0.120, 0.142, uCat), er = mix(0.053, 0.062, uCat);
    vec2 e = vec2(abs(f.x) - sep, f.y - 0.028);
    float open = 1.0 - uBlink;
    float px = 0.006;
    float eye = length(e * vec2(1.0, mix(7.0, 0.86, open))) - er;
    float ink = smoothstep(px, -px, eye);
    if (!mango) ink *= smoothstep(er * 0.42 + px, er * 0.42 - px, e.y - abs(e.x) * 0.0);   // sleepy lids
    if (!mango) ink = max(ink, smoothstep(px, -px, rrect(e - vec2(0.004, er * 0.42), vec2(er * 1.25, 0.0085), 0.008)) * open);
    vec2 m = vec2(abs(f.x) - 0.024, f.y + 0.040);
    float mouth = abs(length(m) - 0.024) - 0.0065;
    ink = max(ink, smoothstep(px, -px, max(mouth, m.y - 0.003)));
    ink = max(ink, smoothstep(px, -px, length((f - vec2(0.0, -0.030)) * vec2(0.8, 1.25)) - 0.0125));
    ink *= front;
    vec2 ck = vec2(abs(f.x) - sep - 0.055, f.y + 0.042);
    col = mix(col, mango ? vec3(1.0, 0.13, 0.06) : vec3(0.85, 0.16, 0.62), 0.55 * front * smoothstep(0.042, 0.018, length(ck * vec2(0.8, 1.2))));
    col = mix(col, INK, ink);
    vec2 cl = vec2(f.x - sign(f.x) * sep + 0.014, f.y - (mango ? 0.046 : 0.024));
    col = mix(col, vec3(1.0), front * open * smoothstep(px, -px, length(cl) - er * 0.30));
    faceInk = ink;
  }

  // Wet surface.
  float fres = 0.03 + 0.97 * pow(1.0 - nv, 5.0);
  vec3 Rf = reflect(-V, N);
  vec3 env = mix(uBg * 0.8, vec3(1.0), smoothstep(-0.2, 0.9, Rf.y));
  col = mix(col, env, fres * 0.75);
  col += shallow * 0.22 * pow(1.0 - nv, 2.5) * smoothstep(0.0, 0.2, vWorld.y);
  col += softbox(Rf) * vec3(0.95, 0.97, 1.0) * (faceInk > 0.5 ? 0.45 : 0.80);
  col += pow(max(dot(Rf, L), 0.0), 90.0) * 0.35;
  // Contact: the base sinks into its own coloured shadow.
  col *= mix(0.82, 1.0, smoothstep(0.0, 0.07, vWorld.y + 0.02));
  outColor = vec4(finish(col), 1.0);
}`;
