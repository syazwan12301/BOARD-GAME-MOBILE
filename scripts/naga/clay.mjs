// The sculpting tools of the Gua Naga bake: distance fields to clean low meshes, swept horns and plates, wings, eyes, light in the creases, bones.
import { smin } from '../sdf.mjs';

const SCALE = 16, len = (x, y, z = 0) => Math.sqrt(x * x + y * y + z * z);
/** What a vertex is painted with. 0 to 0.5 runs from body to belly. The names after WHITE are finer bands inside DARK and WHITE: a shader that does not know them shows plain dark or plain white. */
export const TRIM = 0.65, DARK = 0.8, WHITE = 0.95, IRIS = 0.75, MOUTH = 0.82, TONGUE = 0.85, HORN = 0.89, GLOW = 0.99;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), step01 = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const flip = (p) => [Math.abs(p[0]), p[1], p[2]], mirror = (p) => [-p[0], p[1], p[2]];
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], mix = (a, b, t) => add(a, sub(b, a), t);
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (v) => { const l = len(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
export const spin = ([x, y], a) => { const c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; };
/** A smooth curve through points or numbers, t from 0 to 1. */
export const curve = (a, t) => {
  const x = clamp(t) * (a.length - 1), k = Math.min(a.length - 2, Math.floor(x)), u = x - k, g = (i) => a[clamp(i, 0, a.length - 1)];
  const c = (w, p, q, z) => 0.5 * (2 * p + (q - w) * u + (2 * w - 5 * p + 4 * q - z) * u * u + (3 * p - w - 3 * q + z) * u ** 3);
  return Array.isArray(a[0]) ? [0, 1, 2].map((j) => c(g(k - 1)[j], g(k)[j], g(k + 1)[j], g(k + 2)[j])) : g(k) + (g(k + 1) - g(k)) * u;
};
/** Where on a chain of points `p` is nearest: how far along 0..1 and how far off. */
export const along = (p, pts) => {
  let L = pts.lengths; if (!L) { L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + len(...sub(pts[i], pts[i - 1]))); pts.lengths = L; }
  let best = 1e9, t = 0;
  for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], u = p[0] - a[0], v = p[1] - a[1], w = p[2] - a[2], h = clamp((u * x + v * y + w * z) / (x * x + y * y + z * z)), d = len(u - x * h, v - y * h, w - z * h); if (d < best) { best = d; t = (L[i - 1] + (L[i] - L[i - 1]) * h) / L[L.length - 1]; } }
  return { t, d: best };
};
/** Capsules one after the other, joined softly. The same as the one in sdf.mjs, but quick. */
export const limb = (p, pts, r, k = 0.03) => {
  let d = 9;
  for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], u = p[0] - a[0], v = p[1] - a[1], w = p[2] - a[2], h = clamp((u * x + v * y + w * z) / (x * x + y * y + z * z)), c = len(u - x * h, v - y * h, w - z * h) - (r[i - 1] + (r[i] - r[i - 1]) * h); d = c > d + k ? d : smin(d, c, k); }
  return d;
};
/** A soft body part along a smooth curve. */
export const tube = (pts, r, n = pts.length * 3, k = 0.02) => { const q = Array.from({ length: n + 1 }, (_, i) => curve(pts, i / n)), w = q.map((_, i) => curve(r, i / n)); const mid = curve(pts, 0.5), R = Math.max(...q.map((v, i) => len(...sub(v, mid)) + w[i])); return (p) => { const o = len(...sub(p, mid)); if (o > R + 0.3) return o - R; return limb(p, q, w, k); }; };
const slope = (f, p, e = 1e-3) => [f([p[0] + e, p[1], p[2]]) - f([p[0] - e, p[1], p[2]]), f([p[0], p[1] + e, p[2]]) - f([p[0], p[1] - e, p[2]]), f([p[0], p[1], p[2] + e]) - f([p[0], p[1], p[2] - e])].map((v) => v / (2 * e));
/** From outside towards `to`, the first point on the surface. */
export const touch = (f, from, to) => { const d = unit(sub(to, from)), far = len(...sub(to, from)); let t = 0; for (let i = 0; i < 200 && t < far; i++) { const v = f(add(from, d, t)); if (v < 0.001) break; t += Math.max(0.0015, v * 0.6); } return add(from, d, t); };
const settle = (f, p, step, times = 3) => { for (let i = 0; i < times; i++) { const d = f(p), g = slope(f, p), m = Math.max(0.2, dot(g, g)); p = p.map((v, q) => v - clamp((g[q] * d) / m, -step, step)); } return p; };

/** Surface nets that only look near the surface, so fine steps stay quick. */
function nets(f, lo, hi, step, focus) {
  const B = 4, axes = lo.map((v, q) => { const a = [v]; while (a[a.length - 1] < hi[q] || (a.length - 1) % B) { const x = a[a.length - 1], k = focus ? step01(focus.r * 1.5, focus.r, Math.abs(x - focus.at[q])) : 0; a.push(x + step * (1 - 0.48 * k)); } return a; }), n = axes.map((a) => a.length), id = (i, j, k) => i + n[0] * (j + n[1] * k), val = new Float32Array(n[0] * n[1] * n[2]).fill(NaN);
  const on = (q, x) => { const i = Math.floor(x); return i >= n[q] - 1 ? axes[q][n[q] - 1] : axes[q][i] + (axes[q][i + 1] - axes[q][i]) * (x - i); }, at = (i, j, k) => [on(0, i), on(1, j), on(2, k)], reach = B * step * 1.75;
  for (let c = 0; c < n[2] - 1; c += B) for (let b = 0; b < n[1] - 1; b += B) for (let a = 0; a < n[0] - 1; a += B) {
    const mid = f(at(a + B / 2, b + B / 2, c + B / 2)), far = Math.abs(mid) > reach;
    for (let k = c; k <= c + B; k++) for (let j = b; j <= b + B; j++) for (let i = a; i <= a + B; i++) { const q = id(i, j, k); if (far) { if (Number.isNaN(val[q])) val[q] = mid; } else if (Number.isNaN(val[q]) || Math.abs(val[q]) > reach) val[q] = f(at(i, j, k)); }
  }
  const vid = new Int32Array(val.length).fill(-1), pos = [], tri = [];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let c = 0, x = 0, y = 0, z = 0; const v = CORNER.map(([a, b, d]) => val[id(i + a, j + b, k + d)]), neg = v[0] < 0; if (v.every((q) => q < 0 === neg)) continue;
    for (const [a, b] of EDGE) { if (v[a] < 0 === v[b] < 0) continue; const t = v[a] / (v[a] - v[b]), A = CORNER[a], C = CORNER[b]; c++; x += A[0] + (C[0] - A[0]) * t; y += A[1] + (C[1] - A[1]) * t; z += A[2] + (C[2] - A[2]) * t; }
    vid[id(i, j, k)] = pos.length; pos.push(settle(f, at(i + x / c, j + y / c, k + z / c), step * 0.5, 2));
  }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const a = val[id(i, j, k)] < 0, quad = (b, w, x, y, z) => { if (a === b) return; [w, x, y, z] = [vid[w], vid[x], vid[y], vid[z]]; if (a) tri.push([w, x, y], [w, y, z]); else tri.push([w, y, x], [w, z, y]); };
    quad(val[id(i + 1, j, k)] < 0, id(i, j - 1, k - 1), id(i, j, k - 1), id(i, j, k), id(i, j - 1, k));
    quad(val[id(i, j + 1, k)] < 0, id(i - 1, j, k - 1), id(i - 1, j, k), id(i, j, k), id(i, j, k - 1));
    quad(val[id(i, j, k + 1)] < 0, id(i - 1, j - 1, k), id(i, j - 1, k), id(i, j, k), id(i - 1, j, k));
  }
  return { pos, tri };
}
const CORNER = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], EDGE = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];

/** Cuts the mesh cleanly along g = 0 and gives the inside (g < 0) the paint `m`, so an edge of colour is an edge of the mesh. */
function cut({ pos, tri, mat }, g, m) {
  const v = pos.map(g), made = new Map(), T = [], M = [];
  for (const [a, b, c] of tri) for (const [i, j] of [[a, b], [b, c], [c, a]]) if (v[i] * v[j] < 0) { const t = v[i] / (v[i] - v[j]); if (t < 0.12) v[i] = 0; else if (t > 0.88) v[j] = 0; }
  const half = (i, j) => { const k = i < j ? `${i},${j}` : `${j},${i}`; if (!made.has(k)) { let lo = 0, hi = 1; for (let s = 0; s < 7; s++) { const t = (lo + hi) / 2; if (g(mix(pos[i], pos[j], t)) < 0 === v[i] < 0) lo = t; else hi = t; } made.set(k, pos.length); pos.push(mix(pos[i], pos[j], (lo + hi) / 2)); } return made.get(k); };
  const put = (t, side, old) => { T.push(t); M.push(side < 0 ? m : old); };
  tri.forEach((t, n) => {
    const s = t.map((i) => Math.sign(v[i])), old = mat[n];
    if (!(s.includes(1) && s.includes(-1))) { const sum = s[0] + s[1] + s[2]; put(t, sum || g(mix(mix(pos[t[0]], pos[t[1]], 0.5), pos[t[2]], 1 / 3)), old); return; }
    const z = s.indexOf(0);
    if (z >= 0) { const [a, b, c] = [t[z], t[(z + 1) % 3], t[(z + 2) % 3]], h = half(b, c); put([a, b, h], v[b], old); put([a, h, c], v[c], old); return; }
    const o = s.findIndex((q) => q === -(s[0] + s[1] + s[2])), [a, b, c] = [t[o], t[(o + 1) % 3], t[(o + 2) % 3]], x = half(a, b), y = half(a, c);
    put([a, x, y], v[a], old); put([x, b, c], v[b], old); put([x, c, y], v[b], old);
  });
  return { pos, tri: T, mat: M };
}

/** Fewer triangles for the same shape: collapses the edge that changes the surface least, again and again. `care` makes a place worth more. */
function thin({ pos, tri, mat }, goal, care = () => 1) {
  const N = pos.length, P = pos.map((p) => p.slice()), F = tri.map((t) => t.slice()), live = new Uint8Array(F.length).fill(1), Q = Array.from({ length: N }, () => new Float64Array(10)), near = Array.from({ length: N }, () => []), age = new Uint32Array(N), gone = new Uint8Array(N), worth = P.map(care);
  const normal = (a, b, c) => cross(sub(b, a), sub(c, a));
  const plane = (q, n, d, w) => { const [a, b, c] = n; const k = [a * a, a * b, a * c, a * d, b * b, b * c, b * d, c * c, c * d, d * d]; for (let i = 0; i < 10; i++) q[i] += k[i] * w; };
  const sides = new Map();
  F.forEach((f, i) => { const n = normal(...f.map((v) => P[v])), area = len(...n) / 2, u = unit(n), d = -dot(u, P[f[0]]); for (const v of f) { near[v].push(i); plane(Q[v], u, d, area); } for (const [a, b] of [[f[0], f[1]], [f[1], f[2]], [f[2], f[0]]]) { const k = a < b ? a * N + b : b * N + a, e = sides.get(k); if (e) e.push(i); else sides.set(k, [i]); } });
  for (const [k, fs] of sides) if (fs.length !== 2 || mat[fs[0]] !== mat[fs[1]]) { const a = Math.floor(k / N), b = k % N, ab = sub(P[b], P[a]), l = len(...ab); for (const f of fs) { const u = unit(cross(ab, normal(...F[f].map((v) => P[v])))), d = -dot(u, P[a]); for (const v of [a, b]) plane(Q[v], u, d, l * l * 6); } }
  const err = (q, [x, y, z]) => q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9];
  const heap = [], up = (i) => { const h = heap[i]; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= h[0]) break; heap[i] = heap[p]; i = p; } heap[i] = h; }, pop = () => { const top = heap[0], h = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= h[0]) break; heap[i] = heap[c]; i = c; } heap[i] = h; } return top; };
  const offer = (a, b) => {
    const q = Q[a].map((v, i) => v + Q[b][i]), A = [q[0], q[1], q[2]], B = [q[1], q[4], q[5]], C = [q[2], q[5], q[7]], R = [-q[3], -q[6], -q[8]], det = dot(A, cross(B, C)), mid = mix(P[a], P[b], 0.5), l = len(...sub(P[a], P[b])); let best = mid, e = err(q, mid);
    if (Math.abs(det) > 1e-14) { const x = [dot(R, cross(B, C)) / det, dot(A, cross(R, C)) / det, dot(A, cross(B, R)) / det]; if (len(...sub(x, mid)) < l * 1.2) { const s = err(q, x); if (s < e) { best = x; e = s; } } }
    for (const p of [P[a], P[b]]) { const s = err(q, p); if (s < e) { best = p; e = s; } }
    heap.push([(Math.max(e, 0) + l ** 4 * 2e-4) * Math.max(worth[a], worth[b]), a, b, age[a], age[b], best]); up(heap.length - 1);
  };
  for (const k of sides.keys()) offer(Math.floor(k / N), k % N);
  let left = F.length; const ring = (v) => { const s = new Set(); for (const f of near[v]) if (live[f]) for (const w of F[f]) if (w !== v) s.add(w); return s; };
  while (left > goal && heap.length) {
    const [, a, b, x, y, to] = pop(); if (gone[a] || gone[b] || age[a] !== x || age[b] !== y) continue;
    const ra = ring(a), rb = ring(b); let both = 0; for (const v of ra) if (rb.has(v)) both++; if (both !== 2) continue;
    let ok = true; for (const v of [a, b]) for (const f of near[v]) { if (!live[f] || !ok) continue; const t = F[f]; if (t.includes(a) && t.includes(b)) continue; const n0 = normal(...t.map((w) => P[w])), n1 = normal(...t.map((w) => (w === v ? to : P[w]))), l1 = len(...n1); if (dot(n0, n1) < 0.35 * len(...n0) * l1 || l1 < 1e-9) ok = false; }
    if (!ok) continue;
    P[a] = to.slice(); gone[b] = 1; age[a]++; worth[a] = Math.max(worth[a], worth[b]); for (let i = 0; i < 10; i++) Q[a][i] += Q[b][i];
    for (const f of near[b]) { if (!live[f]) continue; if (F[f].includes(a)) { live[f] = 0; left--; } else { F[f][F[f].indexOf(b)] = a; near[a].push(f); } }
    near[a] = near[a].filter((f) => live[f]); for (const v of ring(a)) offer(a, v);
  }
  const T = [], M = []; F.forEach((f, i) => { if (live[i]) { T.push(f); M.push(mat[i]); } });
  return { pos: P, tri: T, mat: M };
}

/** A figure in the making. `field` gives the bones at a place, `body` is the soft shape the hard parts are stuck into. */
export class Clay {
  p = []; n = []; w = []; r = []; i = []; lids = []; field = () => [0, 0, 0, 0]; body = null;
  vert(p, n, paint, bone) { this.p.push(p); this.n.push(n); this.w.push(paint); this.r.push(bone ?? this.field(p)); return this.p.length - 1; }
  /** Bones for a hard part: `at` a point takes the bones of that point as a whole, a function decides for itself. */
  bones(at) { if (!at) return () => undefined; if (typeof at === 'function') return at; const r = this.field(at); return () => r; }
  /** The surface of a distance field. `cuts` is a list of [g, paint]: where g < 0 the surface is painted flat with a clean edge. */
  skin(f, lo, hi, step, goal, { paint = 0, cuts = [], care, bone, floor = true, focus } = {}) {
    let m = nets(f, lo, hi, step, focus); m.mat = m.tri.map(() => -1); for (const [g, w] of cuts) m = cut(m, g, w);
    m = thin(m, goal, care); const seen = new Map(), at = this.bones(bone), P = m.pos.map(() => null);
    m.tri.forEach((t, k) => { if (floor && t.every((v) => m.pos[v][1] < 0.012)) return; // nobody sees the soles
      this.i.push(...t.map((v) => { const key = `${v}/${m.mat[k]}`; if (!seen.has(key)) { const p = (P[v] ??= settle(f, m.pos[v], step * 0.4)), n = unit(slope(f, p, 5e-3)); seen.set(key, this.vert([p[0], floor ? Math.max(0, p[1]) : p[1], p[2]], n, m.mat[k] >= 0 ? m.mat[k] : typeof paint === 'function' ? paint(p, n) : paint, at(p))); } return seen.get(key); })); });
    return this;
  }
  /** A grid of points spot(u, v) as a smooth sheet. `bands` lists where along v the paint changes: [[v, paint], ...]. */
  sheet(spot, U, V, { paint = TRIM, bone, wrap = false, bury = 0, out } = {}) {
    const e = 1e-3, at = this.bones(bone), id = [], rows = V.length ? V : Array.from({ length: V + 1 }, (_, k) => k / V);
    const norm = (u, v) => { const a = Math.max(0, v - e), b = Math.min(1, v + e), l = wrap ? u - e : Math.max(0, u - e), r = wrap ? u + e : Math.min(1, u + e); return unit(cross(sub(spot(r, v), spot(l, v)), sub(spot(u, b), spot(u, a)))); };
    const strips = Array.isArray(paint) ? paint : [[1, paint]]; let from = 0;
    for (const [till, w] of strips) {
      const vs = rows.filter((v) => v >= from - 1e-6 && v <= till + 1e-6), start = id.length;
      // A band thinner than a row still has its two edges.
      if (!vs.length || vs[0] > from + 1e-6) vs.unshift(from); if (vs[vs.length - 1] < till - 1e-6) vs.push(till);
      vs.forEach((v) => id.push(Array.from({ length: U + (wrap ? 0 : 1) }, (_, k) => { const u = k / U, p = spot(u, v); let n = norm(u, v >= 1 ? 1 - 4 * e : v || 2 * e); if (len(...n) < 0.5) n = unit(out ? out(p, u, v) : [0, 1, 0]); if (len(...n) < 0.5) n = norm(u, Math.max(0.02, v - 0.02)); if (out && dot(n, out(p, u, v)) < 0) n = n.map((c) => -c); return this.vert([p[0], Math.max(0, p[1]), p[2]], n, typeof w === 'function' ? w(p, u, v) : w, at(p, u, v)); })));
      for (let j = start + 1; j < id.length; j++) for (let k = 0; k < U; k++) { const l = (k + 1) % id[j].length, q = [id[j - 1][k], id[j - 1][l], id[j][l], id[j][k]]; if (bury !== null && this.body && q.every((v) => this.body(this.p[v]) < -0.012)) continue; if (len(...sub(this.p[q[0]], this.p[q[1]])) > 1e-5) this.i.push(q[0], q[1], q[2]); if (len(...sub(this.p[q[2]], this.p[q[3]])) > 1e-5) this.i.push(q[0], q[2], q[3]); }
      from = till;
    }
    return this;
  }
  /** A horn, plate, leaf or claw: a shape swept along a curve, `a` wide and `b` thick, its face turned to `up`. */
  sweep(path, a, b, { up, sides = 7, rings = 7, paint = TRIM, bone, keel = 0, ribs = 0, start = 0 } = {}) {
    // The frame is carried along the curve, so it never flips where the curve turns.
    const N = 32, way = (t) => unit(sub(curve(path, Math.min(1, t + 0.02)), curve(path, Math.max(0, t - 0.02)))), frames = []; let hold = up;
    for (let k = 0; k <= N; k++) { const d = way(k / N); if (!k) { if (!hold || Math.abs(dot(unit(hold), d)) > 0.94) hold = Math.abs(d[1]) < 0.7 ? [0, 1, 0] : [0, 0, 1]; } const s = unit(cross(hold, d)); hold = cross(d, s); frames.push([s, hold]); }
    const axis = (t) => { const x = clamp(t) * N, i = Math.min(N - 1, Math.floor(x)); return [unit(mix(frames[i][0], frames[i + 1][0], x - i)), unit(mix(frames[i][1], frames[i + 1][1], x - i))]; };
    const spot = (u, v) => { const [s, o] = axis(v), k = u * Math.PI * 2, c = Math.cos(k), z = Math.sin(k), fat = 1 + (ribs ? (0.26 * Math.abs(Math.sin((v - start) * ribs * Math.PI)) ** 0.6 - 0.12) * Math.min(1, 1.6 - 1.6 * v) : 0); return add(add(curve(path, v), s, curve(a, v) * c * fat), o, curve(b, v) * fat * (z * (1 - keel) + keel * Math.sign(z) * (1 - Math.abs(c)))); };
    const mid = (p, u, v) => sub(p, curve(path, v));
    return this.sheet(spot, sides, rings, { paint, bone, wrap: true, out: mid });
  }
  /** The same sweep on the left and the right. */
  both(path, a, b, o = {}) { const turn = (up) => up && mirror(up), bone = Array.isArray(o.bone) ? mirror(o.bone) : o.bone; this.sweep(path, a, b, o); return this.sweep(path.map(mirror), a, b, { ...o, up: turn(o.up), bone }); }
  /** A wing with an arm, fingers from the wrist and a scalloped skin between them. Points are from the shoulder, for the +x side; `side` picks one. */
  wing(shoulder, { elbow, wrist, tips, hip }, { bone = 0.03, sag = 0.1, bite = 0.2, sides = [1, -1], bones, paint, claw = 1, seg = 5, long = 5 } = {}) {
    const most = Math.max(...tips.map((t) => len(...t)));
    for (const s of sides) {
      const at = (q) => [s * (shoulder[0] + q[0]), shoulder[1] + q[1], shoulder[2] + q[2]], w = bones ? (p) => bones(p, s) : (p) => { const d = len(...sub(p, at([0, 0, 0]))) / most, r = this.field(at([0, 0, 0])); return [s * (0.5 * step01(0.0, 0.3, d) + 0.5 * clamp(d)), 0, r[2], 0]; };
      const finger = (t, v) => { const m = mix(wrist, t, 0.5), o = [0, 0.05 * len(...sub(t, wrist)), 0.02]; return curve([wrist, add(m, o), t], v); };
      const skinny = (p, u, v) => (paint ?? 0.1) + 0.36 * step01(0.15, 1, v);
      const sheet = (a, b, face) => this.sheet((u, v) => { const k = Math.sin(Math.PI * u), full = 1 - bite * k * v ** 1.5, A = a(v * full), B = b(v * full), p = mix(A, B, u); return at(add(p, face, -sag * k * Math.sin(Math.PI * Math.min(1, 0.25 + 0.6 * v)) * len(...sub(A, B)))); }, seg, long, { paint: skinny, bone: w, bury: 0, out: () => [0, 0.25, 1] });
      for (let k = 0; k + 1 < tips.length; k++) sheet((v) => finger(tips[k], v), (v) => finger(tips[k + 1], v), unit([0.1, -0.2, 1]));
      const last = tips[tips.length - 1]; sheet((v) => finger(last, v), (v) => mix([0, 0, 0], hip, v), unit([0.1, -0.2, 1]));
      // The skin above the elbow, between the arm and the line from shoulder to wrist.
      this.sheet((u, v) => at(mix(mix([0, 0, 0], wrist, u), curve([[0, 0, 0], elbow, wrist], u), v)), 5, 1, { paint: 0.1, bone: w, out: () => [0, 0.25, 1] });
      this.sweep([[0, 0, 0], elbow, wrist].map(at), [bone * 1.9, bone * 1.45, bone * 1.25], [bone * 1.9, bone * 1.45, bone * 1.25], { up: [0, 0, 1], sides: 7, rings: 6, paint: 0, bone: w });
      tips.forEach((t, k) => this.sweep([wrist, add(mix(wrist, t, 0.5), [0, 0.05 * len(...sub(t, wrist)), 0.02]), t].map(at), [bone * (k ? 0.95 : 1.2), bone * 0.7, 0.003], [bone * (k ? 0.95 : 1.2), bone * 0.7, 0.003], { up: [0, 0, 1], sides: 5, rings: 5, paint: k ? TRIM : [[0.8, TRIM], [1, HORN]], bone: w }));
      if (claw) this.sweep([wrist, add(wrist, [0.01, bone * 2, bone]), add(wrist, [0.05, bone * 3.6, bone * 1.5])].map(at), [bone * 1.25, bone * 0.9, 0.002], [bone * 1.25, bone * 0.9, 0.002], { up: [0, 0, 1], sides: 5, rings: 3, paint: HORN, bone: w });
    }
    return this;
  }
  /** One eye: white, iris, pupil and two lights, and behind them the closed lid that a blink uncovers. */
  eye(at, r, look, { tall = 1.12, iris = 1.0, pupil = 0.7, slit = 0.88 } = {}) {
    const z = unit(look), x = unit(cross([0, 1, 0], z)), y = cross(z, x), R = [...this.field(at)]; R[2] = 1; R[3] = 1; const shut = [R[0], R[1], 1, 0];
    const ball = (k) => (a, b, w = 1) => { const c = Math.sin(b), q = [Math.cos(a) * c * w, Math.sin(a) * c, 0], l = Math.min(1, len(q[0], q[1])); return add(add(add(at, x, q[0] * r * k), y, q[1] * r * k * tall), z, Math.sqrt(1 - l * l) * r * k); };
    const white = ball(1), full = 1.5, face = (p) => sub(p, at), ring = (f, from, to, paint, bone, U, V, k = 1) => this.sheet((u, v) => f(u * Math.PI * 2, from + (to - from) * v, k), U, V, { paint, bone, wrap: true, bury: null, out: face });
    ring(white, iris, full, WHITE, () => R, 24, 2);
    this.sheet((u, v) => white(u * Math.PI * 2, pupil + (iris - pupil) * v, slit + (1 - slit) * v), 24, 1, { paint: IRIS, bone: () => R, wrap: true, bury: null, out: face });
    ring(white, 0.001, pupil, DARK, () => R, 24, 2, slit);
    const light = (cx, cy, s) => { const g = ball(1.03); this.sheet((u, v) => { const a = u * Math.PI * 2, X = cx + Math.cos(a) * v * s, Y = cy + Math.sin(a) * v * s; return g(Math.atan2(Y, X), Math.hypot(X, Y)); }, 14, 1, { paint: WHITE, bone: () => R, wrap: true, bury: null, out: face }); };
    light(-0.27, 0.4, 0.27); light(0.32, -0.34, 0.13);
    const from = this.p.length, lid = ball(0.9); ring(lid, 0.001, 1.4, 0.0, () => shut, 14, 3);
    const seam = ball(0.93); this.sheet((u, v) => { const a = (u - 0.5) * 2.1, w = 0.075 * (1 - (2 * u - 1) ** 2 * 0.7), Y = -0.34 + 0.32 * a * a * 0.6 + (v - 0.5) * 2 * w; return seam(Math.atan2(Y, a), Math.hypot(a, Y)); }, 8, 1, { paint: DARK, bone: () => shut, bury: null, out: face });
    for (let k = from; k < this.p.length; k++) this.lids.push(k);
    return this;
  }
  /** How open the sky is above every vertex, from rays against the figure itself and the floor. */
  shade(rays = 40, far = 0.55, floor = true) {
    const T = []; for (let k = 0; k < this.i.length; k += 3) T.push([this.p[this.i[k]], this.p[this.i[k + 1]], this.p[this.i[k + 2]]]);
    const build = (ids) => { const lo = [9, 9, 9], hi = [-9, -9, -9]; for (const t of ids) for (const v of T[t]) for (let q = 0; q < 3; q++) { lo[q] = Math.min(lo[q], v[q]); hi[q] = Math.max(hi[q], v[q]); } if (ids.length <= 6) return { lo, hi, ids }; const d = sub(hi, lo), ax = d.indexOf(Math.max(...d)), mid = (t) => T[t][0][ax] + T[t][1][ax] + T[t][2][ax]; ids.sort((a, b) => mid(a) - mid(b)); const h = ids.length >> 1; return { lo, hi, a: build(ids.slice(0, h)), b: build(ids.slice(h)) }; };
    const root = build(T.map((_, k) => k)), dirs = Array.from({ length: rays }, (_, k) => { const h = Math.sqrt((k + 0.5) / rays), a = k * 2.399963; return [Math.cos(a) * Math.sqrt(1 - h * h), Math.sin(a) * Math.sqrt(1 - h * h), h]; });
    const cast = (o, d) => { const inv = d.map((v) => 1 / (v || 1e-9)), stack = [root]; let best = far; while (stack.length) { const b = stack.pop(); let t0 = 0, t1 = best; for (let q = 0; q < 3; q++) { const a = (b.lo[q] - o[q]) * inv[q], c = (b.hi[q] - o[q]) * inv[q]; t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c)); } if (t0 > t1) continue; if (!b.ids) { stack.push(b.a, b.b); continue; } for (const k of b.ids) { const [A, B, C] = T[k], e1 = sub(B, A), e2 = sub(C, A), h = cross(d, e2), det = dot(e1, h); if (Math.abs(det) < 1e-12) continue; const s = sub(o, A), u = dot(s, h) / det; if (u < 0 || u > 1) continue; const q = cross(s, e1), v = dot(d, q) / det; if (v < 0 || u + v > 1) continue; const t = dot(e2, q) / det; if (t > 0.004 && t < best) best = t; } } return best; };
    const raw = this.p.map((p, k) => { const n = this.n[k], x = unit(cross(Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n)), y = cross(n, x), o = add(p, n, 0.008); let open = 0; for (const d of dirs) { const w = add(add(x.map((v) => v * d[0]), y, d[1]), n, d[2]); let t = cast(o, w); if (floor && w[1] < 0) t = Math.min(t, (o[1] + 0.01) / -w[1]); open += Math.min(1, t / far) ** 0.7; } return open / rays; });
    // Soften between neighbours, also across an edge of colour.
    const key = this.p.map((p) => p.map((v) => Math.round(v * 2000)).join()), sum = new Map(), put = (k, v, w) => { const s = sum.get(k) ?? [0, 0]; s[0] += v * w; s[1] += w; sum.set(k, s); }; key.forEach((k, v) => put(k, raw[v], 2)); for (let k = 0; k < this.i.length; k += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const u = this.i[k + a], v = this.i[k + b]; if (dot(this.n[u], this.n[v]) > 0.3) { put(key[u], raw[v], 0.5); put(key[v], raw[u], 0.5); } }
    this.o = this.p.map((_, v) => { const [s, w] = sum.get(key[v]); return clamp(((s / w) - 0.12) / 0.72) ** 1.15; });
    for (const k of this.lids) this.o[k] = 0.9; // in the dark behind the eye now, in the light when it blinks
    return this;
  }
  /** Drops what nothing uses and sorts triangles so neighbours stay together. */
  tidy() { const to = new Map(), order = []; this.i = this.i.map((v) => { if (!to.has(v)) { to.set(v, order.length); order.push(v); } return to.get(v); }); for (const k of ['p', 'n', 'w', 'r']) this[k] = order.map((v) => this[k][v]); if (this.o) this.o = order.map((v) => this.o[v]); return this; }
  pack() {
    this.tidy(); const nv = this.p.length, v = new Int16Array(nv * 8), r = new Int8Array(nv * 4), q = (x) => Math.round(clamp(x, -1, 1) * 32767);
    if (nv > 65535) throw new Error('too many vertices');
    for (let k = 0; k < nv; k++) { v.set([...this.p[k].map((c) => q(c / SCALE)), q(this.o ? this.o[k] : 1), ...this.n[k].map(q), q(this.w[k])], k * 8); r.set(this.r[k].map((c) => Math.round(clamp(c, -1, 1) * 127)), k * 4); }
    if ([...v].some(Number.isNaN)) throw new Error('not a number');
    return { v: Buffer.from(v.buffer).toString('base64'), i: Buffer.from(new Uint16Array(this.i).buffer).toString('base64'), r: Buffer.from(r.buffer).toString('base64') };
  }
}
