import { bytes } from '../../../three/bytes.ts';
import type { Pose } from '../anim/pose.ts';

type V3 = readonly [number, number, number];
type M3 = number[]; // rows

/**
 * The kitten's joints as it was sculpted: on four legs, facing +z, one board square = 1, paws on y = 0.
 * scripts/bake-ular-kitten.mjs sculpts around these, so bake again after changing any.
 */
export const rig = {
  hips: [0, 0.232, -0.165], waist: [0, 0.264, -0.07], chest: [0, 0.264, 0.025], neck: [0, 0.305, 0.105],
  /** The head in its own space: +z is the nose. `tilt` is chin up, `s` its size. */
  head: { c: [0, 0.384, 0.168], tilt: 0.42, s: 0.98 },
  ear: [0.125, 0.115, 0.02], // in head space, mirrored
  legs: { front: { x: 0.102, top: [0.215, 0.105], knee: [0.126, 0.1], ankle: [0.042, 0.124] }, back: { x: 0.106, top: [0.215, -0.17], knee: [0.124, -0.158], ankle: [0.042, -0.18] } },
  tail: [[0, 0.315, -0.245], [0, 0.405, -0.315], [0, 0.505, -0.345], [0.004, 0.602, -0.335], [0.016, 0.685, -0.295]],
} as const;
/** Bones in the order of the matrices. Legs go front +x, front -x, back +x, back -x. */
export const BONES = ['hips', 'waist', 'chest', 'head', 'ear0', 'ear1', 'upper0', 'upper1', 'upper2', 'upper3', 'lower0', 'lower1', 'lower2', 'lower3', 'paw0', 'paw1', 'paw2', 'paw3', 'tail0', 'tail1', 'tail2', 'tail3'] as const;
export const HEAD = 3;
const EAR = 4, UPPER = 6, LOWER = 10, PAW = 14, TAIL = 18;
/** Numbers in the bone array: three rows of four for each bone. 66 vec4, well inside what every phone allows. */
export const BONE_FLOATS = BONES.length * 12;

const { sin, cos, min, max, sqrt, abs, hypot } = Math;
const clamp = (v: number, a: number, b: number) => min(b, max(a, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const times = (a: M3, b: M3): M3 => [0, 3, 6].flatMap((i) => [0, 1, 2].map((j) => a[i] * b[j] + a[i + 1] * b[3 + j] + a[i + 2] * b[6 + j]));
const turned = (m: M3, x: number, y: number, z: number): V3 => [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z];
const rx = (a: number): M3 => [1, 0, 0, 0, cos(a), -sin(a), 0, sin(a), cos(a)];
const ry = (a: number): M3 => [cos(a), 0, sin(a), 0, 1, 0, -sin(a), 0, cos(a)];
const rz = (a: number): M3 => [cos(a), -sin(a), 0, sin(a), cos(a), 0, 0, 0, 1];
const scaled = (m: M3, x: number, y: number, z: number): M3 => m.map((v, i) => v * [x, y, z][i % 3]);

/** Bone `b` carries the sculpted point `from` to `to`, turned (and scaled) by `m`. */
function put(out: Float32Array, b: number, m: M3, from: V3, to: V3) {
  for (let r = 0, o = b * 12; r < 3; r++, o += 4) {
    out[o] = m[r * 3]; out[o + 1] = m[r * 3 + 1]; out[o + 2] = m[r * 3 + 2];
    out[o + 3] = to[r] - m[r * 3] * from[0] - m[r * 3 + 1] * from[1] - m[r * 3 + 2] * from[2];
  }
}
/** Where bone `b` has taken a point of the sculpted kitten. */
export const carried = (out: Float32Array, b: number, p: V3): [number, number, number] => [0, 1, 2].map((r) => { const o = b * 12 + r * 4; return out[o] * p[0] + out[o + 1] * p[1] + out[o + 2] * p[2] + out[o + 3]; }) as [number, number, number];

const legs = [0, 1, 2, 3].map((i) => {
  const l = i < 2 ? rig.legs.front : rig.legs.back, side = i % 2 ? -1 : 1, x = l.x * side;
  const top: V3 = [x, ...l.top], knee: V3 = [x, ...l.knee], ankle: V3 = [x, ...l.ankle];
  const a = hypot(top[1] - knee[1], top[2] - knee[2]), b = hypot(knee[1] - ankle[1], knee[2] - ankle[2]), long = hypot(top[1] - ankle[1], top[2] - ankle[2]);
  return { side, front: i < 2, top, knee, ankle, a, b, long, upper: along([1, 0, 0], sub(knee, top)), lower: along([1, 0, 0], sub(ankle, knee)) };
});
/** The middle of each sole as sculpted; `carried(out, 14 + i, SOLES[i])` is where it is now. */
export const SOLES: readonly V3[] = legs.map((l) => [l.ankle[0], 0, l.ankle[2] + 0.018]);
/** The lowest point of the belly as sculpted, for bone 1: where a kitten lying down touches. */
export const BELLY: V3 = [0, 0.158, -0.07];

function sub(a: V3, b: V3): V3 { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
/** Columns: the hinge squared up to the bone, the bone, and across both. */
function along(hinge: V3, dir: V3): M3 {
  const l = hypot(...dir) || 1, d = [dir[0] / l, dir[1] / l, dir[2] / l], k = hinge[0] * d[0] + hinge[1] * d[1] + hinge[2] * d[2];
  const h = [hinge[0] - d[0] * k, hinge[1] - d[1] * k, hinge[2] - d[2] * k], n = hypot(h[0], h[1], h[2]) || 1, [x, y, z] = h.map((v) => v / n);
  return [x, d[0], y * d[2] - z * d[1], y, d[1], z * d[0] - x * d[2], z, d[2], x * d[1] - y * d[0]];
}
const flip = (m: M3): M3 => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
const BIND = legs.map((l) => ({ upper: flip(l.upper), lower: flip(l.lower) }));

const TORSO = 0.108, SKULL = 0.166, LOW = TORSO + 0.008; // how thick the body and head are, for lying on the floor
const DROP = rig.waist[1] - LOW;

/**
 * Turn a pose into bone matrices. Feet with `lift` 0 stand on the floor whatever the body does above them; a leg comes free
 * as it lifts, swings or splays past about 0.6, or as the body rolls or pitches right over. A body or head that would sink into
 * the floor lies on it instead. The head keeps itself half level while the body pitches, and fully while it sits or arches.
 */
export function bones(pose: Pose, out: Float32Array): void {
  const { arch, bend, stretch } = pose, drop = clamp(pose.drop, 0, 1), sit = clamp(pose.sit, 0, 1);
  const sitting = 0.66 * sit * (1 - 0.7 * drop), tip = pose.pitch + sitting, mild = clamp(pose.pitch, -0.6, 0.6);
  const long = max(0.5, 1 + stretch), thick = 1 / sqrt(long);
  const whole = times(rz(-pose.roll), rx(-tip)), down = DROP * max(drop, sit * 0.96);
  const base: V3 = [0, rig.hips[1] - down, rig.hips[2] + 0.05 * sitting];

  // The spine, hips to chest. Once as it is, once flat on the level to know where the feet belong.
  const spine = (frame: M3, at: V3, curl: number) => {
    const turns = [times(ry(-0.3 * bend), rx(-curl * 0.5)), ry(0.2 * bend), times(ry(0.7 * bend), rx(curl * 0.5))].map((r) => times(frame, r));
    const grown = turns.map((r) => scaled(r, thick, thick, long)), pivots = [rig.hips, rig.waist, rig.chest], spots: V3[] = [at];
    for (const i of [0, 1]) { const d = sub(pivots[i + 1], pivots[i]), v = turned(grown[i], ...d), up = turned(frame, 0, curl * 0.022, 0); spots.push([0, 1, 2].map((q) => spots[i][q] + v[q] + (i ? 0 : up[q])) as unknown as V3); }
    return { turns, grown, spots, to: (b: number, p: V3): V3 => { const v = turned(grown[b], ...sub(p, pivots[b])); return [v[0] + spots[b][0], v[1] + spots[b][1], v[2] + spots[b][2]]; } };
  };
  const shift = -stretch * 0.11, flat = spine([1, 0, 0, 0, 1, 0, 0, 0, 1], [0, rig.hips[1], rig.hips[2] + shift], 0);
  const body = spine(whole, [base[0], base[1], base[2] + shift], arch);

  // Lie on the floor rather than sink through it.
  const r = TORSO * thick, ends: V3[] = [body.to(0, [0, 0.262, -0.175]), body.to(1, rig.waist), body.to(2, [0, 0.264, 0.085])];
  const raise = max(0, ...ends.map((e) => r - e[1]));
  const headTurn = times(times(body.turns[2], rx(sitting + mild * 0.5 - arch * 0.5)), times(ry(pose.headYaw), times(rx(-pose.headPitch), rz(-pose.headTilt))));
  const neck = body.to(2, rig.neck), skull = turned(headTurn, ...sub(rig.head.c, rig.neck)), sunk = max(0, SKULL - neck[1] - raise - skull[1]), crane = min(sunk, 0.05);
  const lift = raise + sunk - crane;
  for (const s of body.spots) (s as [number, number, number])[1] += lift;
  for (const b of [0, 1, 2]) put(out, b, body.grown[b], [rig.hips, rig.waist, rig.chest][b], body.spots[b]);
  const nape: V3 = [neck[0], neck[1] + lift + crane, neck[2]];
  put(out, HEAD, headTurn, rig.neck, nape);

  // Ears fold at their roots: back and out when flat, up and in when pricked.
  const ears = clamp(pose.ears, -1, 1), back = ears < 0 ? -ears * 1.05 : -ears * 0.3, wide = ears < 0 ? -ears * 0.5 : -ears * 0.14, lean = rx(-rig.head.tilt), level = rx(rig.head.tilt);
  for (const i of [0, 1]) {
    const side = i ? -1 : 1, root = earRoot(side), v = turned(headTurn, ...sub(root, rig.neck));
    put(out, EAR + i, times(headTurn, times(lean, times(times(rz(-side * wide), rx(-back)), level))), root, [nape[0] + v[0], nape[1] + v[1], nape[2] + v[2]]);
  }

  // The tail follows the hips, but stays up behind a sitting kitten.
  let turn = times(body.turns[0], rx(sitting * 0.9 + arch * 0.25)), at = body.to(0, rig.tail[0]);
  for (let i = 0; i < 4; i++) {
    turn = times(turn, times(rx(pose.tailLift * [0.55, 0.2, 0.15, 0.1][i] + pose.tailCurl * [0, 0.15, 0.4, 0.45][i]), rz(-pose.tailSway * [0.4, 0.22, 0.2, 0.18][i])));
    put(out, TAIL + i, turn, rig.tail[i], at);
    const v = turned(turn, ...sub(rig.tail[i + 1], rig.tail[i])); at = [at[0] + v[0], at[1] + v[1], at[2] + v[2]];
  }

  // Legs: place the paw, then bend the two bones to reach it.
  const over = smooth(0.5, 1.1, abs(pose.roll)), spill = pose.pitch - mild;
  legs.forEach((l, i) => {
    const q = pose.legs[i], up = clamp(q.lift, 0, 1), b = l.front ? 2 : 0, hip = body.to(b, l.top), home = flat.to(b, l.ankle), yaw = (l.front ? 0.7 : -0.3) * bend;
    const tipped = max(smooth(1.5, 2.1, abs(pose.pitch)), smooth(0.6, 1.1, l.front ? pose.pitch : -pose.pitch));
    const free = 1 - (1 - up) * (1 - over) * (1 - tipped) * (1 - smooth(0.6, 1.1, abs(q.swing))) * (1 - smooth(0.6, 1.1, abs(q.splay)));
    // Standing: on the floor under where the hip belongs, wherever the body has gone. Free: hanging from the hip itself.
    const tall = rig.legs.front.top[0], ahead = turned(ry(yaw), sin(q.splay) * l.side * tall, 0, sin(q.swing) * tall), tuck = l.front ? 0 : sit * (1 - drop) * 0.05;
    const stood: V3 = [home[0] + ahead[0] + l.side * (tuck * 0.3 + drop * 0.012), l.ankle[1], home[2] + ahead[2] + tuck];
    const hang = times(times(rz(-pose.roll), rx(-spill)), times(ry(yaw), times(rz(l.side * q.splay), rx(-q.swing)))), reach = l.long * (1 - 0.42 * up);
    const h = turned(hang, 0, -reach, 0), floor = l.ankle[1] * (1 - 0.1 * free);
    const foot: V3 = [mix(stood[0], hip[0] + h[0], free), max(floor, mix(stood[1], hip[1] + h[1], free)), mix(stood[2], hip[2] + h[2], free)];

    // A leg too short to fold slides its shoulder up into the body; one too long stretches.
    let d = sub(foot, hip), far = hypot(...d); const least = l.long * 0.5;
    if (far < least) { const k = smooth(0, 0.03, far), dir = far > 1e-5 ? d : ([0, -1, 0] as V3), n = far > 1e-5 ? far : 1; d = [dir[0] / n * k * least, mix(-1, dir[1] / n, k) * least, dir[2] / n * k * least]; far = hypot(...d); }
    const top = sub(foot, d), ratio = far / l.long, s = ratio > 1 ? ratio : 1 - 0.6 * (1 - ratio), girth = clamp(1 / sqrt(s), 0.78, 1.16), a = l.a * s, c = l.b * s;
    const side = turned(hang, 1, 0, 0), frame = along(side, d), run = clamp((a * a - c * c + far * far) / (2 * far), -a, a), out2 = sqrt(max(0, a * a - run * run)) * (l.front ? 1 : -1);
    const bent = [0, 1, 2].map((r3) => top[r3] + frame[r3 * 3 + 1] * run + frame[r3 * 3 + 2] * out2), knee: V3 = [bent[0], max(0.052, bent[1]), bent[2]]; // elbows stay off the floor
    const thigh = sub(knee, top), shin = sub(foot, knee);
    put(out, UPPER + i, times(scaled(along(side, thigh), girth, hypot(...thigh) / l.a, girth), BIND[i].upper), l.top, top);
    put(out, LOWER + i, times(scaled(along(side, shin), girth, hypot(...shin) / l.b, girth), BIND[i].lower), l.knee, knee);
    // A standing paw is flat. A free one points where the leg does and droops as it folds.
    const paw = times(times(rz(-pose.roll * free), rx(-spill * free)), times(ry(yaw), times(rz(l.side * q.splay * free * 0.8), rx(up * (l.front ? 0.5 : 0.65) - q.swing * 0.85 * free))));
    put(out, PAW + i, paw, l.ankle, foot);
  });

  const q = max(0.5, 1 + pose.squash), w = 1 / sqrt(q);
  if (q !== 1) for (let o = 0; o < BONE_FLOATS; o++) out[o] *= o % 12 > 3 && o % 12 < 8 ? q : w;
}
/** An ear's root, out of head space. */
export function earRoot(side: number): V3 {
  const [u, v, w] = rig.ear, { c, tilt, s } = rig.head, k = cos(tilt), n = sin(tilt);
  return [u * side * s, (v * k + w * n) * s + c[1], (-v * n + w * k) * s + c[2]];
}

/** Where the tongue comes out, as sculpted, on the head's bone. */
export const MOUTH: V3 = (() => { const v = -0.088, w = 0.19, { c, tilt, s } = rig.head; return [0, (v * cos(tilt) + w * sin(tilt)) * s + c[1], (-v * sin(tilt) + w * cos(tilt)) * s + c[2]]; })();

/** What kitten.json holds, and its bytes ready for the two buffers. */
export type Baked = { v: string; i: string };
export const loadKitten = (raw: Baked) => ({ v: bytes(raw.v), i: bytes(raw.i), count: (raw.i.length / 4 * 3 - (raw.i.endsWith('==') ? 2 : raw.i.endsWith('=') ? 1 : 0)) / 2 });
/** Attributes in one buffer, as [size, offset, normalised, type], location = place in the list. */
export const STRIDE = 24;
export const layout = (gl: { SHORT: number; UNSIGNED_BYTE: number }): [number, number, boolean, number][] => [[4, 0, true, gl.SHORT], [4, 8, true, gl.SHORT], [4, 16, false, gl.UNSIGNED_BYTE], [4, 20, true, gl.UNSIGNED_BYTE]];

const head = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
`;
/** Markings and face are read from the sculpted place (vObj), so they stay on the skin however it moves. */
export const kittenVert = /* glsl */ `${head}
layout(location = 0) in vec4 aPos; layout(location = 1) in vec4 aNor; layout(location = 2) in vec4 aBone; layout(location = 3) in vec4 aWeight;
uniform mat4 uViewProj, uModel; uniform vec4 uBones[${BONES.length * 3}];
out vec3 vWorld, vNor, vObj, vObjN; out float vAo, vExtra;
void main() {
  vec3 p = aPos.xyz * 2.0, n = normalize(aNor.xyz); vObj = p; vObjN = n; vAo = aPos.w * 2.0; vExtra = aNor.w;
  vec4 X = vec4(0.0), Y = vec4(0.0), Z = vec4(0.0);
  for (int i = 0; i < 4; i++) { int b = int(aBone[i] + 0.5) * 3; float w = aWeight[i]; X += uBones[b] * w; Y += uBones[b + 1] * w; Z += uBones[b + 2] * w; }
  vec3 s = vec3(dot(X, vec4(p, 1.0)), dot(Y, vec4(p, 1.0)), dot(Z, vec4(p, 1.0)));
  if (s.y < 0.0) s.y *= 0.15; // what presses into the floor flattens against it
  // Normals by the cofactors, so stretched and squashed parts are lit right.
  vec3 m = vec3(dot(cross(Y.xyz, Z.xyz), n), dot(cross(Z.xyz, X.xyz), n), dot(cross(X.xyz, Y.xyz), n));
  vec4 w = uModel * vec4(s, 1.0); vWorld = w.xyz; vNor = normalize(mat3(uModel) * m); gl_Position = uViewProj * w;
}`;
const { c, tilt, s: size } = rig.head, f = (v: number) => v.toFixed(4);
/** The same kitten as Kucing Jeli, in any of four coats. */
export const kittenFrag = /* glsl */ `${head}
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
in vec3 vWorld, vNor, vObj, vObjN; in float vAo, vExtra; out vec4 o; // vExtra: 1 on whiskers, 0 to -1 along the tail
uniform vec3 uFur, uDark, uMuzzle, uIris; uniform int uCoat; // 0 tabby, 1 tuxedo, 2 plain
uniform vec2 uEyes; // Pose.eyes, Pose.joy
float blob(vec2 p, vec2 c, vec2 r, float soft) { return smoothstep(1.0 + soft, 1.0 - soft, length((p - c) / r)); }
void main() {
  if (vExtra > 0.5) { o = vec4(0.97, 0.97, 0.95, 1.0); return; }
  vec3 N = normalize(vNor), d0 = vObj - vec3(${c.map(f).join(', ')}); float ct = ${f(cos(tilt))}, st = ${f(sin(tilt))};
  vec3 q = vec3(d0.x, d0.y * ct - d0.z * st, d0.y * st + d0.z * ct) / ${f(size)}, p = vObj;
  float head = smoothstep(0.02, -0.02, length(q * vec3(0.80, 0.98, q.z > 0.0 ? 0.80 : 0.95)) - 0.190);
  head = max(head, smoothstep(0.09, 0.11, q.y) * step(-0.12, q.z)) * step(-0.01, vExtra);
  float u = abs(q.x), body = 1.0 - head, wob = noise(p * 9.0 + 3.0) - 0.5, front = smoothstep(0.05, 0.08, q.z), px = 0.005;
  float paws = smoothstep(0.066, 0.052, p.y + wob * 0.012);
  float muzzle = blob(q.xy, vec2(0.0, -0.075), vec2(0.088, 0.060), 0.05) * smoothstep(0.05, 0.09, q.z) * head;
  float along = -vExtra, tail = smoothstep(0.02, 0.10, along);
  vec3 c = uFur;
  if (uCoat == 0) {
    float s = smoothstep(0.30, 0.50, sin((-0.95 * p.z + 0.12 * p.y) * 62.0 + 0.9 + wob * 0.7)) * smoothstep(0.18, 0.25, p.y) * body * (1.0 - tail);
    s = max(s, tail * smoothstep(0.25, 0.45, sin(along * 23.0 - 1.0)));
    float crown = max(blob(q.xy, vec2(0.0, 0.150), vec2(0.018, 0.050), 0.12), blob(vec2(u, q.y), vec2(0.052, 0.146), vec2(0.016, 0.036), 0.12));
    s = max(s, max(crown, blob(vec2(u, q.y), vec2(0.215, 0.010), vec2(0.036, 0.0125), 0.15)) * head * smoothstep(-0.06, 0.0, q.z));
    c = mix(mix(uFur, uDark, s), uMuzzle, max(muzzle, paws));
  } else if (uCoat == 1) {
    float mask = smoothstep(0.012, -0.006, u - 0.010 - max(0.0, 0.085 - q.y) * 0.42) * smoothstep(0.04, 0.08, q.z) * smoothstep(-0.13, -0.11, q.y) * smoothstep(0.135, 0.12, q.y) * head * smoothstep(0.135, 0.12, u);
    float spot = smoothstep(0.012, -0.008, length(p - vec3(-0.10, 0.35, -0.17)) - 0.098 + wob * 0.03) * body * (1.0 - tail);
    c = mix(uFur, uMuzzle, max(max(max(muzzle, mask), paws), max(spot, smoothstep(0.74, 0.78, along + wob * 0.05))));
  }
  c *= mix(0.92, 1.03, noise(vObj * vec3(150.0, 70.0, 100.0)));
  vec3 lit = light(N) * mix(0.45, 1.05, vAo), col = c * lit, ink = lin(vec3(0.17, 0.12, 0.13));
  if (head > 0.5) {
    vec2 er = vec2(u - 0.142 - (q.y - 0.15) * 0.32, q.y - 0.158);
    col = mix(col, lin(vec3(1.0, 0.72, 0.68)) * lit, smoothstep(0.004, -0.004, max(abs(er.x) - 0.030 + max(er.y + 0.02, 0.0) * 0.42, -er.y - 0.032)) * smoothstep(0.15, 0.45, dot(vObjN, vec3(0.0, st, ct))));
    col = mix(col, lin(vec3(1.0, 0.55, 0.50)) * lit, (uCoat == 1 ? 0.4 : 0.6) * front * smoothstep(1.25, 0.55, length((vec2(u, q.y) - vec2(0.150, -0.050)) / vec2(0.032, 0.021))));
    vec2 m = vec2(u - 0.0195, q.y + 0.062); col = mix(col, ink, smoothstep(px, -px, max(abs(length(m) - 0.0195) - 0.005, m.y)) * front);
    col = mix(col, lin(vec3(0.95, 0.50, 0.50)) * lit, smoothstep(px, -px, (length((q.xy - vec2(0.0, -0.043)) / vec2(0.018, 0.0125)) - 1.0) * 0.0125) * front);
    float joy = clamp(uEyes.y, 0.0, 1.0), shut = clamp(uEyes.x, 0.0, 1.0) * smoothstep(0.6, 0.2, joy), wide = 1.0 + 0.22 * clamp(-uEyes.x, 0.0, 1.0) * (1.0 - joy);
    vec2 g = vec2(u - 0.098, q.y + 0.004), r = mix(vec2(0.036 * wide, mix(0.046 * wide, 0.006, shut)), vec2(0.0405, 0.044), joy);
    vec3 line = mix(uMuzzle * lit, ink * 0.5, smoothstep(0.10, 0.25, uFur.g)); // a shut eye shows light on dark fur
    vec3 ball = mix(ink * 0.5, uIris, smoothstep(0.032, 0.012, length((g / wide - vec2(0.0, -0.026)) * vec2(0.85, 1.35))) * 0.85 * (1.0 - shut));
    vec2 hl = vec2(q.x - sign(q.x) * 0.098, q.y + 0.004); ball += (1.0 - shut) * smoothstep(0.0135, 0.0095, length(hl - vec2(-0.008, 0.015)) / wide);
    // Happy: the cheek pushes up into the eye until only an arch is left, and its edge turns into the line.
    float eye = (length((g + vec2(0.0, 0.018 * joy)) / r) - 1.0) * min(r.x, r.y), cheek = (length((g + vec2(0.0, mix(0.095, 0.018, joy))) / vec2(0.0255, 0.0277)) - 1.0) * 0.0255;
    eye = max(eye, max(-cheek, mix(-0.060, -0.018, joy) - g.y));
    vec3 inside = mix(line, ball, smoothstep(px, -px, eye + 0.016 * smoothstep(0.2, 0.9, joy)) * smoothstep(0.95, 0.75, joy));
    col = mix(col, joy > 0.0 ? mix(ball, inside, smoothstep(0.0, 0.3, joy)) : ball, smoothstep(px, -px, eye) * front * smoothstep(1.0, 0.9, shut));
    vec2 lid = vec2(max(abs(g.x) - 0.030, 0.0), g.y + 0.008 - g.x * g.x * 9.0); col = mix(col, line, smoothstep(px, -px, length(lid) - 0.0075) * front * smoothstep(0.70, 0.85, shut));
  }
  o = vec4(finish(col), 1.0);
}`;
