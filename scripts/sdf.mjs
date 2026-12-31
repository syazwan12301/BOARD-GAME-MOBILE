// Smooth distance fields and the surface-nets mesher shared by the bake scripts.
export const len = Math.hypot;
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - (h * h * h * k) / 6; };
export const smax = (a, b, k) => -smin(-a, -b, k);
export const ell = (x, y, z, rx, ry, rz) => { const k0 = len(x / rx, y / ry, z / rz), k1 = len(x / (rx * rx), y / (ry * ry), z / (rz * rz)); return k1 < 1e-9 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1; };
export const cap = (p, a, b, r0, r1) => {
  const ba = b.map((v, i) => v - a[i]), pa = p.map((v, i) => v - a[i]);
  const h = Math.min(1, Math.max(0, (pa[0] * ba[0] + pa[1] * ba[1] + pa[2] * ba[2]) / (ba[0] ** 2 + ba[1] ** 2 + ba[2] ** 2)));
  return len(pa[0] - ba[0] * h, pa[1] - ba[1] * h, pa[2] - ba[2] * h) - (r0 + (r1 - r0) * h);
};

/** One capsule per bone; `r` is a radius per joint. */
export const limb = (p, pts, r, k = 0.03) => pts.slice(1).reduce((d, q, i) => smin(d, cap(p, pts[i], q, r[i], r[i + 1]), k), 9);
export function mesh(f, lo, hi, step) {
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
export function grad(f, [x, y, z]) {
  const e = 1e-3;
  const g = [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)];
  const l = len(...g) || 1; return g.map((v) => v / l);
}
/** Ambient occlusion from the distance field: soft creases under the chin, between the legs. */
export function occlusion(f, p, n) {
  let o = 0;
  for (let i = 1; i <= 5; i++) { const h = 0.028 * i; o += (h - f(p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h)) * 0.75 ** i; }
  return Math.min(1, Math.max(0, 1 - 4.2 * o));
}
