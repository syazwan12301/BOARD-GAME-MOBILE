// Bakes the jelly cats: smooth SDF -> surface nets mesh -> quantised base64. No dependencies.
// Units: one board square = 1. Cats face +z, stand on y = 0.
import { writeFileSync } from 'node:fs';

const len = Math.hypot;
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - (h * h * h * k) / 6; };
const smax = (a, b, k) => -smin(-a, -b, k);
const ell = (x, y, z, rx, ry, rz) => { const k0 = len(x / rx, y / ry, z / rz), k1 = len(x / (rx * rx), y / (ry * ry), z / (rz * rz)); return k1 < 1e-9 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1; };
const cap = (p, a, b, r0, r1) => {
  const ba = b.map((v, i) => v - a[i]), pa = p.map((v, i) => v - a[i]);
  const h = Math.min(1, Math.max(0, (pa[0] * ba[0] + pa[1] * ba[1] + pa[2] * ba[2]) / (ba[0] ** 2 + ba[1] ** 2 + ba[2] ** 2)));
  return len(pa[0] - ba[0] * h, pa[1] - ba[1] * h, pa[2] - ba[2] * h) - (r0 + (r1 - r0) * h);
};

function kittenShape(folded) {
  return (x, y, z) => {
    const ax = Math.abs(x);
    let d = ell(x, y - 0.21, z, 0.315, 0.27, 0.29);           // loaf
    d = smin(d, ell(x, y - 0.09, z, 0.345, 0.15, 0.32), 0.12); // sagging skirt
    const ear = folded
      ? cap([ax, y, z], [0.16, 0.41, -0.01], [0.285, 0.445, 0.06], 0.085, 0.055)
      : cap([ax, y, z], [0.165, 0.38, -0.02], [0.235, 0.575, -0.03], 0.1, 0.024);
    d = smin(d, ear, 0.07);
    d = smin(d, cap([x, y, z], [0.2, 0.09, -0.24], [0.36, 0.16, -0.27], 0.075, 0.055), 0.08); // stub tail
    return smax(d, -y, 0.05);
  };
}
function catShape(folded) {
  return (x, y, z) => {
    const ax = Math.abs(x);
    let d = ell(x, y - 0.2, z + 0.02, 0.4, 0.27, 0.37);
    d = smin(d, ell(x, y - 0.55, z - 0.03, 0.345, 0.265, 0.3), 0.24); // big head melting into the body
    const ear = folded
      ? cap([ax, y, z], [0.2, 0.74, 0], [0.33, 0.77, 0.07], 0.09, 0.055)
      : cap([ax, y, z], [0.19, 0.72, 0], [0.28, 0.955, -0.02], 0.115, 0.026);
    d = smin(d, ear, 0.08);
    d = smin(d, ell(ax - 0.17, y - 0.06, z - 0.33, 0.1, 0.075, 0.1), 0.06); // paws
    d = smin(d, cap([x, y, z], [0.22, 0.1, -0.28], [0.46, 0.2, -0.22], 0.085, 0.075), 0.08);
    d = smin(d, cap([x, y, z], [0.46, 0.2, -0.22], [0.47, 0.42, -0.2], 0.075, 0.06), 0.05); // tail curls up
    return smax(d, -y, 0.05);
  };
}
const ball = () => (x, y, z) => len(x, y, z) - 0.5;

function mesh(f, lo, hi, step) {
  const n = lo.map((v, i) => Math.ceil((hi[i] - v) / step) + 1);
  const id = (i, j, k) => i + n[0] * (j + n[1] * k);
  const val = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) val[id(i, j, k)] = f(lo[0] + i * step, lo[1] + j * step, lo[2] + k * step);
  const vid = new Int32Array(val.length).fill(-1), pos = [], idx = [];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let c = 0, sx = 0, sy = 0, sz = 0;
    const g = (a, b, d) => val[id(i + a, j + b, k + d)];
    for (const [a, b] of EDGES) {
      const va = g(...a), vb = g(...b);
      if (va < 0 === vb < 0) continue;
      const t = va / (va - vb); c++;
      sx += a[0] + (b[0] - a[0]) * t; sy += a[1] + (b[1] - a[1]) * t; sz += a[2] + (b[2] - a[2]) * t;
    }
    if (!c) continue;
    const p = [lo[0] + (i + sx / c) * step, lo[1] + (j + sy / c) * step, lo[2] + (k + sz / c) * step];
    for (let it = 0; it < 3; it++) { const nn = grad(f, p), d = f(...p); for (let q = 0; q < 3; q++) p[q] -= nn[q] * d; }
    vid[id(i, j, k)] = pos.length / 3; pos.push(...p);
  }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const a = val[id(i, j, k)] < 0;
    const quad = (b, q) => { if (a === b) return; const [w, x, y, z] = q; if (a) idx.push(w, x, y, w, y, z); else idx.push(w, y, x, w, z, y); };
    quad(val[id(i + 1, j, k)] < 0, [vid[id(i, j - 1, k - 1)], vid[id(i, j, k - 1)], vid[id(i, j, k)], vid[id(i, j - 1, k)]]);
    quad(val[id(i, j + 1, k)] < 0, [vid[id(i - 1, j, k - 1)], vid[id(i - 1, j, k)], vid[id(i, j, k)], vid[id(i, j, k - 1)]]);
    quad(val[id(i, j, k + 1)] < 0, [vid[id(i - 1, j - 1, k)], vid[id(i, j - 1, k)], vid[id(i, j, k)], vid[id(i - 1, j, k)]]);
  }
  return { pos, idx };
}
const C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]].map(([a, b]) => [C[a], C[b]]);
function grad(f, [x, y, z]) {
  const e = 1e-3;
  const g = [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)];
  const l = len(...g) || 1; return g.map((v) => v / l);
}
/** Distance travelled through the jelly going straight in from the surface: drives translucency. */
function thickness(f, p, n) {
  let t = 0.03;
  for (let i = 0; i < 60; i++) { const d = f(p[0] - n[0] * t, p[1] - n[1] * t, p[2] - n[2] * t); if (d > 0) break; t += Math.max(-d * 0.7, 0.008); }
  return Math.min(t, 1);
}
const out = {};
for (const [name, f, lo, hi, step] of [
  ['kitten0', kittenShape(false), [-0.42, -0.06, -0.42], [0.5, 0.64, 0.42], 0.0225],
  ['kitten1', kittenShape(true), [-0.42, -0.06, -0.42], [0.5, 0.64, 0.42], 0.0225],
  ['cat0', catShape(false), [-0.5, -0.06, -0.5], [0.62, 1.04, 0.56], 0.0275],
  ['cat1', catShape(true), [-0.5, -0.06, -0.5], [0.62, 1.04, 0.56], 0.0275],
  ['ball', ball(), [-0.6, -0.6, -0.6], [0.6, 0.6, 0.6], 0.12],
]) {
  const m = mesh(f, lo, hi, step), nv = m.pos.length / 3;
  if (nv > 65535) throw new Error('too many vertices');
  const N = Array.from({ length: nv }, (_, i) => grad(f, m.pos.slice(i * 3, i * 3 + 3)));
  let th = N.map((n, i) => thickness(f, m.pos.slice(i * 3, i * 3 + 3), n));
  const near = Array.from({ length: nv }, () => new Set());
  for (let t = 0; t < m.idx.length; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { near[m.idx[t + a]].add(m.idx[t + b]); near[m.idx[t + b]].add(m.idx[t + a]); }
  for (let k = 0; k < 24; k++) th = th.map((t, i) => { let s = 0; for (const q of near[i]) s += th[q]; return t * 0.4 + (0.6 * s) / (near[i].size || 1); }); // no hard creases in the glow
  const v = new Int16Array(nv * 8);
  for (let i = 0; i < nv; i++) {
    const p = m.pos.slice(i * 3, i * 3 + 3), n = N[i];
    v.set([...p.map((x) => Math.round(x * 16384)), Math.round(th[i] * 16384), ...n.map((x) => Math.round(x * 32767)), 0], i * 8);
  }
  out[name] = { v: Buffer.from(v.buffer).toString('base64'), i: Buffer.from(new Uint16Array(m.idx).buffer).toString('base64') };
  console.log(name, nv, 'verts', m.idx.length / 3, 'tris');
}
writeFileSync(new URL('../src/games/kucing/three/meshes.json', import.meta.url), JSON.stringify(out));
