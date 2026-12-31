/** GLSL ES 3.00. Everything is painted like a watercolour: flat washes, a cool shade, darker pigment at the edges, paper showing through. */
export const vert = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec4 aPos;         // position / 16, occlusion
layout(location = 1) in vec4 aNor;         // normal, paint
layout(location = 2) in vec4 iPos;         // world position, scale
layout(location = 3) in vec4 iPose;        // yaw, how solid, seed, sign on it
layout(location = 4) in vec3 iBody;
layout(location = 5) in vec3 iBelly;
layout(location = 6) in vec3 iTrim;
uniform mat4 uViewProj;
uniform highp float uKind;
out vec3 vWorld, vNor, vObj, vBody, vBelly, vTrim;
out float vAo, vPaint;
flat out vec4 vPose;
void main() {
  vec3 p = aPos.xyz * 16.0, n = aNor.xyz;
  vObj = p; vAo = aPos.w; vPaint = aNor.w; vPose = iPose; vBody = iBody; vBelly = iBelly; vTrim = iTrim;
  float c = cos(iPose.x), s = sin(iPose.x);
  p.xz = mat2(c, s, -s, c) * p.xz; n.xz = mat2(c, s, -s, c) * n.xz;
  p = p * iPos.w + iPos.xyz;
  vWorld = p; vNor = n;
  gl_Position = uKind > 4.5 ? vec4(vObj.xz * 2.0, 0.9999, 1.0) : uViewProj * vec4(p, 1.0);
}`;

export const frag = /* glsl */ `#version 300 es
precision highp float;
in vec3 vWorld, vNor, vObj, vBody, vBelly, vTrim;
in float vAo, vPaint;
flat in vec4 vPose;
out vec4 outColor;
uniform vec3 uEye, uBg;
uniform highp float uKind;                 // 0 painted figure, 1 the hill, 2 a sign, 3 a soft shadow, 4 a lit ring, 5 the far mountains
uniform vec3 uFar;                         // width over height, turn, how much of the height is sky
uniform sampler2D uSigns;
const vec3 SUN = normalize(vec3(-0.45, 0.85, 0.55));
const vec3 INK = vec3(0.23, 0.17, 0.24);

float hash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float cloud(vec3 p) { return noise(p) * 0.6 + noise(p * 2.7 + 7.0) * 0.4; }
/** Colour as a wash: it pools darker in places, thins to paper in others, and turns cool in the shade. */
vec3 wash(vec3 c, float light, float ao, vec3 at, float edge) {
  float pool = cloud(at), dry = cloud(at * 0.55 + 11.0);
  float shade = 1.0 - smoothstep(0.24, 0.62, light + (pool - 0.5) * 0.22);
  vec3 cool = c * vec3(0.66, 0.60, 0.76), hi = mix(c, vec3(1.0, 0.985, 0.95), 0.30 + 0.25 * dry);
  vec3 col = mix(mix(c, hi, smoothstep(0.60, 0.95, light)), cool, shade * 0.85);
  col *= mix(vec3(0.70, 0.62, 0.74), vec3(1.0), clamp(ao, 0.0, 1.0));
  col = mix(col, col * vec3(0.86, 0.83, 0.88), smoothstep(0.55, 0.8, pool) * 0.6);
  return mix(col, col * 0.45 + INK * 0.25, edge);
}
vec3 cave(float r) { return r < 0.5 ? vec3(0.80, 0.30, 0.38) : r < 1.5 ? vec3(0.91, 0.62, 0.22) : vec3(0.53, 0.39, 0.72); }

vec4 hill(vec3 N, float light, float face) {
  vec3 p = vWorld;
  float row = p.z < -1.75 + 0.1 * (p.y > 2.4 ? 1.0 : 0.0) && p.y > 1.6 ? 0.0 : p.z < 1.55 && p.y > 0.55 ? 1.0 : 2.0;
  float top = (2.0 - row) * 1.15, zc = -3.3 + row * 3.3, h = p.y - top, flat_ = smoothstep(0.72, 0.92, N.y);
  vec3 tint = cave(row), rock = mix(vec3(0.80, 0.76, 0.76), vec3(0.62, 0.56, 0.62), cloud(p * vec3(0.9, 0.5, 0.9)));
  rock = mix(rock, tint, 0.44 + 0.20 * smoothstep(0.3, 1.5, h));
  // Cracks in the rock, drawn with a dry brush.
  float vein = abs(noise(p * vec3(1.9, 0.7, 1.9) + 3.0) - 0.5) + 0.05 * noise(p * 9.0);
  rock = mix(rock, INK, 0.42 * smoothstep(0.055, 0.02, vein) * (1.0 - flat_));
  // The hollows behind each space are deep and glow with their own colour.
  float u = p.x + 3.45 - clamp(floor((p.x + 3.45) / 2.3 + 0.5), 0.0, 3.0) * 2.3;
  float mouth = length(vec2(u / 0.93, (h - 0.3) / 0.83)) + 0.03 * (noise(p * 3.0) - 0.5), in_ = smoothstep(1.0, 0.95, mouth) * step(p.z, zc - 0.62) * step(0.03, h);
  vec3 deep = mix(tint * vec3(0.42, 0.34, 0.48), tint * 0.95, smoothstep(1.0, 0.0, length(vec2(u, h - 0.25))) * 0.55);
  vec3 moss = mix(tint, vec3(1.0, 0.95, 0.86), 0.40 + 0.22 * cloud(p * 1.1));
  moss = mix(moss, mix(moss * 0.95, tint, 0.34), smoothstep(0.35, 0.75, cloud(p * vec3(2.2, 1.0, 2.2) + 5.0)) * 0.7);
  float tuft = noise(p * vec3(16.0, 1.0, 9.0)); moss = mix(moss, mix(moss, tint * vec3(0.72, 0.66, 0.74), 0.7), smoothstep(0.80, 0.86, tuft) * 0.5);
  vec3 c = mix(rock, moss, flat_ * step(h, 0.35));
  c = mix(c, mix(moss, vec3(0.97, 0.96, 0.96), smoothstep(0.35, 0.6, noise(p * 2.2) + 0.2)), flat_ * step(0.35, h));
  c = mix(c, deep, in_);
  c = mix(c, tint * vec3(0.36, 0.28, 0.42), 0.8 * smoothstep(0.05, 0.015, abs(mouth - 0.985)) * step(p.z, zc - 0.55) * step(0.05, h));
  // The path along the front of the ledge.
  float way = abs(p.z - (zc + 1.02 + 0.06 * sin(p.x * 1.9 + row))) - 0.24 - 0.04 * noise(p * 5.0);
  if (flat_ > 0.5 && h < 0.3) {
    c = mix(c, mix(tint, vec3(1.0, 0.95, 0.86), 0.24), smoothstep(0.03, -0.03, way));
    c = mix(c, tint * vec3(0.6, 0.52, 0.6), 0.6 * smoothstep(0.035, 0.0, abs(way)));
    // The ground of a space: a round clearing.
    float ring = length(vec2(u, (p.z - (zc - 0.28)) * 1.12)) - 0.93 + 0.04 * noise(p * 4.0);
    c = mix(c, mix(tint, vec3(1.0, 0.97, 0.91), 0.78), smoothstep(0.02, -0.04, ring) * 0.85);
    c = mix(c, tint * 0.62, 0.42 * smoothstep(0.035, 0.0, abs(ring)));
  }
  float edge = 0.55 * pow(1.0 - face, 3.0);
  c = wash(c, light, mix(1.0, vAo, 0.6), p * 0.9, edge);
  // At its foot the painting runs out and leaves bare paper.
  float rim = max(abs(p.x) - 5.7, p.z - 4.55) + (cloud(p * 1.6) - 0.5) * 0.5;
  float gone = max(smoothstep(-0.05, 0.42, rim), smoothstep(-0.12, -0.62, p.y + 0.3 * (cloud(p * 2.0) - 0.5)));
  if (gone > 0.985) discard;
  return vec4(c, 1.0 - gone);
}
/** Three ranges of misty mountains on bare paper, fading out downwards. */
vec3 far() {
  vec2 q = vec2(vObj.x * uFar.x, vObj.z + 0.5); q.x += uFar.y * 0.35;
  vec3 c = uBg; float base = 1.0 - uFar.z;
  for (int i = 0; i < 3; i++) {
    float k = float(i), x = q.x * (3.4 - k * 0.5) + k * 7.3, peak = abs(fract(x) - 0.5) * 2.0, next = abs(fract(x * 0.53 + 0.3) - 0.5) * 2.0;
    float line = base + uFar.z * (0.66 - 0.17 * k - 0.30 * peak * (0.6 + 0.5 * next) + 0.05 * noise(vec3(q.x * 24.0, k, 0.0)));
    float under = line - q.y, on = smoothstep(-0.0015, 0.004, under), fade = exp(-max(under, 0.0) / (uFar.z * 0.34));
    vec3 tint = i == 0 ? vec3(0.72, 0.72, 0.84) : i == 1 ? vec3(0.62, 0.58, 0.76) : vec3(0.52, 0.46, 0.64);
    float pool = cloud(vec3(q * 9.0, k * 5.0));
    c = mix(c, mix(tint, vec3(0.98), 0.35 * pool), on * fade * (0.42 + 0.14 * k));
    c = mix(c, tint * 0.8, 0.45 * on * smoothstep(0.007, 0.0, under));
  }
  return c;
}
void main() {
  if (uKind > 4.5) { outColor = vec4(far(), 1.0); return; }
  if (uKind > 2.5) {
    float r = length(vObj.xz) * 2.0;
    if (uKind > 3.5) { float band = smoothstep(1.0, 0.97, r) * smoothstep(0.80, 0.83, r), line = smoothstep(0.03, 0.012, min(abs(r - 0.975), abs(r - 0.825))); outColor = vec4(mix(vBody, INK, line * 0.75), vPose.y * max(band, 0.30 * step(r, 0.9))); }
    else outColor = vec4(INK, vPose.y * 0.32 * smoothstep(1.0, 0.25, r));
    return;
  }
  if (uKind > 1.5) {
    vec2 uv = vObj.xz + 0.5; vec4 s = texture(uSigns, vec2((vPose.w + clamp(uv.x, 0.01, 0.99)) / 8.0, uv.y));
    outColor = vec4(s.rgb / max(s.a, 0.001), s.a * vPose.y);
    if (outColor.a < 0.02) discard;
    return;
  }
  vec3 V = normalize(uEye - vWorld), N = normalize(vNor); if (dot(N, V) < 0.0) N = -N;
  float light = dot(N, SUN) * 0.5 + 0.5, face = max(dot(N, V), 0.0);
  vec4 c;
  if (uKind > 0.5) c = hill(N, light, face);
  else {
    vec3 at = vObj * 3.2 + vPose.z * 5.0, base;
    float w = vPaint;
    if (w < 0.56) {
      base = mix(vBody, vBelly, smoothstep(0.04, 0.42, w));
      // Freckles and scales along the back, each dragon its own.
      float dots = noise(vObj * 15.0 + vPose.z * 9.0);
      base = mix(base, vTrim, 0.45 * smoothstep(0.66, 0.78, dots) * smoothstep(0.2, 0.0, w) * step(0.5, vPose.w + 1.0));
    } else if (w < 0.72) base = mix(vTrim, vBody, 0.18 * noise(vObj * 9.0));
    else if (w < 0.87) base = vec3(0.13, 0.10, 0.15);
    else base = vec3(0.99, 0.97, 0.93);
    float edge = 0.62 * pow(1.0 - face, 2.6) * step(w, 0.87);
    c = vec4(wash(base, light, vAo, at, edge), 1.0);
    if (w > 0.72 && w < 0.87) c.rgb = base + 0.35 * pow(max(dot(reflect(-SUN, N), V), 0.0), 18.0);
  }
  // Paper grain, fixed to the screen like a real sheet.
  float grain = hash(vec3(floor(gl_FragCoord.xy * 0.75), 1.0));
  c.rgb *= 0.985 + 0.03 * grain;
  outColor = vec4(c.rgb, uKind > 0.5 ? c.a : vPose.y);
}`;
