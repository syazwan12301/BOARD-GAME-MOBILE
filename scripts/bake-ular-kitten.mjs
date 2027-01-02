// Bakes the jointed kitten of Ular Tangga: smooth SDF -> surface nets -> skin weights -> quantised base64.
// Usage: node scripts/bake-ular-kitten.mjs. Joints live in src/games/ular/three/kitten.ts; its shader reads the same head.
import { Buffer } from 'node:buffer';
import { writeFileSync } from 'node:fs';
import { BONES, rig } from '../src/games/ular/three/kitten.ts';
import { cap, ell, grad, len, limb, mesh, occlusion, smax, smin } from './sdf.mjs';

const H = rig.head, ct = Math.cos(H.tilt), st = Math.sin(H.tilt);
const toHead = (x, y, z) => { const Y = y - H.c[1], Z = z - H.c[2]; return [(x - H.c[0]) / H.s, (Y * ct - Z * st) / H.s, (Y * st + Z * ct) / H.s]; };
const fromHead = ([u, v, w]) => [u * H.s + H.c[0], (v * ct + w * st) * H.s + H.c[1], (-v * st + w * ct) * H.s + H.c[2]];
/** Skull, cheeks, short muzzle and ears: the kitten of bake-cats.mjs. */
function headShape(x, y, z) {
  const [px, v, w] = toHead(x, y, z), u = Math.abs(px);
  let d = ell(u, v - 0.005, w, 0.212, 0.172, 0.185);
  d = smin(d, ell(u - 0.1, v + 0.055, w - 0.05, 0.105, 0.088, 0.105), 0.09);
  d = smin(d, ell(u - 0.026, v + 0.06, w - 0.178, 0.044, 0.034, 0.036), 0.05);
  d = smin(d, ell(u, v + 0.092, w - 0.155, 0.036, 0.022, 0.03), 0.04);
  const ew = w - 0.03 - (v - 0.1) * 0.12;
  const ear = cap([u, v, ew * 1.6], [0.118, 0.105, 0], [0.165, 0.245, 0], 0.08, 0.02) / 1.45;
  const cup = cap([u - 0.004, v, (ew - 0.055) * 1.6], [0.122, 0.13, 0], [0.163, 0.225, 0], 0.052, 0.008) / 1.45;
  return smin(d, smax(ear, -cup, 0.015), 0.035) * H.s;
}
/** A soft bean: round rump, a hint of a waist, chest, and the neck up into the head. */
const torso = (p) => smin(limb(p, [[0, 0.262, -0.178], [0, 0.264, -0.07], [0, 0.264, 0.08]], [0.12, 0.109, 0.11], 0.06), cap(p, [0, 0.28, 0.075], [0, 0.34, 0.135], 0.1, 0.1), 0.05);
const legAt = (p, l, side, back) => {
  const q = [p[0] * side, p[1], p[2]];
  let d = limb(q, [[l.x - 0.022, ...l.top], [l.x, ...l.knee], [l.x, ...l.ankle]], back ? [0.07, 0.053, 0.043] : [0.06, 0.049, 0.042], 0.03);
  d = smin(d, ell(q[0] - l.x, q[1] - 0.034, q[2] - l.ankle[1] - 0.02, 0.05, 0.036, 0.062), 0.025);
  return d;
};
const legs = [[rig.legs.front, 1], [rig.legs.front, -1], [rig.legs.back, 1, true], [rig.legs.back, -1, true]];
// The tail is sculpted along a curve through its joints, so it has no corners.
const T = rig.tail, curve = [0, 1, 2, 3].flatMap((i) => [0, 1, 2].map((j) => j / 3).map((t) => T[i].map((_, k) => { const at = (n) => (n < 0 ? 2 * T[0][k] - T[1][k] : n > 4 ? 2 * T[4][k] - T[3][k] : T[n][k]), [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); }))).concat([T[4]]);
const tailShape = (p) => limb(p, curve, curve.map((_, i) => 0.049 - 0.011 * Math.min(1, i / 8)), 0.012);
function kitten(x, y, z) {
  const p = [x, y, z], m = [Math.abs(x), y, z];
  let d = torso(p);
  d = smin(d, legAt(m, rig.legs.front, 1), 0.055);
  d = smin(d, legAt(m, rig.legs.back, 1, true), 0.055);
  d = smin(d, tailShape(p), 0.045);
  return smax(smin(d, headShape(x, y, z), 0.045), -y, 0.018);
}

const ramp = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** How far along the tail, 0..1, and which two links share the spot. */
function onTail(p) {
  let best = 9, at = 0;
  for (let i = 0; i < 4; i++) { const a = T[i], b = T[i + 1], ba = b.map((v, k) => v - a[k]), t = Math.min(1, Math.max(0, p.reduce((s, v, k) => s + (v - a[k]) * ba[k], 0) / (ba[0] ** 2 + ba[1] ** 2 + ba[2] ** 2))), d = len(...p.map((v, k) => v - a[k] - ba[k] * t)); if (d < best) { best = d; at = (i + t) / 4; } }
  return at;
}
/** Share a place out between joints along a chain: `k` is the place, `cuts` where one joint hands over, `soft` how gently. */
const shares = (names, k, cuts, soft) => { const on = cuts.map((c, i) => ramp(c - soft[i], c + soft[i], k)); return names.map((n, i) => [n, (i ? on[i - 1] : 1) * (1 - (on[i] ?? 0))]); };
function weights(p) {
  const w = new Map(), give = (list, k) => { for (const [n, v] of list) w.set(n, (w.get(n) ?? 0) + v * k); };
  const [x, y, z] = p, dh = headShape(x, y, z), db = torso(p), dt = tailShape(p);
  let left = 1;
  const take = (k, list) => { give(list, k * left); left *= 1 - k; };
  // Head: everything nearer the skull than the body, with a soft collar.
  const q = toHead(x, y, z), side = x > 0 ? 0 : 1, ear = ramp(0.125, 0.175, q[1] + (Math.abs(q[0]) - 0.14) * 0.3) * ramp(0.045, 0.085, Math.abs(q[0]));
  take(ramp(-0.035, 0.03, db - dh) * ramp(0.08, 0.16, y), [[`ear${side}`, ear], ['head', 1 - ear]]);
  const along = onTail(p); take(ramp(-0.03, 0.025, Math.min(db, dh) - dt) * ramp(0, 0.06, along), shares(['tail0', 'tail1', 'tail2', 'tail3'], along * 4, [1, 2, 3], [0.45, 0.45, 0.45]));
  const near = legs.map(([l, sgn, back]) => legAt(p, l, sgn, back));
  legs.forEach(([l, sgn], i) => {
    if (sgn * x < 0) return;
    const k = ramp(-0.05, 0.03, db - near[i]) * ramp(-0.01, 0.01, near[(i + 2) % 4] - near[i]) * ramp(0.255, 0.15, y);
    // The toes, out in front of the ankle, are all paw: a folding shin would drag them through the floor.
    take(k, shares([`upper${i}`, `lower${i}`, `paw${i}`], -y + 2 * Math.max(0, z - l.ankle[1] - 0.022) * ramp(0.085, 0.065, y), [-l.knee[0], -l.ankle[0] - 0.006], [0.034, 0.014]));
  });
  take(1, shares(['hips', 'waist', 'chest'], z, [-0.117, -0.022], [0.05, 0.05]));
  const top = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((s, t) => s + t[1], 0), byte = top.map(([, v]) => Math.round((v / sum) * 255));
  byte[0] += 255 - byte.reduce((a, b) => a + b, 0);
  return { bone: [0, 1, 2, 3].map((i) => (byte[i] ? BONES.indexOf(top[i][0]) : 0)), byte: [0, 1, 2, 3].map((i) => byte[i] ?? 0), along: along * ramp(0.03, 0.005, dt - Math.min(db, dh)) };
}

const m = mesh(kitten, [-0.32, -0.05, -0.42], [0.32, 0.78, 0.42], 0.0146), skin = m.pos.length / 3;
// Whiskers: thin three-sided spikes that ride on the head.
for (const side of [-1, 1]) for (const [v0, v1] of [[-0.036, -0.022], [-0.062, -0.074]]) {
  const base = m.pos.length / 3;
  [[0.15, v0, 0.12], [0.225, (v0 + v1) / 2, 0.115], [0.295, v1, 0.08]].forEach(([u, v, w], i) => { const r = [0.003, 0.0026, 0.0008][i]; for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; m.pos.push(...fromHead([u * side, v + Math.cos(a) * r, w + Math.sin(a) * r])); } });
  for (let i = 0; i < 2; i++) for (let k = 0; k < 3; k++) { const a = base + i * 3 + k, b = base + i * 3 + ((k + 1) % 3); m.idx.push(a, b, a + 3, b, b + 3, a + 3); }
}
const n = m.pos.length / 3, out = Buffer.alloc(n * 24);
for (let i = 0; i < n; i++) {
  const p = m.pos.slice(i * 3, i * 3 + 3), hair = i >= skin, nor = hair ? [0, 0.7, 0.7] : grad(kitten, p), ao = hair ? 1 : occlusion(kitten, p, nor);
  const w = hair ? { bone: [3, 0, 0, 0], byte: [255, 0, 0, 0], along: 0 } : weights(p);
  [...p.map((v) => v * 16384), ao * 16384, ...nor.map((v) => v * 32767), (hair ? 1 : -w.along) * 32767].forEach((v, k) => out.writeInt16LE(Math.round(v), i * 24 + k * 2));
  [...w.bone, ...w.byte].forEach((v, k) => out.writeUInt8(v, i * 24 + 16 + k));
}
writeFileSync(new URL('../src/games/ular/three/kitten.json', import.meta.url), JSON.stringify({ v: out.toString('base64'), i: Buffer.from(new Uint16Array(m.idx).buffer).toString('base64') }));
console.log(n, 'verts', m.idx.length / 3, 'tris');
