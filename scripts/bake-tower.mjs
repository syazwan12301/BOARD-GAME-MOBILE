// Bakes Tangga Lotong's pieces and animals. One tray cell = 1; a level is 0.86 high. Same mesher as the cats.
import { writeFileSync } from 'node:fs';
import { cap, ell, grad, len, limb, mesh, occlusion, smax, smin } from './sdf.mjs';

const LEVEL = 0.86, SCALE = 4;
const box = (x, y, z, bx, by, bz, r) => { const q = [Math.abs(x) - bx + r, Math.abs(y) - by + r, Math.abs(z) - bz + r]; return len(...q.map((v) => Math.max(v, 0))) + Math.min(Math.max(...q), 0) - r; };

/** The round button on top of every brick. Whatever is stacked above simply swallows it. */
const STUD = 0.19;
const stud = (x, y, z, top) => smax(len(x, z) - 0.285, Math.abs(y - top - STUD / 2 + 0.1) - STUD / 2 - 0.1, 0.07);
/** A chunky toy brick, corners well rounded. */
const slab = (h) => (x, y, z) => smin(box(x, y - h / 2, z, 0.475, h / 2, 0.475, 0.12), stud(x, y, z, h), 0.035);
/** A flat-topped arch from cell 0 to cell 3: two feet, a round opening, four studs. */
const bridge = (x, y, z) => {
  const u = x - 1.5, body = box(u, y - LEVEL / 2, z, 1.975, LEVEL / 2, 0.475, 0.12);
  const arch = smax(body, -(len(u / 1.02, y / 0.62) - 1) * 0.62, 0.09), i = Math.max(0, Math.min(3, Math.round(x)));
  return smin(arch, stud(x - i, y, z, LEVEL), 0.035);
};
/** Leaves springing from a stubby stem that stops at one level, so there is still something to build on. */
const sprout = (n, reach, wide, droop) => (x, y, z) => {
  const r = len(x, z), a = Math.atan2(z, x), w = (2 * Math.PI) / n, b = a - Math.round(a / w) * w;
  const u = r * Math.cos(b), v = Math.abs(r * Math.sin(b)), k = u / reach;
  const mid = 0.30 + 0.62 * k - droop * k * k, half = wide * Math.sqrt(Math.max(0, Math.sin(Math.PI * Math.min(1, 0.12 + k * 0.88))));
  const leaf = smax(len(Math.max(0, v - half), y - mid + v * 0.35) - 0.05, u - reach, 0.05);
  return smin(smin(smax(r - 0.23, Math.abs(y - LEVEL / 2) - LEVEL / 2, 0.06), stud(x * 1.35, y, z * 1.35, LEVEL) * 0.74, 0.03), leaf * 0.62, 0.05);
};
/** A squat gold pot with a rim. */
const pot = (x, y, z) => {
  const r = len(x, z), k = y / LEVEL;
  return smin(stud(x, y, z, LEVEL), smax((r - 0.27 - 0.10 * Math.sin(Math.PI * Math.min(1, Math.max(0, k * 0.95 + 0.05))) - 0.05 * Math.max(0, 1 - Math.abs(k - 0.86) * 9)) * 0.8, Math.abs(y - LEVEL / 2) - LEVEL / 2, 0.06), 0.03);
};

/** Lotong, a dusky leaf monkey: sitting up, hands on knees, long tail hanging down behind. Faces +z. */
const lotong = (x, y, z) => {
  const m = [Math.abs(x), y, z];
  let d = ell(x, y - 0.36, z + 0.04, 0.235, 0.33, 0.205);
  d = smin(d, ell(x, y - 0.27, z - 0.06, 0.2, 0.2, 0.17), 0.08);
  d = smin(d, limb(m, [[0.12, 0.17, 0], [0.235, 0.33, 0.2], [0.18, 0.06, 0.27]], [0.115, 0.082, 0.055]), 0.05);
  d = smin(d, ell(m[0] - 0.18, y - 0.045, z - 0.33, 0.062, 0.045, 0.105), 0.03);
  d = smin(d, limb(m, [[0.17, 0.56, 0.02], [0.285, 0.4, 0.13], [0.225, 0.37, 0.285]], [0.075, 0.056, 0.052]), 0.04);
  // Head: round skull, cheek fluff, short muzzle, small ears, and the family quiff.
  let h = ell(x, y - 0.86, z - 0.03, 0.262, 0.245, 0.235);
  h = smin(h, ell(m[0] - 0.13, y - 0.77, z - 0.09, 0.13, 0.11, 0.13), 0.08);
  h = smin(h, ell(x, y - 0.765, z - 0.235, 0.095, 0.07, 0.07), 0.05);
  h = smin(h, ell(m[0] - 0.275, y - 0.86, z + 0.01, 0.055, 0.075, 0.035), 0.02);
  h = smin(h, limb([x, y, z], [[0, 1.06, 0.02], [0, 1.2, 0.02], [0, 1.27, 0.09]], [0.105, 0.06, 0.02]), 0.06);
  d = smin(d, h, 0.05);
  return smin(d, limb([x, y, z], [[0.02, 0.14, -0.2], [0.1, 0.08, -0.4], [0.24, 0.05, -0.47], [0.4, 0.1, -0.4], [0.46, 0.26, -0.33], [0.4, 0.38, -0.33]], [0.062, 0.05, 0.046, 0.044, 0.044, 0.05]), 0.03);
};
/** Katak, a round frog with bulging eyes, sitting. */
const frog = (x, y, z) => {
  const m = [Math.abs(x), y, z];
  let d = ell(x, y - 0.21, z + 0.02, 0.25, 0.2, 0.27);
  d = smin(d, ell(x, y - 0.33, z - 0.13, 0.215, 0.155, 0.18), 0.07);
  d = smin(d, ell(m[0] - 0.125, y - 0.47, z - 0.12, 0.082, 0.085, 0.08), 0.03);
  d = smin(d, ell(m[0] - 0.225, y - 0.13, z + 0.08, 0.1, 0.12, 0.17), 0.03);
  d = smin(d, limb(m, [[0.17, 0.2, 0.15], [0.2, 0.07, 0.25]], [0.055, 0.042]), 0.03);
  for (const [px, pz, r] of [[0.2, 0.29, 0.048], [0.255, 0.265, 0.036], [0.15, 0.3, 0.036], [0.31, 0.1, 0.05], [0.35, 0.04, 0.036]]) d = smin(d, ell(m[0] - px, y - 0.032, z - pz, r, 0.032, r * 1.25), 0.02);
  return d;
};
/** Rama-rama: a plump body and four round wings held half open. */
const butterfly = (x, y, z) => {
  const u = Math.abs(x), c = 0.82, s = 0.57, a = u * c + y * s, h = -u * s + y * c; // wing plane tilts up and out
  let d = limb([x, y, z], [[0, 0.03, -0.18], [0, 0.05, 0], [0, 0.08, 0.17]], [0.035, 0.06, 0.068]);
  const wing = (ca, cz, ra, rz) => Math.max(len((a - ca) / ra, (z - cz) / rz) - 1, -1) * Math.min(ra, rz);
  d = smin(d, smax(Math.min(wing(0.28, 0.12, 0.27, 0.2), wing(0.23, -0.15, 0.2, 0.17)), Math.abs(h - 0.03) - 0.024, 0.02), 0.02);
  return Math.min(d, limb([u, y, z], [[0.02, 0.12, 0.21], [0.06, 0.22, 0.3], [0.1, 0.24, 0.35]], [0.014, 0.012, 0.022]));
};
const ball = (x, y, z) => len(x, y, z) - 0.5;

const out = {};
for (const [name, f, lo, hi, step] of [
  ['block', slab(LEVEL), [-0.6, -0.15, -0.6], [0.6, 1.2, 0.6], 0.06],
  ['tall', slab(LEVEL * 3), [-0.6, -0.15, -0.6], [0.6, 2.95, 0.6], 0.066],
  ['bridge', bridge, [-0.6, -0.15, -0.6], [3.6, 1.2, 0.6], 0.066],
  ['sprout', sprout(3, 0.86, 0.17, 0.72), [-1, -0.2, -1], [1, 1.2, 1], 0.045],
  ['fern', sprout(4, 0.78, 0.25, 0.42), [-1, -0.2, -1], [1, 1.2, 1], 0.047],
  ['pot', pot, [-0.55, -0.15, -0.55], [0.55, 1.2, 0.55], 0.05],
  ['lotong', lotong, [-0.45, -0.1, -0.62], [0.62, 1.4, 0.55], 0.026],
  ['frog', frog, [-0.48, -0.1, -0.4], [0.48, 0.65, 0.42], 0.022],
  ['butterfly', butterfly, [-0.62, -0.1, -0.42], [0.62, 0.5, 0.45], 0.018],
  ['ball', ball, [-0.6, -0.6, -0.6], [0.6, 0.6, 0.6], 0.1],
]) {
  const m = mesh(f, lo, hi, step), nv = m.pos.length / 3, v = new Int16Array(nv * 8);
  if (nv > 65535) throw new Error('too many vertices');
  for (let i = 0; i < nv; i++) {
    const p = m.pos.slice(i * 3, i * 3 + 3), n = grad(f, p);
    v.set([...p.map((q) => Math.round((q / SCALE) * 32767)), Math.round((name === 'lotong' || name === 'frog' ? occlusion(f, p, n) : 1) * 32767), ...n.map((q) => Math.round(q * 32767)), 0], i * 8);
  }
  out[name] = { v: Buffer.from(v.buffer).toString('base64'), i: Buffer.from(new Uint16Array(m.idx).buffer).toString('base64') };
  console.log(name, nv, 'verts', m.idx.length / 3, 'tris');
}
writeFileSync(new URL('../src/games/tangga/three/meshes.json', import.meta.url), JSON.stringify(out));
