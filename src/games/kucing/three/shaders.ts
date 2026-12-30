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

/** Colour of whatever lies on y = 0. */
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

export const LAYERS = 9;

export const catVert = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec4 aPos;         // xyz + occlusion
layout(location = 1) in vec4 aNor;         // normal + (fur length | whisker flag)
uniform mat4 uViewProj;
uniform vec3 uPos;
uniform vec4 uBody;                        // scale, stretch, jiggle, yaw
uniform vec2 uBend;
uniform float uTime, uSeed, uFur, uCat;
out vec3 vWorld, vNor, vObj;
out float vAo, vLayer, vExtra;
void main() {
  vec3 p = aPos.xyz * 2.0, n = normalize(aNor.xyz);
  vObj = p; vAo = aPos.w * 2.0; vExtra = aNor.w;
  vLayer = 0.0;
  if (uFur > 0.5) {
    float h = float(gl_InstanceID + 1) / float(${LAYERS});
    vLayer = h;
    float reach = mix(0.027, 0.033, uCat) * aNor.w;
    vec3 comb = vec3(0.0, -0.75, -0.45);   // fur lies down and back
    comb -= n * dot(comb, n);
    p += (n * h + comb * h * h * 1.15) * reach;
  }
  float cs = cos(uBody.w), sn = sin(uBody.w);
  p.xz = mat2(cs, -sn, sn, cs) * p.xz; n.xz = mat2(cs, -sn, sn, cs) * n.xz;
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
in vec3 vWorld, vNor, vObj;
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
  float u = abs(q.x), wob = noise(p * 13.0 + 3.0) - 0.5;
  float neck = mix(0.30, 0.56, uCat);
  float paws = smoothstep(0.075, 0.045, p.y + wob * 0.03) * step(-0.02, p.z);
  float bib = blob(vec2(p.x, p.y), vec2(0.0, neck * 0.72), vec2(0.105, neck * 0.42), 0.18) * smoothstep(0.02, 0.09, p.z + wob * 0.04) * (1.0 - head);
  float muzzle = blob(q.xy, vec2(0.0, -0.072), vec2(0.105, 0.066), 0.16) * smoothstep(0.06, 0.12, q.z) * head;
  if (uOwner > 0.0) {
    vec3 base = mix(lin(vec3(0.97, 0.63, 0.29)), lin(vec3(1.0, 0.76, 0.46)), smoothstep(0.25, -0.05, p.z + wob * 0.3) * 0.0 + smoothstep(0.12, 0.02, p.y));
    vec3 dark = lin(vec3(0.80, 0.37, 0.11));
    // Body bands, tail rings, the tabby M and cheek lines.
    float band = sin(p.y * mix(34.0, 25.0, uCat) - p.z * 16.0 + wob * 3.4 + u * 6.0);
    float s = smoothstep(0.30, 0.62, band) * smoothstep(0.03, 0.12, abs(p.x) + max(-p.z, 0.0));
    float tail = max(smoothstep(0.23, 0.26, p.x) , smoothstep(-0.24, -0.27, p.z));
    s = mix(s, smoothstep(0.1, 0.45, sin((p.x - p.z * 1.0 + p.y * 1.2) * 44.0)), tail * (1.0 - head));
    float m = smoothstep(0.30, 0.65, cos(q.x * 78.0)) * smoothstep(0.066, 0.095, q.y) * smoothstep(0.115, 0.085, u);
    float cheek = smoothstep(0.35, 0.7, sin((q.y + u * 0.35) * 82.0 + 1.2)) * smoothstep(0.135, 0.165, u) * smoothstep(0.075, 0.04, q.y) * smoothstep(-0.13, -0.08, q.y);
    float crown = smoothstep(0.35, 0.7, sin(q.z * 52.0 + wob * 2.0)) * smoothstep(0.06, -0.02, q.z) * smoothstep(0.02, 0.08, q.y);
    s = mix(s, max(max(m, cheek), crown), head);
    vec3 c = mix(base, dark, s * 0.85);
    vec3 cream = lin(vec3(1.0, 0.95, 0.86));
    float eyeRim = blob(vec2(u, q.y), vec2(0.082, 0.02), vec2(0.066, 0.060), 0.10) * head * smoothstep(0.03, 0.09, q.z);
    c = mix(c, cream, max(max(muzzle, bib), max(paws, eyeRim * 0.55)));
    return c;
  }
  vec3 black = lin(vec3(0.20, 0.20, 0.235)), white = lin(vec3(0.98, 0.97, 0.95));
  float blaze = smoothstep(0.012, -0.004, u - 0.012 - max(0.0, 0.06 - q.y) * 0.34 - wob * 0.012) * smoothstep(0.03, 0.09, q.z) * smoothstep(0.15, 0.11, q.y) * head;
  float patch_ = smoothstep(0.05, -0.02, length((p - vec3(-0.15, mix(0.17, 0.24, uCat), -0.17)) * vec3(1.0, 0.9, 0.8)) - mix(0.085, 0.13, uCat) + wob * 0.06) * (1.0 - head);
  float tip = max(smoothstep(0.27, 0.30, p.y) * step(0.24, p.x) * (1.0 - uCat), smoothstep(0.12, 0.16, p.z) * step(0.245, p.x) * uCat) * (1.0 - head);
  return mix(black, white, max(max(max(muzzle, blaze), max(bib, paws)), max(patch_, tip)));
}

void main() {
  vec3 N = normalize(vNor), V = normalize(uEye - vWorld), L = normalize(SUN);
  float nv = clamp(dot(N, V), 0.0, 1.0);
  if (uPuff > 0.5) { outColor = vec4(finish(vec3(0.97) * (0.72 + 0.28 * dot(N, L))), 1.0); return; }

  // Head space, matching HEADS in scripts/bake-cats.mjs.
  float tilt = mix(0.62, 0.60, uCat), hs = mix(1.0, 1.04, uCat);
  vec3 hc = mix(vec3(0.0, 0.375, 0.07), vec3(0.0, 0.69, 0.09), uCat), d0 = vObj - hc;
  float ct = cos(tilt), st = sin(tilt);
  vec3 q = vec3(d0.x, d0.y * ct - d0.z * st, d0.y * st + d0.z * ct) / hs;
  float head = smoothstep(0.02, -0.02, length(q * vec3(0.92, 1.0, q.z > 0.0 ? 0.78 : 0.95)) - 0.215);
  head = max(head, smoothstep(0.10, 0.12, q.y) * step(-0.2, q.z));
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
    if (strand + clump * 0.22 < 0.24 + vLayer * 0.42) discard;
    c *= mix(0.74, 1.08, vLayer) * mix(0.90, 1.08, strand);
    float rim = pow(1.0 - nv, 2.2) * vLayer;
    vec3 col = c * lit + (0.30 * c + 0.035) * rim * (0.5 + light);
    outColor = vec4(finish(col), 1.0);
    return;
  }

  float grain = noise(vObj * vec3(235.0, 96.0, 150.0));
  vec3 col = c * lit * mix(0.80, 1.0, grain);

  if (head > 0.5) {
    // Inner ears.
    float inner = smoothstep(0.135, 0.165, q.y) * smoothstep(-0.034, -0.012, q.z) * smoothstep(0.0, 0.25, N.z);
    inner *= smoothstep(0.050, 0.030, abs(u - 0.116 - (q.y - 0.12) * 0.30) + max(q.y - 0.16, 0.0) * 0.28);
    col = mix(col, lin(vec3(0.95, 0.66, 0.62)) * lit * 0.95, inner);
    float front = smoothstep(0.08, 0.11, q.z);
    float px = 0.0035;
    // Mouth and nose.
    vec2 m = vec2(u - 0.021, q.y + 0.066);
    float lip = max(abs(length(m) - 0.021) - 0.0032, m.y);
    lip = min(lip, max(u - 0.0026, abs(q.y + 0.056) - 0.012));
    col = mix(col, lin(vec3(0.34, 0.17, 0.15)) * lit, smoothstep(px, -px, lip) * front);
    float nose = max(u * 0.80 - (q.y + 0.050) * 0.72 - 0.001, q.y + 0.021);
    vec3 pink = uOwner > 0.0 ? lin(vec3(0.90, 0.47, 0.44)) : lin(vec3(0.88, 0.52, 0.54));
    col = mix(col, pink * lit + 0.30 * pow(max(dot(reflect(-V, N), L), 0.0), 18.0), smoothstep(px, -px, nose) * smoothstep(0.17, 0.18, q.z));

    // Eyes: almond opening, iris, deep pupil, wet highlight.
    vec2 e = vec2(u - 0.081, q.y - 0.018);
    e = mat2(0.966, -0.259, 0.259, 0.966) * e; // outer corners lift
    float ry = mix(0.045, 0.040, uCat) * (1.0 - 0.96 * uBlink);
    float eye = (length(e / vec2(0.048, ry)) - 1.0) * min(ry, 0.045);
    float zone = smoothstep(0.075, 0.095, q.z);
    col = mix(col, lin(vec3(0.13, 0.09, 0.08)), smoothstep(0.0085, 0.0045, eye) * zone);
    vec2 g = vec2(u - 0.079, q.y - 0.017);
    float r = length(g);
    vec3 iris = uOwner > 0.0 ? mix(lin(vec3(0.62, 0.78, 0.30)), lin(vec3(0.30, 0.52, 0.20)), smoothstep(0.012, 0.045, r))
                             : mix(lin(vec3(1.0, 0.84, 0.30)), lin(vec3(0.86, 0.55, 0.12)), smoothstep(0.012, 0.045, r));
    iris *= 0.82 + 0.30 * smoothstep(0.03, -0.03, g.y);
    float pupil = length(g / vec2(0.0255, 0.031)) - 1.0;
    vec3 ball = mix(iris, vec3(0.004), smoothstep(0.10, -0.06, pupil));
    ball *= mix(0.55, 1.0, smoothstep(0.036, 0.012, g.y)); // lid shadow
    vec2 hl = vec2(q.x - sign(q.x) * 0.079, q.y - 0.017);
    ball += smoothstep(0.0115, 0.0085, length(hl - vec2(-0.012, 0.015)));
    ball += 0.55 * smoothstep(0.0065, 0.004, length(hl - vec2(0.013, -0.013)));
    col = mix(col, ball, smoothstep(px, -px, eye) * zone);
  }
  outColor = vec4(finish(col), 1.0);
}`;
