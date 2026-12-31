/** GLSL ES 3.00. Colours are authored in sRGB and lit in (approximately) linear space, like the cats. */
const common = /* glsl */ `
precision highp float;
precision highp int;
uniform vec3 uEye, uBg;
uniform float uPeak;                       // top of the tower: nothing above it can throw a shadow
uniform sampler2D uSolid;                  // what is built, one 26x26 slice per level, 8 slices across
const vec3 SUN = normalize(vec3(-0.50, 0.95, 0.42));
const float LEVEL = 0.86;
vec3 lin(vec3 c) { return c * c; }
vec3 finish(vec3 c) { c = c / (1.0 + max(max(c.r, max(c.g, c.b)) - 0.92, 0.0)); return sqrt(max(c, 0.0)); }
float rrect(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float slice(vec2 c, float s) { return texture(uSolid, (vec2(mod(s, 8.0), floor(s / 8.0)) * 26.0 + c) / vec2(208.0, 130.0)).r; }
/** How solid the tower is around a point, smoothed between cells. */
float solid(vec3 p) {
  if (p.y > uPeak + 0.5) return 0.0;
  vec2 c = p.xz + 13.0; float y = p.y / LEVEL - 0.5;
  if (min(c.x, c.y) < 0.5 || max(c.x, c.y) > 25.5 || y < -0.99 || y > 38.0) return 0.0;
  float s = floor(y), t = y - s;
  return mix(s < 0.0 ? 0.0 : slice(c, s), slice(c, s + 1.0), t);
}
float sunlight(vec3 p, vec3 n) {
  float sh = 0.0; vec3 q = p + n * 0.42;
  for (int i = 1; i <= 9; i++) {
    vec3 s = q + SUN * (0.25 + 0.72 * float(i));
    if (s.y > uPeak + 0.5) break;
    sh += solid(s) * (i < 5 ? 0.62 : 0.42);
  }
  return 1.0 - 0.82 * smoothstep(0.12, 1.15, sh);
}
float corner(vec3 p, vec3 n) { return 1.0 - 0.42 * min(1.0, solid(p + n * 0.55) + 0.45 * solid(p + n * 1.15)); }
vec3 leafTint(float t) { return lin(t < 0.5 ? vec3(0.64, 0.84, 0.22) : t < 1.5 ? vec3(0.09, 0.53, 0.36) : vec3(0.90, 0.62, 0.18)); }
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
uniform vec4 uMap[16];                     // ground colour at each of the 8x8 holes
uniform vec4 uLit[16];                     // 1 = a staircase may start there
float hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
}
const float HALF = 12.9, LAND = 11.55, EDGE = 0.7, DEEP = 0.34;
float slab(vec3 p) { vec2 w = vec2(rrect(p.xz, vec2(HALF), EDGE) + 0.16, abs(p.y + DEEP) - DEEP + 0.16); return min(max(w.x, w.y), 0.0) + length(max(w, 0.0)) - 0.16; }
float groundAt(vec2 p) { vec2 k = clamp(floor((p + 10.5) / 3.0 + 0.5), 0.0, 7.0); int i = int(k.y) * 8 + int(k.x); return uMap[i / 4][i % 4]; }
/** Overlapping blades of grass, or leaf litter: one leaf per square of a turned grid. */
float leaves(vec2 p, float size, float slim) {
  p = mat2(0.8, 0.6, -0.6, 0.8) * p / size; vec2 id = floor(p), f = fract(p) - 0.5;
  float r = hash2(id), a = r * 6.283; f += (vec2(hash2(id + 7.1), hash2(id + 3.7)) - 0.5) * 0.4;
  f = mat2(cos(a), sin(a), -sin(a), cos(a)) * f;
  float d = length(vec2(f.x, f.y / slim)) - 0.42;
  return smoothstep(0.05, -0.05, d) * (0.45 + 0.55 * step(0.0, f.y)) * step(0.25, hash2(id + 1.3));
}
vec3 trayTop(vec2 p) {
  vec2 a = abs(p); float rim = max(a.x, a.y) - LAND;
  if (rim > 0.0) { // the raised hedge all round
    vec3 h = lin(vec3(0.13, 0.62, 0.30)) * (0.86 + 0.26 * leaves(p, 0.62, 0.5)) * (0.72 + 0.28 * smoothstep(0.0, 0.16, rim));
    return h;
  }
  // Patches with ragged, leafy borders. Greens grow over the gold path, so the path is what falls into shade.
  vec2 warp = vec2(noise2(p * 0.9), noise2(p * 0.9 + 19.0)) * 0.9 + vec2(noise2(p * 5.0 + 5.0), noise2(p * 5.0 + 31.0)) * 0.42 - 0.66;
  float t = groundAt(p + warp), lit = groundAt(p + warp - vec2(-0.13, 0.13));
  vec3 col;
  if (t < 0.5) col = lin(mix(vec3(0.58, 0.77, 0.20), vec3(0.72, 0.87, 0.32), leaves(p, 0.42, 0.34) * 0.8 + 0.25 * leaves(p + 3.3, 0.55, 0.3)));
  else if (t < 1.5) col = lin(mix(vec3(0.03, 0.36, 0.26), vec3(0.10, 0.53, 0.37), leaves(p, 0.60, 0.5) * 0.8 + 0.3 * leaves(p + 5.1, 0.45, 0.45)));
  else {
    float grit = noise2(p * 2.3) * 0.6 + noise2(p * 9.0) * 0.4;
    col = lin(mix(vec3(0.72, 0.44, 0.14), vec3(0.87, 0.60, 0.25), grit));
    vec2 g = p / 1.1, id = floor(g), f = fract(g) - 0.5 - (vec2(hash2(id), hash2(id + 4.0)) - 0.5) * 0.6; float r = hash2(id + 9.0);
    if (r > 0.62) { float d = length(f * vec2(1.0, 1.4)) - 0.05 - 0.07 * r; col = mix(col, col * 0.55, smoothstep(0.05, 0.0, length((f - vec2(0.03, -0.02)) * vec2(1.0, 1.4)) - 0.05 - 0.07 * r)); col = mix(col, lin(vec3(0.86, 0.76, 0.62)), smoothstep(0.02, -0.02, d)); }
  }
  if (t > lit + 0.5 || (t < 0.5 && lit > 0.5 && lit < 1.5)) col *= 0.62;
  // Every square shows faintly, so an arch can be seen to cover four of them.
  vec2 e = abs(fract(p) - 0.5); // cell borders lie on whole numbers
  float line = smoothstep(0.035, 0.0, min(0.5 - e.x, 0.5 - e.y));
  col *= 1.0 - 0.15 * line;
  vec2 id = floor((p + 10.5) / 3.0 + 0.5), o = p + 10.5 - id * 3.0;
  float d = rrect(o, vec2(0.47), 0.07);
  int n = int(clamp(id.y, 0.0, 7.0)) * 8 + int(clamp(id.x, 0.0, 7.0));
  col = mix(col, lin(vec3(1.0, 0.98, 0.86)), 0.62 * uLit[n / 4][n % 4] * smoothstep(0.30, 0.24, rrect(o, vec2(0.47), 0.10))); // still: nothing here pulses
  if (d < 0.08) {
    vec3 pit = lin(vec3(0.02, 0.24, 0.15)) * (0.55 + 0.9 * smoothstep(-0.45, 0.45, o.y - o.x));
    float knob = length(o) - 0.27;
    pit *= 1.0 - 0.45 * smoothstep(0.12, 0.0, length(o - vec2(0.07, -0.05)) - 0.27);
    pit = mix(pit, lin(vec3(0.14, 0.62, 0.33)) * (1.0 + 0.5 * smoothstep(-0.09, 0.0, knob) * dot(normalize(o + 1e-4), normalize(SUN.xz))), smoothstep(0.02, -0.02, knob));
    col = mix(col, lin(vec3(0.93, 0.95, 0.84)), smoothstep(0.07, 0.05, d));
    col = mix(col, pit, smoothstep(0.02, -0.01, d));
  }
  return col * (0.78 + 0.22 * smoothstep(0.0, 0.35, -rim));
}
void main() {
  vec3 rd = normalize(uFwd + uRight * vNdc.x * uTan.x + uUp * vNdc.y * uTan.y);
  vec3 col = uBg, hit = uEye + rd * 200.0;
  if (rd.y < 0.0) {
    vec3 top = uEye - rd * (uEye.y / rd.y);
    if (rrect(top.xz, vec2(HALF), EDGE) < -0.16) {
      hit = top; vec3 n = vec3(0.0, 1.0, 0.0);
      col = trayTop(top.xz) * corner(top, n) * mix(0.46, 1.0, sunlight(top, n));
    } else {
      float t = (0.2 - uEye.y) / rd.y; bool on = false;
      for (int i = 0; i < 26; i++) { float d = slab(uEye + rd * t); if (d < 0.006) { on = true; break; } t += d; if (d > 3.0) break; }
      if (on) {
        hit = uEye + rd * t; vec2 e = vec2(0.01, 0.0);
        vec3 n = normalize(vec3(slab(hit + e.xyy) - slab(hit - e.xyy), slab(hit + e.yxy) - slab(hit - e.yxy), slab(hit + e.yyx) - slab(hit - e.yyx)));
        col = lin(vec3(0.10, 0.52, 0.26)) * (0.62 + 0.40 * clamp(dot(n, SUN), 0.0, 1.0));
      } else {
        hit = uEye + rd * ((-2.0 * DEEP - uEye.y) / rd.y);
        float d = rrect(hit.xz - vec2(0.75, -0.5), vec2(HALF), EDGE);
        col = uBg * mix(vec3(0.46, 0.55, 0.60), vec3(1.0), smoothstep(-0.8, 1.5, d));
      }
    }
  }
  vec4 c = uViewProj * vec4(hit, 1.0);
  gl_FragDepth = clamp(c.z / c.w * 0.5 + 0.5, 0.0, 1.0);
  outColor = vec4(finish(col), 1.0);
}`;

export const pieceVert = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec4 aPos;         // position / 4, occlusion
layout(location = 1) in vec4 aNor;
layout(location = 2) in vec4 iPos;         // world position, scale
layout(location = 3) in vec4 iPose;        // yaw, stretch, spare, spare
layout(location = 4) in vec4 iLook;        // colour, 1 = still being planned, how solid, spare
uniform mat4 uViewProj;
out vec3 vWorld, vNor, vObj, vObjN;
out float vAo;
flat out vec4 vLook;
void main() {
  vec3 p = aPos.xyz * 4.0, n = aNor.xyz;
  vObj = p; vObjN = n; vAo = aPos.w; vLook = iLook;
  float wide = 1.0 / sqrt(max(iPose.y, 0.3));
  p *= vec3(wide, iPose.y, wide); n = normalize(n / vec3(wide, iPose.y, wide));
  float c = cos(iPose.x), s = sin(iPose.x);
  p.xz = mat2(c, s, -s, c) * p.xz; n.xz = mat2(c, s, -s, c) * n.xz;
  p = p * iPos.w + iPos.xyz;
  vWorld = p; vNor = normalize(n);
  gl_Position = uViewProj * vec4(p, 1.0);
}`;

export const pieceFrag = /* glsl */ `#version 300 es
${common}
in vec3 vWorld, vNor, vObj, vObjN;
in float vAo;
flat in vec4 vLook;
out vec4 outColor;
uniform float uKind;                       // 0 block, 1 arch, 2 leaves, 3 Lotong, 4 frog, 5 butterfly, 7 pot

float hash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float spot(vec2 p, vec2 c, vec2 r) { return smoothstep(1.06, 0.94, length((p - c) / r)); }
vec3 clay(float c) { return lin(c < 0.5 ? vec3(0.80, 0.33, 0.17) : c < 1.5 ? vec3(0.90, 0.78, 0.58) : c < 2.5 ? vec3(0.66, 0.60, 0.53) : vec3(0.47, 0.22, 0.17)); }

vec3 lotong(vec3 p) {
  float u = abs(p.x); vec3 q = p - vec3(0.0, 0.86, 0.03);
  vec3 coat = lin(vec3(0.40, 0.41, 0.50)) * mix(0.86, 1.08, noise(p * vec3(60.0, 26.0, 60.0)));
  coat = mix(coat, lin(vec3(0.66, 0.66, 0.72)), smoothstep(0.10, 0.20, p.z) * smoothstep(0.20, 0.12, u) * smoothstep(0.60, 0.50, p.y) * step(0.12, p.y));
  coat = mix(coat, lin(vec3(0.25, 0.25, 0.32)), max(smoothstep(0.09, 0.07, p.y) * step(0.1, p.z), smoothstep(0.24, 0.27, p.z) * step(p.y, 0.46) * step(0.3, p.y)));
  if (p.y < 0.63) return coat;
  float front = smoothstep(0.08, 0.13, q.z); vec2 f = vec2(u, q.y);
  vec3 skin = lin(vec3(0.47, 0.46, 0.56)), white = lin(vec3(0.99, 0.98, 0.95)), ink = lin(vec3(0.11, 0.09, 0.13));
  vec3 c = mix(coat, skin, front * spot(f, vec2(0.075, -0.02), vec2(0.165, 0.165)));
  c = mix(c, white, front * spot(f, vec2(0.102, 0.012), vec2(0.088, 0.094)));                 // his spectacles
  c = mix(c, ink, front * spot(f, vec2(0.098, 0.004), vec2(0.049, 0.056)));
  c = mix(c, vec3(1.0), front * spot(vec2(q.x - sign(q.x) * 0.098, q.y), vec2(-0.014, 0.026), vec2(0.0165)));
  c = mix(c, white, front * spot(f, vec2(0.0, -0.118), vec2(0.080, 0.050)));                  // white lips
  c = mix(c, ink, front * spot(f, vec2(0.018, -0.076), vec2(0.011, 0.008)));
  vec2 m = vec2(u, q.y + 0.105);
  c = mix(c, ink, front * smoothstep(0.005, 0.002, abs(length(m) - 0.036)) * step(m.y, -0.012));
  return mix(c, lin(vec3(1.0, 0.62, 0.62)), 0.6 * front * spot(f, vec2(0.182, -0.085), vec2(0.036, 0.024)));
}
vec3 frog(vec3 p) {
  float u = abs(p.x); vec3 c = lin(vec3(0.86, 0.22, 0.52)) * mix(0.92, 1.06, noise(p * 14.0)), ink = lin(vec3(0.13, 0.07, 0.12));
  c = mix(c, lin(vec3(1.0, 0.66, 0.78)), smoothstep(0.10, 0.17, p.z) * smoothstep(0.30, 0.24, p.y + u * 0.2));
  vec3 e = vec3(u, p.yz) - vec3(0.125, 0.47, 0.12); float f = step(0.0, e.z);
  c = mix(c, lin(vec3(1.0, 0.97, 0.90)), f * spot(e.xy, vec2(0.004, 0.006), vec2(0.062, 0.064)));
  c = mix(c, ink, f * spot(e.xy, vec2(-0.004, 0.0), vec2(0.040, 0.046)));
  c = mix(c, vec3(1.0), f * spot(vec2(p.x - sign(p.x) * 0.121, e.y), vec2(-0.012, 0.022), vec2(0.014)));
  float smile = abs(p.y - 0.31 - 1.7 * p.x * p.x);
  c = mix(c, ink, step(0.15, p.z) * smoothstep(0.010, 0.005, smile) * step(u, 0.12));
  return mix(c, lin(vec3(1.0, 0.45, 0.50)), 0.7 * step(0.1, p.z) * spot(vec2(u, p.y), vec2(0.165, 0.335), vec2(0.026, 0.018)));
}
vec3 butterfly(vec3 p) {
  float u = abs(p.x), a = u * 0.82 + p.y * 0.57; vec3 ink = lin(vec3(0.24, 0.12, 0.10));
  if (u < 0.065 || p.z > 0.31) return ink;
  float front = length(vec2((a - 0.28) / 0.27, (p.z - 0.12) / 0.2)), back = length(vec2((a - 0.23) / 0.2, (p.z + 0.15) / 0.17));
  vec3 c = mix(lin(vec3(1.0, 0.50, 0.12)), lin(vec3(1.0, 0.80, 0.22)), smoothstep(0.9, 0.2, min(front, back)));
  c = mix(c, ink, smoothstep(0.80, 0.86, min(front, back)));
  return mix(c, vec3(1.0), max(spot(vec2(a, p.z), vec2(0.42, 0.20), vec2(0.032)), spot(vec2(a, p.z), vec2(0.32, -0.20), vec2(0.026))));
}

void main() {
  vec3 N = normalize(vNor), V = normalize(uEye - vWorld);
  vec3 c; float sheen = 0.05;
  if (uKind < 1.5) {
    // Smooth toy plastic. The two middle studs of an arch are a shade darker: nothing may stand there.
    c = clay(vLook.x);
    if (uKind > 0.5 && vObj.y > LEVEL + 0.02 && abs(vObj.x - 1.5) < 1.0) c *= 0.80;
    if (vObj.y > LEVEL + 0.02 && vObjN.y < 0.5) c *= 0.90;
    c *= 1.0 - 0.28 * smoothstep(0.10, 0.0, vObj.y);
    sheen = 0.34;
  } else if (uKind < 2.5) {
    float r = length(vObj.xz); c = leafTint(vLook.x) * mix(0.62, 1.16, smoothstep(0.05, 0.75, r));
    c = mix(c, c * 1.35, 0.5 * step(0.22, r) * smoothstep(0.35, 0.2, abs(vObjN.y - 0.7)));
    if (r < 0.215) c = leafTint(vLook.x) * (vObjN.y > 0.9 && r < 0.0 ? 0.55 : 0.92);
    sheen = 0.10;
  } else if (uKind < 3.5) c = lotong(vObj);
  else if (uKind < 4.5) { c = frog(vObj); sheen = 0.16; }
  else if (uKind < 5.5) c = butterfly(vObj);
  else {
    c = leafTint(2.0) * mix(0.86, 1.08, noise(vObj * vec3(3.0, 11.0, 3.0)));
    c *= 1.0 - 0.38 * smoothstep(0.05, 0.02, abs(vObj.y - 0.24)) - 0.38 * smoothstep(0.05, 0.02, abs(vObj.y - 0.58));
    sheen = 0.30;
  }

  float light = clamp((dot(N, SUN) + 0.30) / 1.30, 0.0, 1.0), sun = uKind > 2.5 && uKind < 6.5 ? mix(0.6, 1.0, sunlight(vWorld, vec3(0.0, 1.0, 0.0))) : sunlight(vWorld, N);
  float ao = vAo * (uKind > 2.5 && uKind < 6.5 ? 1.0 : corner(vWorld, N));
  vec3 sky = mix(vec3(0.36, 0.38, 0.32), vec3(0.64, 0.68, 0.72), N.y * 0.5 + 0.5);
  vec3 col = c * (sky * ao + vec3(0.80, 0.72, 0.60) * light * mix(0.12, 1.0, sun) * mix(0.6, 1.0, ao));
  col += sheen * mix(0.35, 1.0, sun) * pow(max(dot(N, normalize(SUN + V)), 0.0), 26.0) + sheen * 0.35 * pow(1.0 - max(dot(N, V), 0.0), 4.0);
  if (vLook.y > 0.5) col = mix(col, vec3(1.0), 0.20); // still being planned
  outColor = vec4(finish(col), vLook.z);
}`;
