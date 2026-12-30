// Bakes the cats: smooth SDF -> surface nets mesh -> quantised base64. No dependencies.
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

/** Head, in its own space: +z is the nose. `k` scales a kitten's rounder skull and shorter muzzle. */
export const HEADS = {
  kitten: { c: [0, 0.375, 0.07], tilt: 0.62, s: 1.0 },
  cat: { c: [0, 0.69, 0.09], tilt: 0.60, s: 1.04 },
};
const toHead = (h, x, y, z) => {
  const c = Math.cos(h.tilt), s = Math.sin(h.tilt), Y = y - h.c[1], Z = z - h.c[2];
  return [(x - h.c[0]) / h.s, (Y * c - Z * s) / h.s, (Y * s + Z * c) / h.s];
};
function head(h, young) {
  return (x, y, z) => {
    const [px, v, w] = toHead(h, x, y, z), u = Math.abs(px);
    let d = ell(u, v, w, 0.2, 0.172, 0.172);                                       // skull
    d = smin(d, ell(u - 0.095, v + 0.05, w - 0.05, 0.1, 0.085, 0.09), 0.07);        // cheeks
    d = smin(d, ell(u, v - 0.0, w - 0.13, 0.04, 0.075, 0.055), 0.06);               // bridge of the nose
    d = smin(d, ell(u - 0.034, v + 0.062, w - 0.168, 0.05, 0.04, young ? 0.036 : 0.046), 0.03); // whisker pads
    d = smin(d, ell(u, v + 0.1, w - 0.142, 0.042, 0.028, 0.035), 0.03);             // chin
    d = smin(d, len(u, v + 0.03, w - (young ? 0.198 : 0.206)) - 0.017, 0.016);      // nose
    d = smax(d, -(len(u - 0.083, v - 0.018, w - 0.206) - 0.05), 0.03);              // eye sockets
    d = Math.min(d, len(u - 0.08, v - 0.016, w - 0.116) - 0.057);                   // eyeballs
    // Ears: flat triangles, hollow at the front.
    const e = young ? 0.27 : 0.285;
    const ear = cap([u, v, (w + 0.02) * 1.6], [0.112, 0.105, 0], [0.162, e, -0.02], 0.082, 0.02) / 1.5;
    const cup = cap([u, v, (w - 0.034) * 1.6], [0.118, 0.13, 0], [0.163, e - 0.035, -0.02], 0.05, 0.006) / 1.5;
    d = smin(d, smax(ear, -cup, 0.012), 0.03);
    return d * h.s;
  };
}
const chain = (p, pts, r0, r1) => pts.slice(1).reduce((d, q, i) => {
  const n = pts.length - 1, at = (t) => r0 + (r1 - r0) * t;
  return smin(d, cap(p, pts[i], q, at(i / n), at((i + 1) / n)), 0.03);
}, 9);

function kittenShape() {
  const hd = head(HEADS.kitten, true);
  return (x, y, z) => {
    const ax = Math.abs(x);
    let d = ell(x, y - 0.17, z + 0.07, 0.165, 0.165, 0.185);                        // little pot belly
    d = smin(d, ell(x, y - 0.24, z - 0.0, 0.13, 0.13, 0.12), 0.08);                 // chest
    d = smin(d, ell(ax - 0.125, y - 0.09, z + 0.05, 0.07, 0.09, 0.12), 0.05);       // haunches
    d = smin(d, cap([ax, y, z], [0.07, 0.2, 0.075], [0.074, 0.05, 0.12], 0.05, 0.043), 0.035); // front legs
    d = smin(d, ell(ax - 0.074, y - 0.036, z - 0.145, 0.05, 0.036, 0.06), 0.025);   // front paws
    d = smin(d, ell(ax - 0.165, y - 0.032, z - 0.07, 0.044, 0.032, 0.066), 0.03);   // back paws
    d = smin(d, chain([x, y, z], [[0.05, 0.08, -0.22], [0.2, 0.09, -0.29], [0.29, 0.2, -0.28], [0.3, 0.33, -0.25]], 0.042, 0.03), 0.04);
    return smax(smin(d, hd(x, y, z), 0.05), -y, 0.02);
  };
}
function catShape() {
  const hd = head(HEADS.cat, false);
  return (x, y, z) => {
    const ax = Math.abs(x);
    let d = ell(x, y - 0.21, z + 0.12, 0.225, 0.205, 0.23);                         // hips
    d = smin(d, ell(x, y - 0.4, z + 0.01, 0.165, 0.24, 0.155), 0.12);               // chest and shoulders
    d = smin(d, ell(ax - 0.175, y - 0.13, z + 0.04, 0.09, 0.13, 0.165), 0.06);      // haunches
    d = smin(d, cap([ax, y, z], [0.08, 0.36, 0.1], [0.08, 0.05, 0.165], 0.06, 0.046), 0.04);
    d = smin(d, ell(ax - 0.08, y - 0.038, z - 0.195, 0.054, 0.038, 0.066), 0.025);
    d = smin(d, ell(ax - 0.205, y - 0.034, z - 0.11, 0.048, 0.034, 0.075), 0.03);
    // Tail swept round one side and resting by the paws.
    d = smin(d, chain([x, y, z], [[0.04, 0.09, -0.33], [0.24, 0.065, -0.34], [0.37, 0.055, -0.16], [0.375, 0.055, 0.06], [0.29, 0.06, 0.22]], 0.052, 0.04), 0.035);
    return smax(smin(d, hd(x, y, z), 0.07), -y, 0.02);
  };
}
/** How long the fur is here, 0..1: none on eyes, nose and inner ears, short on face and paws, a ruff on the chest. */
function furLength(kind, [x, y, z]) {
  const h = HEADS[kind], [px, v, w] = toHead(h, x, y, z), u = Math.abs(px);
  const step = (a, b, t) => { const q = Math.min(1, Math.max(0, (t - a) / (b - a))); return q * q * (3 - 2 * q); };
  let f = 0.75;
  if (len(px, v, w) < 0.36) {
    f = 0.75 - 0.35 * step(0.0, 0.12, w) + 0.35 * step(0.12, 0.19, u) * step(0.05, -0.03, v);
    f *= step(0.054, 0.084, len(u - 0.081, v - 0.018)) + step(0.03, 0.0, w);
    f = Math.min(f, 0.8) * Math.max(step(0.03, 0.055, len(u, v + 0.045)), step(0.12, 0.05, w));
    f *= 1 - step(0.09, 0.15, v) * step(0.05, 0.09, u) * (w > -0.045 ? 1 : 0.65); // ears: velvet, bare inside
  } else {
    f += 0.4 * step(0.02, 0.14, z) * step(h.c[1] * 0.35, h.c[1] * 0.6, y) * step(0.14, 0.05, Math.abs(x)); // bib
    f *= 0.3 + 0.7 * step(0.02, 0.1, y);
  }
  return Math.min(1, Math.max(0, f));
}
/** Whiskers: thin three-sided spikes, appended to the skin mesh and flagged. */
function whiskers(kind, m) {
  const h = HEADS[kind], c = Math.cos(h.tilt), s = Math.sin(h.tilt), flags = new Map();
  const back = ([u, v, w]) => [u * h.s, (v * c + w * s) * h.s + h.c[1], (-v * s + w * c) * h.s + h.c[2]];
  for (const side of [-1, 1]) for (const [v0, v1] of [[-0.048, -0.02], [-0.062, -0.075], [-0.076, -0.13]]) {
    const pts = [[0.05, v0, 0.195], [0.14, (v0 + v1) / 2 + 0.012, 0.2], [0.25, v1, 0.15]].map(([u, v, w]) => [u * side, v, w]);
    const base = m.pos.length / 3;
    pts.forEach((q, i) => { const r = [0.0042, 0.003, 0.0006][i]; for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; flags.set(m.pos.length / 3, 1); m.pos.push(...back([q[0], q[1] + Math.cos(a) * r, q[2] + Math.sin(a) * r])); } });
    for (let i = 0; i < 2; i++) for (let k = 0; k < 3; k++) { const a = base + i * 3 + k, b = base + i * 3 + ((k + 1) % 3); m.idx.push(a, b, a + 3, b, b + 3, a + 3, b, a, a + 3, b + 3, b, a + 3); }
  }
  return flags;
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
    for (let it = 0; it < 3; it++) { const e = 1e-3, d = f(...p), g = [f(p[0] + e, p[1], p[2]) - f(p[0] - e, p[1], p[2]), f(p[0], p[1] + e, p[2]) - f(p[0], p[1] - e, p[2]), f(p[0], p[1], p[2] + e) - f(p[0], p[1], p[2] - e)].map((v) => v / (2 * e)); const m2 = Math.max(0.2, g[0] ** 2 + g[1] ** 2 + g[2] ** 2); for (let q = 0; q < 3; q++) p[q] -= Math.max(-step * 0.5, Math.min(step * 0.5, (g[q] * d) / m2)); }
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
/** Ambient occlusion from the distance field: soft creases under the chin, between the legs. */
function occlusion(f, p, n) {
  let o = 0;
  for (let i = 1; i <= 5; i++) { const h = 0.028 * i; o += (h - f(p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h)) * 0.75 ** i; }
  return Math.min(1, Math.max(0, 1 - 4.2 * o));
}
const out = {};
const KIT = [[-0.34, -0.05, -0.4], [0.42, 0.78, 0.42]], CAT = [[-0.4, -0.05, -0.5], [0.52, 1.12, 0.46]];
for (const [name, kind, f, [lo, hi], step] of [
  ['kitten', 'kitten', kittenShape(), KIT, 0.0145],
  ['cat', 'cat', catShape(), CAT, 0.018],
  ['kittenFur', 'kitten', kittenShape(), KIT, 0.024], // coarser: drawn once per fur layer
  ['catFur', 'cat', catShape(), CAT, 0.031],
  ['ball', '', ball(), [[-0.6, -0.6, -0.6], [0.6, 0.6, 0.6]], 0.15],
]) {
  const fur = name.endsWith('Fur'), m = mesh(f, lo, hi, step);
  const flags = kind && !fur ? whiskers(kind, m) : new Map();
  const nv = m.pos.length / 3;
  if (nv > 65535) throw new Error('too many vertices');
  const v = new Int16Array(nv * 8);
  for (let i = 0; i < nv; i++) {
    const p = m.pos.slice(i * 3, i * 3 + 3), n = flags.has(i) ? [0, 0.7, 0.7] : grad(f, p);
    const extra = fur ? furLength(kind, p) : flags.has(i) ? 1 : 0; // fur length, or whisker flag
    v.set([...p.map((x) => Math.round(x * 16384)), Math.round((kind && !flags.has(i) ? occlusion(f, p, n) : 1) * 16384), ...n.map((x) => Math.round(x * 32767)), Math.round(extra * 32767)], i * 8);
  }
  out[name] = { v: Buffer.from(v.buffer).toString('base64'), i: Buffer.from(new Uint16Array(m.idx).buffer).toString('base64') };
  console.log(name, nv, 'verts', m.idx.length / 3, 'tris');
}
writeFileSync(new URL('../src/games/kucing/three/meshes.json', import.meta.url), JSON.stringify(out));
