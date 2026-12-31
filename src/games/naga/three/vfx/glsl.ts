/** GLSL ES 3.00. The two sheets are painted once by the graphics chip when the effects start, so they cost no download. */
const noise = /* glsl */ `
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float cloud(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1 + 7.0) * 0.3 + noise(p * 4.3 + 3.0) * 0.15; }`;
export const flat_ = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
out vec2 vUv;
void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

/** Sixteen sprites, four by four. Red: how deep inside the shape (0 outside), which also says what is eaten away first. Green: how light the paint is. */
export const sprites = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv; out vec4 outColor;
${noise}
// One tongue of fire: round below, a bent tip above.
float tongue(vec2 p, vec2 at, float tall, float wide, float bend, float k) {
  vec2 q = p - at; float t = q.y / tall; if (t < 0.0 || t > 1.0) return 0.0;
  q.x -= bend * t * t + 0.10 * sin(t * 5.0 + k * 1.571) * t;
  float w = wide * 2.05 * sqrt(t) * pow(1.0 - t, 0.85);
  return clamp(1.0 - abs(q.x) / max(w, 1e-3), 0.0, 1.0) * smoothstep(0.0, 0.12, t);
}
float join(float a, float b) { float h = clamp(0.5 + 0.5 * (a - b) / 0.22, 0.0, 1.0); return mix(b, a, h) + 0.22 * h * (1.0 - h); }
// One body of fire with a tall tip and two short ones, bright and full below, thin and deep in colour above.
vec2 flame(vec2 p, float k) {
  p.x += (noise(vec2(p.x * 1.6 + k * 3.0, p.y * 2.2 - k * 0.9)) - 0.5) * 0.30 * smoothstep(-0.7, 0.6, p.y);
  float s = mod(k, 2.0) * 2.0 - 1.0, h = tongue(p, vec2(0.0, -0.92), 1.84, 0.60, 0.20 * s, k);
  h = join(h, tongue(p, vec2(-0.17 * s, -0.76), 1.06, 0.34, -0.36 * s, k + 1.0) - 0.04); h = join(h, tongue(p, vec2(0.20 * s, -0.72), 0.74, 0.30, 0.28 * s, k + 2.0) - 0.04);
  float full = clamp((h - 0.056) / 0.944, 0.0, 1.0);
  // It burns out from below: the root goes first, the tips fly off last.
  h = clamp(min(full * 2.4, 1.0) * mix(0.42, 1.0, smoothstep(-0.95, 0.35, p.y)) - 0.38 * smoothstep(0.0, 0.3, full) * cloud(p * 2.8 + k * 5.0), 0.0, 1.0) * smoothstep(0.0, 0.08, full);
  return vec2(h, clamp(pow(full, 0.75) * (1.20 - 0.66 * smoothstep(-0.75, 0.70, p.y)) + 0.10, 0.0, 1.0));
}
// A cloud built from balls, lit from the upper left like everything on the hill.
vec2 puff(vec2 p, float k) {
  p += (vec2(cloud(p * 2.2 + k), cloud(p * 2.2 + 9.0 + k)) - 0.5) * 0.30;
  float best = 0.0, light = 0.5;
  for (int i = 0; i < 6; i++) {
    float f = float(i), a = f * 2.4 + k * 1.3, far = i == 0 ? 0.0 : 0.36 + 0.10 * hash(vec2(f, k)), r = i == 0 ? 0.56 : 0.32 + 0.14 * hash(vec2(k, f));
    vec2 q = p - far * vec2(cos(a), sin(a) * 0.86); float d = dot(q, q), z = sqrt(max(r * r - d, 0.0)), top = z + 0.12 * far;
    if (z > 0.0 && top > best) { best = top; light = dot(vec3(q, z) / r, normalize(vec3(-0.55, 0.72, 0.42))) * 0.5 + 0.5; }
  }
  return vec2(clamp(best * 1.75 - 0.42 * cloud(p * 3.6 + k), 0.0, 1.0), clamp(mix(0.30, 0.86, smoothstep(0.22, 0.92, light - 0.12 * p.y * -1.0)) + 0.10 * (cloud(p * 5.0) - 0.5), 0.0, 1.0));
}
float spike(vec2 p, vec4 arm) { vec2 q = vec2(abs(p.x) / (p.x > 0.0 ? arm.x : arm.y), abs(p.y) / (p.y > 0.0 ? arm.z : arm.w)); return 1.0 - pow(pow(q.x, 0.46) + pow(q.y, 0.46), 1.0); }
void main() {
  vec2 cell = floor(vUv * 4.0), p = fract(vUv * 4.0) * 2.0 - 1.0; float n = cell.x + cell.y * 4.0, r = length(p), a = atan(p.y, p.x), h = 0.0, g = 0.0;
  if (n < 3.5) { vec2 v = flame(p, n); h = v.x; g = v.y; }
  else if (n < 5.5) { vec2 v = puff(p, n - 3.0); h = v.x; g = v.y; }
  else if (n < 6.5) { // a splinter with one bright side
    vec2 q = p; q.x += 0.05 * q.y; float w = 0.27 * (q.y > -0.25 ? (0.9 - q.y) / 1.15 : (q.y + 0.88) / 0.63); h = clamp((w - abs(q.x)) * 5.0, 0.0, 1.0);
    g = q.x < 0.03 + 0.05 * q.y ? 0.95 : 0.42; if (q.y < -0.25 - q.x * 0.6) g *= 0.72;
  } else if (n < 7.5) { float c = 1.0 - (pow(abs(p.x * 1.25 + p.y * 0.2), 1.3) + pow(abs(p.y), 1.3)) / 0.72; h = clamp(c, 0.0, 1.0); g = clamp(c * 1.6, 0.0, 1.0); }
  else if (n < 8.5) { // a glint: four uneven arms, two short ones across
    float c = -0.7071, s = 0.7071; vec2 q = mat2(c, s, -s, c) * p;
    h = clamp(max(spike(p, vec4(0.70, 0.56, 0.98, 0.78)) * 2.4, max(spike(q, vec4(0.36, 0.30, 0.34, 0.42)) * 1.9, 1.0 - r / 0.24)), 0.0, 1.0); g = clamp(h * 1.5, 0.0, 1.0);
  } else if (n < 9.5) { // a ring from one stroke of a dry brush
    float w = 0.095 + 0.045 * sin(a + 0.8) + 0.02 * sin(a * 3.0); h = clamp(1.0 - abs(r - 0.76) / w, 0.0, 1.0) * (0.62 + 0.38 * noise(vec2(sin(a) * 2.0 + 5.0, r * 30.0))); g = clamp(h * 1.4, 0.0, 1.0);
  } else if (n < 10.5) { // a petal, folded along its middle
    float t = (p.y + 0.88) / 1.76, mid = p.x - 0.16 * sin(t * 3.0), w = 1.12 * pow(clamp(t, 0.0, 1.0), 0.75) * pow(clamp(1.0 - t, 0.0, 1.0), 0.42) * (1.0 - 0.25 * smoothstep(0.86, 1.0, t) * smoothstep(0.12, 0.0, abs(mid)));
    h = clamp((w - abs(mid)) * 4.0, 0.0, 1.0) * step(0.0, t) * step(t, 1.0); g = clamp(0.35 + 0.55 * t + (mid < 0.0 ? 0.16 : -0.10) - 0.35 * smoothstep(0.035, 0.0, abs(mid)) * (1.0 - t), 0.0, 1.0);
  } else if (n < 11.5) { // a dragon's scale: a shield with a ridge and growth lines
    float t = (p.y + 0.86) / 1.70, w = 0.92 * pow(clamp(t, 0.0, 1.0), 0.62) * sqrt(clamp(1.0 - t * t * t, 0.0, 1.0)); h = clamp((w - abs(p.x)) * 4.0, 0.0, 1.0) * step(0.0, t) * step(t, 1.0);
    float rib = abs(fract((t - 0.35 * abs(p.x)) * 4.0) - 0.5); g = clamp((p.x < 0.0 ? 0.74 : 0.40) + 0.16 * t + 0.35 * smoothstep(0.07, 0.0, abs(p.x)) - 0.22 * smoothstep(0.12, 0.0, rib), 0.0, 1.0);
  } else if (n < 12.5) { // a drop with a wet light on it
    float t = (p.y + 0.80) / 1.68; vec2 q = p - vec2(0.0, -0.28); float w = q.y < 0.0 ? sqrt(max(0.27 - q.y * q.y, 0.0)) : 0.52 * pow(clamp(1.0 - q.y / 1.16, 0.0, 1.0), 1.35);
    h = clamp((w - abs(p.x)) * 3.6, 0.0, 1.0) * step(-0.80, p.y); g = clamp(0.40 + 0.22 * h - 0.32 * smoothstep(-0.1, 0.4, p.x) + smoothstep(0.17, 0.10, length((p - vec2(-0.17, -0.18)) * vec2(1.3, 0.8))), 0.0, 1.0) * step(-1.0, t);
  } else if (n < 13.5) { h = pow(clamp(1.0 - r / 0.98, 0.0, 1.0), 1.7); g = clamp(h * 1.2 + 0.12, 0.0, 1.0); }
  else if (n < 14.5) { // a spark in flight: a head and a thin tail
    float t = (p.y + 0.94) / 1.88, w = 0.22 * pow(clamp(t, 0.0, 1.0), 1.5) * pow(clamp(1.0 - t, 0.0, 1.0), 0.42) * 1.9; h = clamp(1.0 - abs(p.x) / max(w, 1e-3), 0.0, 1.0) * step(0.02, t) * step(t, 0.99); g = clamp(h * (0.45 + 0.9 * t), 0.0, 1.0);
  } else { // the sweep of a claw or a wing
    vec2 q = p - vec2(0.0, -0.34); float d = length(q), e = length(q - vec2(0.0, -0.20)); float in_ = min((0.92 - d) / 0.20, (e - 0.84) / 0.20); h = clamp(in_ * 2.4, 0.0, 1.0) * smoothstep(-0.2, 0.1, q.y); h *= 0.6 + 0.4 * noise(vec2(a * 2.0, d * 30.0)); g = clamp(h * 1.4, 0.0, 1.0);
  }
  vec2 rim = smoothstep(1.0, 0.94, abs(p)); outColor = vec4(h * rim.x * rim.y, g, 0.0, 1.0);
}`;

/** What lies on the ground. Red: the guild's ring, a dragon round its hill. Green: cracks. Blue: streaks. Alpha: what stands inside the ring. */
export const grounds = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv; out vec4 outColor;
${noise}
float fill(float d) { return smoothstep(0.006, -0.006, d); }
float tri(vec2 p, vec2 a, vec2 b, vec2 c) { vec2 e0 = b - a, e1 = c - b, e2 = a - c, v0 = p - a, v1 = p - b, v2 = p - c; float s = sign(e0.x * e2.y - e0.y * e2.x);
  vec2 q0 = v0 - e0 * clamp(dot(v0, e0) / dot(e0, e0), 0.0, 1.0), q1 = v1 - e1 * clamp(dot(v1, e1) / dot(e1, e1), 0.0, 1.0), q2 = v2 - e2 * clamp(dot(v2, e2) / dot(e2, e2), 0.0, 1.0);
  vec2 d = min(min(vec2(dot(q0, q0), s * (v0.x * e0.y - v0.y * e0.x)), vec2(dot(q1, q1), s * (v1.x * e1.y - v1.y * e1.x))), vec2(dot(q2, q2), s * (v2.x * e2.y - v2.y * e2.x))); return -sqrt(d.x) * sign(d.y); }
float dragon(vec2 p) {
  float r = length(p), a = fract((atan(p.y, p.x) - 1.15) / 6.28318), R = 0.78, on = smoothstep(0.05, 0.06, a);
  float w = mix(0.004, 0.062, smoothstep(0.04, 0.75, a)) * (1.0 - 0.25 * smoothstep(0.9, 1.0, a)), c = fill(abs(r - R) - w) * on * step(a, 0.985);
  // Scales along the belly, a crest along the back.
  c *= 1.0 - 0.85 * fill(abs(r - R + w * 0.30) - 0.006) * step(0.25, a);
  c *= 1.0 - 0.85 * smoothstep(0.10, 0.05, abs(fract(a * 58.0) - 0.5)) * step(r, R - w * 0.30) * step(0.25, a);
  float k = a * 34.0, tooth = fract(k), tall = 0.085 * smoothstep(0.12, 0.6, a) * (1.0 - smoothstep(0.93, 0.95, a));
  c = max(c, fill(r - (R + w + 0.012 + tall * (1.0 - tooth))) * step(R + w + 0.012, r) * step(0.12, a) * step(tooth, 0.92));
  // The head, looking after its own tail.
  float th = 1.15 - 0.03; vec2 out_ = vec2(cos(th), sin(th)), fwd = vec2(-out_.y, out_.x), q = p - out_ * R; q = vec2(dot(q, fwd), dot(q, out_));
  float head = min(length(q / vec2(0.125, 0.082)) - 1.0, length((q - vec2(0.12, -0.012)) / vec2(0.10, 0.052)) - 1.0) * 0.07;
  head = min(head, tri(q, vec2(-0.02, 0.05), vec2(-0.09, 0.03), vec2(-0.21, 0.155))); head = min(head, tri(q, vec2(-0.05, -0.05), vec2(-0.11, -0.02), vec2(-0.20, -0.125))); head = min(head, tri(q, vec2(0.17, 0.02), vec2(0.21, 0.02), vec2(0.185, 0.075)));
  c = max(c * smoothstep(0.0, 0.02, head), fill(head)); c *= 1.0 - fill(length((q - vec2(0.025, 0.022)) * vec2(0.75, 1.3)) - 0.020); c *= 1.0 - fill(abs(q.y + 0.026 - 0.12 * (q.x - 0.13)) - 0.005) * step(0.09, q.x);
  return c;
}
float hillmark(vec2 p) {
  float r = length(p), c = fill(abs(r - 0.615) - 0.009);
  // Three cave mouths looking in at one egg.
  for (int i = 0; i < 3; i++) {
    float t = 1.5708 + float(i) * 2.0944; vec2 u = vec2(cos(t), sin(t)), q = vec2(dot(p, vec2(u.y, -u.x)), dot(p, u)) - vec2(0.0, 0.40);
    float arch = max(length(vec2(q.x, max(q.y, 0.0))) - 0.125, -q.y - 0.105);
    c = max(c, fill(abs(arch) - 0.012)); c = max(c, fill(arch + 0.055) * step(q.y, 0.03));
    float s = t + 1.0472; vec2 k = p - vec2(cos(s), sin(s)) * 0.47; k = vec2(dot(k, vec2(cos(s), sin(s))), dot(k, vec2(-sin(s), cos(s)))); c = max(c, fill((abs(k.x) / 0.085 + abs(k.y) / 0.034 - 1.0) * 0.04));
  }
  vec2 e = vec2(p.x, p.y + 0.015); e.y *= e.y > 0.0 ? 0.78 : 1.0; float egg = length(e) - 0.135; c = max(c, fill(egg));
  float zig = abs(p.y - 0.01 - 0.028 * (abs(fract(p.x * 13.0) - 0.5) * 4.0 - 1.0)) - 0.010; return c * (1.0 - fill(zig) * step(egg, 0.0));
}
float cracks(vec2 p) {
  float best = 0.0, r = length(p);
  for (int i = 0; i < 9; i++) {
    float f = float(i), a = (f + 0.55 * hash(vec2(f, 3.0))) * 0.698, far = 0.62 + 0.34 * hash(vec2(f, 8.0)); vec2 u = vec2(cos(a), sin(a)); float x = dot(p, u), y = dot(p, vec2(-u.y, u.x)); if (x < 0.0) continue;
    // Straight pieces between corners, as stone breaks.
    float s = x * 6.0, c0 = hash(vec2(floor(s), f)) - 0.5, c1 = hash(vec2(floor(s) + 1.0, f)) - 0.5, off = mix(c0, c1, fract(s)) * 0.19 * smoothstep(0.0, 0.2, x), w = 0.062 * pow(clamp(1.0 - x / far, 0.0, 1.0), 0.8);
    best = max(best, clamp(1.0 - abs(y - off) / max(w, 1e-3), 0.0, 1.0) * step(x, far));
    float x2 = x - 0.32 - 0.1 * hash(vec2(f, 5.0)), side = mod(f, 2.0) * 2.0 - 1.0, y2 = (y - side * x2 * 0.75) - (hash(vec2(floor(x2 * 9.0), f + 20.0)) - 0.5) * 0.02, w2 = 0.030 * clamp(1.0 - x2 / 0.34, 0.0, 1.0);
    if (x2 > 0.0) best = max(best, 0.9 * clamp(1.0 - abs(y2) / max(w2, 1e-3), 0.0, 1.0) * step(x2, 0.34));
  }
  return max(best, clamp(1.25 - r / 0.10, 0.0, 1.0));
}
void main() { vec2 p = vUv * 2.0 - 1.0; outColor = vec4(dragon(p), cracks(p), cloud(vUv * 9.0), hillmark(p)); }`;

export const particleVert = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec3 iAt;
layout(location = 2) in vec3 iShape;      // wide, tall, turn
layout(location = 3) in vec4 iPaint;      // sprite, eaten away, floor, softness
layout(location = 4) in vec4 iCore;       // and how solid
layout(location = 5) in vec4 iBody;       // and how much it adds
layout(location = 6) in vec4 iEdge;       // and how much it glows
uniform mat4 uViewProj;
uniform vec3 uRight, uUp;
uniform highp float uGlow;
out vec2 vUv; out float vHigh;
flat out vec4 vCore, vBody, vEdge; flat out vec2 vPaint;
void main() {
  float c = cos(iShape.z), s = sin(iShape.z); vec2 q = aPos * iShape.xy; q = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
  vec3 p = iAt + uRight * q.x + uUp * q.y;
  vUv = (vec2(mod(iPaint.x, 4.0), floor(iPaint.x * 0.25)) + aPos * 0.5 + 0.5) * 0.25;
  vHigh = clamp((p.y - iPaint.z) / max(0.16 * iShape.x, 0.02) + 0.35, 0.0, 4.0);
  vCore = iCore; vBody = iBody; vEdge = iEdge; vPaint = iPaint.yw;
  gl_Position = uViewProj * vec4(p, 1.0);
  // A flat picture of something round: test it as if it stood out towards the eye, or the ground would cut it in half.
  vec4 near = uViewProj * vec4(p + cross(uRight, uUp) * iShape.x * 0.7, 1.0); gl_Position.z = near.z / near.w * gl_Position.w;
  if (uGlow > 0.5 && iEdge.a < 0.01) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
}`;
/** Dark at the rim, the body's own colour, hot in the middle. */
const ramp = /* glsl */ `vec3 ramp(vec3 core, vec3 body, vec3 edge, float v) { return v < 0.45 ? mix(edge, body, smoothstep(0.08, 0.42, v)) : mix(body, core, smoothstep(0.56, 0.95, v)); }
vec4 lay(vec3 c, float a, float add, float glow, float v, float only) { return only > 0.5 ? vec4(c * a * glow * (0.35 + 0.65 * v), 0.0) : vec4(c * a, a * (1.0 - add)); }`;
export const particleFrag = /* glsl */ `#version 300 es
precision mediump float;
in highp vec2 vUv; in float vHigh;
flat in vec4 vCore, vBody, vEdge; flat in vec2 vPaint;
uniform sampler2D uSheet; uniform highp float uGlow;
out vec4 outColor;
${ramp}
void main() {
  vec2 t = texture(uSheet, vUv).rg; float in_ = t.r - vPaint.x, soft = max(vPaint.y, fwidth(t.r));
  float a = smoothstep(0.0, soft, in_) * vCore.a * clamp(vHigh, 0.0, 1.0);
  if (a < 0.004) discard;
  float v = t.g * (0.25 + 0.75 * smoothstep(0.0, 0.16, in_));
  outColor = lay(ramp(vCore.rgb, vBody.rgb, vEdge.rgb, v), a, vBody.a, vEdge.a, v, uGlow);
}`;

export const decalVert = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec3 iAt;
layout(location = 2) in vec3 iShape;      // radius, time 0..1, turn
layout(location = 3) in vec4 iPaint;      // kind, how far open
layout(location = 4) in vec4 iCore;
layout(location = 5) in vec4 iBody;
layout(location = 6) in vec4 iEdge;
uniform mat4 uViewProj;
uniform vec3 uEye;
out vec2 vP;
flat out vec4 vCore, vBody, vEdge; flat out vec3 vPaint;
void main() {
  float c = cos(iShape.z), s = sin(iShape.z); vP = aPos; vec2 q = aPos * iShape.x;
  vec3 p = iAt + vec3(q.x * c - q.y * s, 0.0, -(q.x * s + q.y * c));
  vCore = iCore; vBody = iBody; vEdge = iEdge; vPaint = vec3(iPaint.x, iShape.y, iPaint.y);
  // Seen where it lies, but tested as if a little nearer, so bumps in the ground do not bite into it.
  vec4 near = uViewProj * vec4(p + normalize(uEye - p) * 0.10, 1.0); gl_Position = uViewProj * vec4(p, 1.0); gl_Position.z = near.z / near.w * gl_Position.w;
}`;
export const decalFrag = /* glsl */ `#version 300 es
precision highp float;
in vec2 vP;
flat in vec4 vCore, vBody, vEdge; flat in vec3 vPaint;
uniform sampler2D uSheet; uniform highp float uGlow;
out vec4 outColor;
${ramp}
void main() {
  float r = length(vP); if (r > 1.0) discard;
  float kind = vPaint.x, t = vPaint.y, a = 0.0, v = 0.0, off = 1.0 - smoothstep(0.55, 1.0, t); vec2 u = vP / max(r, 1e-3);
  if (kind < 0.5 || kind > 4.5) {
    // A front that runs out: sharp ahead, torn into streaks behind, thinner as it goes.
    float lobe = kind > 4.5 ? 0.09 * sin(atan(vP.y, vP.x) * 9.0) : 0.0, tear = texture(uSheet, u * 0.21 + 0.5 + vP * 0.05).b, w = mix(0.46, 0.10, t), front = 0.95 + lobe - r;
    float body = front / w + (tear - 0.5) * 1.5 * smoothstep(0.02, 0.4, front); a = smoothstep(0.0, 0.035, front) * smoothstep(1.0, 0.72, body) * (1.0 - smoothstep(0.35, 1.0, t)); v = (1.0 - smoothstep(0.0, 0.85, body)) * smoothstep(0.0, 0.07, front);
  } else if (kind < 1.5) {
    float h = texture(uSheet, vP * 0.5 + 0.5).g, open = smoothstep(0.0, 0.18, t), shut = smoothstep(0.35, 1.0, t), reach = smoothstep(open * 1.15, open * 1.15 - 0.2, r), m = h - shut * 0.95;
    a = smoothstep(0.0, 0.10, m) * reach; v = m * 1.9; float halo = reach * pow(max(1.0 - r, 0.0), 1.6) * 0.42 * (1.0 - shut); a = max(a, halo * step(a, halo)); if (a <= halo) v = 0.5;
  } else if (kind < 2.5) {
    vec4 s = texture(uSheet, vP * 0.5 + 0.5); float way = fract((atan(vP.y, vP.x) - 1.44) / 6.28318), drawn = smoothstep(0.0, 0.42, t) * 1.12, run = smoothstep(drawn, drawn - 0.10, way), tip = run * smoothstep(drawn - 0.22, drawn - 0.02, way) * step(drawn, 1.11);
    float in_ = s.a * smoothstep(0.22, 0.50, t - r * 0.12), ink = max(s.r * run, in_), wear = smoothstep(0.62, 1.0, t); ink *= smoothstep(wear * 1.1 - 0.12, wear * 1.1, s.b + 0.02);
    float halo = 0.10 * smoothstep(1.0, 0.55, r) * smoothstep(0.0, 0.3, t) * (1.0 - wear); // The same drawing, blurred, lies dark behind the lines and keeps them clear on pale stone.
    vec4 far = texture(uSheet, vP * 0.5 + 0.5, 2.6); float dark = 0.62 * smoothstep(0.05, 0.45, max(far.r * run, far.a * smoothstep(0.22, 0.50, t - r * 0.12))) * (1.0 - wear);
    a = max(ink, max(dark, halo)); v = mix(dark > halo ? 0.05 : 0.30, 0.58 + 0.4 * tip + 0.12 * s.b, ink);
  } else if (kind < 3.5) { float f = pow(1.0 - r, 1.6); a = f * smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.25, 1.0, t)); v = 0.28 + 0.62 * f; }
  else {
    // Chosen: a thin ring closes in on the place, four claws hold it, then it lets go.
    float line = 1.0 - smoothstep(0.018, 0.034, abs(r - 0.86)), q = abs(fract(atan(vP.y, vP.x) / 1.5708) - 0.5) * 2.0, claw = smoothstep(0.02, -0.02, abs(r - 0.79) - 0.13 * max(q - 0.72, 0.0) / 0.28); float under = 0.55 * (1.0 - smoothstep(0.03, 0.085, abs(r - 0.86))), top = max(line, claw), on = smoothstep(0.0, 0.10, t) * off; a = max(top, under) * on; v = mix(0.05, 0.58 + 0.3 * claw, top);
    float in_ = 0.16 * smoothstep(0.2, 0.86, r) * step(r, 0.86) * off; if (in_ > a) { a = in_; v = 0.4; }
  }
  a *= vCore.a; if (a < 0.004) discard;
  outColor = lay(ramp(vCore.rgb, vBody.rgb, vEdge.rgb, v), a, vBody.a, vEdge.a, v, uGlow);
}`;

export const trailVert = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aAt;         // across, along, gone
layout(location = 2) in vec4 aCore;
layout(location = 3) in vec4 aBody;
layout(location = 4) in vec4 aEdge;
uniform mat4 uViewProj;
out vec3 vAt; flat out vec4 vCore, vBody, vEdge;
void main() { vAt = aAt; vCore = aCore; vBody = aBody; vEdge = aEdge; gl_Position = uViewProj * vec4(aPos, 1.0); }`;
export const trailFrag = /* glsl */ `#version 300 es
precision highp float;
in vec3 vAt; flat in vec4 vCore, vBody, vEdge;
uniform highp float uGlow;
out vec4 outColor;
${noise}
${ramp}
void main() {
  // Full near the head, drawn out to dry bristles at the tail.
  float nose = max(vAt.y - 0.86, 0.0) / 0.14, w = pow(vAt.y, 0.85) * sqrt(max(1.0 - nose * nose, 0.0)), x = abs(vAt.x), dry = noise(vec2(vAt.x * 5.0, vAt.y * 3.0)) * (1.0 - vAt.y);
  float in_ = 1.0 - x / max(w, 1e-3) - dry * 0.9 - vAt.z * 0.8, a = smoothstep(0.0, 0.16, in_) * smoothstep(0.0, 0.25, vAt.y) * vCore.a; if (a < 0.004) discard;
  float v = clamp(in_ * 1.25 * (0.35 + 0.65 * vAt.y), 0.0, 1.0);
  outColor = lay(ramp(vCore.rgb, vBody.rgb, vEdge.rgb, v), a, vBody.a, vEdge.a, v, uGlow);
}`;

export const pieceVert = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
layout(location = 2) in float aPaint;
layout(location = 3) in vec4 iAt;         // and size
layout(location = 4) in vec4 iTurn;
layout(location = 5) in vec4 iLight;      // and how much it shines
layout(location = 6) in vec4 iBase;       // and how much light comes through
layout(location = 7) in vec4 iDark;
uniform mat4 uViewProj;
out vec3 vNor, vWorld; out float vPaint;
flat out vec4 vLight, vBase, vDark;
vec3 turn(vec3 v) { return v + 2.0 * cross(iTurn.xyz, cross(iTurn.xyz, v) + iTurn.w * v); }
void main() { vNor = turn(aNor); vWorld = iAt.xyz + turn(aPos) * iAt.w; vPaint = aPaint; vLight = iLight; vBase = iBase; vDark = iDark; gl_Position = uViewProj * vec4(vWorld, 1.0); }`;
export const pieceFrag = /* glsl */ `#version 300 es
precision highp float;
in vec3 vNor, vWorld; in float vPaint;
flat in vec4 vLight, vBase, vDark;
uniform vec3 uEye, uSun, uFill;
out vec4 outColor;
void main() {
  vec3 N = normalize(vNor), V = normalize(uEye - vWorld), L = normalize(vec3(-0.55, 0.70, 0.46)); float d = dot(N, L) * 0.5 + 0.5, face = max(dot(N, V), 0.0);
  // Three washes with firm steps between them, like the figures.
  vec3 own = mix(vBase.rgb, vLight.rgb, vPaint), c = mix(mix(vDark.rgb, own, 0.30) * uFill, own * uSun, smoothstep(0.34, 0.60, d)); c = mix(c, mix(own, vLight.rgb, 0.75) * uSun, smoothstep(0.76, 0.90, d) * 0.8);
  c += vLight.rgb * vLight.a * (pow(max(dot(reflect(-L, N), V), 0.0), 14.0) + 0.25 * pow(max(dot(N, normalize(vec3(0.7, 0.35, -0.5))), 0.0), 3.0));
  c = mix(c, vLight.rgb, vBase.a * (1.0 - face) * 0.8); c = mix(c, vDark.rgb * 0.8, 0.55 * pow(1.0 - face, 4.0) * (1.0 - vBase.a));
  outColor = vec4(c, 1.0);
}`;
/** The soft shadow under a falling piece. */
export const shadeFrag = /* glsl */ `#version 300 es
precision mediump float;
in highp vec2 vP; flat in vec4 vCore, vBody, vEdge; flat in highp vec3 vPaint;
out vec4 outColor;
void main() { float a = smoothstep(1.0, 0.2, length(vP)) * vCore.a; outColor = vec4(vCore.rgb * a, a); }`;
