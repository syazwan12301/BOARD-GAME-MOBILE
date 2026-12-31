// Bakes Gua Naga's dragons, explorer, tokens and hill. A cave space is 2.3 wide; dragons face +z. Same mesher as the cats.
import { writeFileSync } from 'node:fs';
import { cap, ell, grad, len, limb, mesh, occlusion, smax, smin } from './sdf.mjs';

const SCALE = 16;
/** What a vertex is painted with: 0 to 0.5 runs from body to belly. */
const TRIM = 0.65, DARK = 0.8, WHITE = 0.95;
const flip = (p) => [Math.abs(p[0]), p[1], p[2]];
const box = (x, y, z, bx, by, bz, r) => { const q = [Math.abs(x) - bx + r, Math.abs(y) - by + r, Math.abs(z) - bz + r]; return len(...q.map((v) => Math.max(v, 0))) + Math.min(Math.max(...q), 0) - r; };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), step01 = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** A mesh in the making: positions, occlusion, normals, paint. */
class Clay {
  p = []; o = []; n = []; w = []; i = [];
  /** Adds the surface of a distance field. `paint` is a number or a function of position and normal. */
  add(f, lo, hi, step, paint, ao = 1) {
    const g = (x, y, z) => f([x, y, z]), m = mesh(g, lo, hi, step), base = this.p.length / 3;
    for (let k = 0; k < m.pos.length; k += 3) {
      const at = m.pos.slice(k, k + 3), n = grad(g, at);
      this.p.push(...at); this.n.push(...n); this.w.push(typeof paint === 'function' ? paint(at, n) : paint); this.o.push(ao ? occlusion(g, at, n) : 1);
    }
    for (const v of m.idx) this.i.push(v + base);
    return this;
  }
  /** One small ball or egg shape on both sides of the body. */
  pair(x, y, z, r, paint, squash = [1, 1, 1], step = r / 3.2) {
    for (const s of x ? [1, -1] : [1]) this.add(([a, b, c]) => ell(a - s * x, b - y, c - z, r * squash[0], r * squash[1], r * squash[2]), [s * x - r * 1.5, y - r * 1.5, z - r * 1.5], [s * x + r * 1.5, y + r * 1.5, z + r * 1.5], step, paint, 0);
    return this;
  }
  /** Button eyes, nostrils and a smile, laid on the head they belong to. Same place and size as the head itself. */
  face([x, y, z], s, snout = 1, wide = 1, r = 0.07) {
    const f = (a, b, c) => head([a, b, c], [x, y, z], s, snout, wide), onto = (a, b) => { let c = z + s * (0.45 * snout + 0.35); for (let i = 0; i < 80 && c > z - 0.2; i++) { const d = f(a, b, c); if (d < 0.003) break; c -= Math.max(0.003, d * 0.7); } return [a, b, c]; };
    const eye = onto(x + 0.155 * s * wide, y + 0.055 * s); eye[2] -= r * 0.45;
    this.pair(eye[0], eye[1], eye[2], r, WHITE, [0.86, 1.06, 0.8]);
    this.pair(eye[0] - r * 0.02, eye[1] + r * 0.1, eye[2] + r * 0.2, r * 0.93, DARK, [0.82, 1.02, 0.74]);
    this.pair(eye[0] + r * 0.24, eye[1] + r * 0.56, eye[2] + r * 0.72, r * 0.27, WHITE);
    const w = 0.125 * s * wide; this.limb(Array.from({ length: 9 }, (_, i) => { const u = i / 4 - 1, q = onto(x + u * w, y - s * (0.115 - 0.04 * u * u)); q[2] -= 0.001; return q; }), [0.006, 0.0095, 0.0105, 0.0095, 0.006], DARK, 6);
    const n = onto(x + 0.045 * s, y - 0.018 * s); return this.pair(n[0], n[1], n[2], 0.015, DARK, [1, 0.8, 0.6]);
  }
  /** A pair of leathery wings: `tips` are the finger ends, measured from the shoulder, front to back. */
  wings(shoulder, tips, bone = 0.035, sag = 0.16) {
    for (const s of [1, -1]) {
      const at = (q) => [s * (shoulder[0] + q[0]), shoulder[1] + q[1], shoulder[2] + q[2]], base = this.p.length / 3, U = (tips.length - 1) * 7, V = 7;
      const spot = (u, v) => {
        const k = Math.min(tips.length - 2, Math.floor(u * (tips.length - 1))), t = u * (tips.length - 1) - k, a = tips[k], b = tips[k + 1];
        const pull = 1 - 0.3 * Math.sin(Math.PI * t) * v; // scalloped between the fingers
        return at([0, 1, 2].map((j) => (a[j] + (b[j] - a[j]) * t) * v * pull + (j === 1 ? -sag * Math.sin(Math.PI * t) * v * v * 0.6 : 0)));
      };
      for (let a = 0; a <= U; a++) for (let b = 0; b <= V; b++) {
        const u = a / U, v = b / V, e = 0.004, q = spot(u, v), du = spot(Math.min(1, u + e), v || e).map((c, j) => c - spot(Math.max(0, u - e), v || e)[j]), dv = spot(u, v + e).map((c, j) => c - spot(u, v - e)[j]);
        let n = [du[1] * dv[2] - du[2] * dv[1], du[2] * dv[0] - du[0] * dv[2], du[0] * dv[1] - du[1] * dv[0]]; const l = len(...n) || 1; n = n.map((c) => c / l); if (n[2] < 0) n = n.map((c) => -c);
        this.p.push(...q); this.n.push(...n); this.o.push(0.72 + 0.28 * v); this.w.push(0.12 + 0.34 * v);
      }
      for (let a = 0; a < U; a++) for (let b = 0; b < V; b++) { const k = base + a * (V + 1) + b; this.i.push(k, k + 1, k + V + 2, k, k + V + 2, k + V + 1); }
      for (const t of tips) this.limb([[0, 0, 0], [t[0] * 0.5, t[1] * 0.5 + 0.03, t[2] * 0.5], t].map(at), [bone * 1.5, bone, bone * 0.35], TRIM);
    }
    return this;
  }
  /** A smooth tapering tube through points, round at both ends. */
  limb(pts, r, paint, sides = 9) {
    const n = Math.max(6, (pts.length - 1) * 5), at = (a, t) => { const k = Math.min(a.length - 2, Math.floor(t * (a.length - 1))), u = t * (a.length - 1) - k, g = (i) => a[Math.min(a.length - 1, Math.max(0, i))], c = (w, x, y, z) => 0.5 * (2 * x + (y - w) * u + (2 * w - 5 * x + 4 * y - z) * u * u + (3 * x - w - 3 * y + z) * u ** 3); return Array.isArray(a[0]) ? [0, 1, 2].map((j) => c(g(k - 1)[j], g(k)[j], g(k + 1)[j], g(k + 2)[j])) : g(k) + (g(k + 1) - g(k)) * u; };
    const unit = (v) => { const l = len(...v) || 1; return v.map((c) => c / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    let side = null; const base = this.p.length / 3, rings = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, p = at(pts, t), q = at(pts, Math.min(1, t + 0.01)), o = at(pts, Math.max(0, t - 0.01)), dir = unit(q.map((v, j) => v - o[j]));
      side = unit(cross(cross(dir, side ?? (Math.abs(dir[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0])), dir)); const up = cross(dir, side), w = at(r, t);
      if (i === 0) for (const e of [1, 0.6]) rings.push([p.map((v, j) => v - dir[j] * w * e), w * Math.sqrt(1 - e * e), side, up, dir, -e]);
      rings.push([p, w, side, up, dir, 0]);
      if (i === n) for (const e of [0.6, 1]) rings.push([p.map((v, j) => v + dir[j] * w * e), w * Math.sqrt(1 - e * e), side, up, dir, e]);
    }
    rings.forEach(([p, w, a, b, d, e], i) => { for (let k = 0; k < sides; k++) { const t = (k / sides) * Math.PI * 2, c = Math.cos(t), z = Math.sin(t), f = Math.sqrt(1 - e * e), no = [0, 1, 2].map((j) => (a[j] * c + b[j] * z) * f + d[j] * e), pt = p.map((v, j) => v + (a[j] * c + b[j] * z) * w); this.p.push(...pt); this.n.push(...no); this.o.push(1); this.w.push(typeof paint === 'function' ? paint(pt, no) : paint); if (i) { const m = base + i * sides + k, l = base + i * sides + ((k + 1) % sides); this.i.push(m - sides, l - sides, l, m - sides, l, m); } } });
    return this;
  }
  /** A thin curved leaf from `o` to `t`; `up` is the way its face looks. */
  leaf(o, t, wide, up = [0, 0.35, 1], fork = 0) {
    const d = t.map((v, i) => v - o[i]), l = len(...d), u = d.map((v) => v / l), cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nrm = (v) => { const m = len(...v); return v.map((c) => c / m); };
    const a = nrm(cr(u, up)), n = nrm(cr(a, u)), base = this.p.length / 3, U = 14, V = 8;
    for (let i = 0; i <= U; i++) for (let j = 0; j <= V; j++) { const k = i / U, v = (j / V) * 2 - 1, half = wide * Math.sin(Math.PI * k ** 0.72) + 0.012 * (1 - k), out_ = l * k * (1 - fork * (1 - Math.abs(v)) * k * k), bend = 0.12 * l * k * k + 0.3 * half * v * v; const no = nrm(n.map((c, q) => c - a[q] * v * 0.45 - u[q] * k * 0.2)); this.p.push(...o.map((c, q) => c + u[q] * out_ + a[q] * v * half - n[q] * bend)); this.n.push(...no); this.o.push(0.8 + 0.2 * Math.abs(v)); this.w.push(j === V / 2 ? 0.45 : TRIM); }
    for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) { const k = base + i * (V + 1) + j; this.i.push(k, k + 1, k + V + 2, k, k + V + 2, k + V + 1); }
    return this;
  }
  /** The same limb on the left and the right. */
  both(pts, r, paint) { this.limb(pts, r, paint); return this.limb(pts.map(([x, y, z]) => [-x, y, z]), r, paint); }
  /** A row of cones along a line of [x, y, z, height, lean back]. */
  spikes(list, wide = 0.42) { for (const [x, y, z, h, lean = 0.5] of list) this.limb([[x, y - h * 0.25, z], [x * 1.05, y + h * 0.4, z - h * lean * 0.3], [x * 1.12, y + h, z - h * lean]], [h * wide, h * wide * 0.6, 0.004], TRIM); return this; }
  pack() {
    const nv = this.p.length / 3, v = new Int16Array(nv * 8);
    if (nv > 65535) throw new Error('too many vertices');
    for (let i = 0; i < nv; i++) v.set([0, 1, 2].map((j) => Math.round((this.p[i * 3 + j] / SCALE) * 32767)).concat(Math.round(this.o[i] * 32767), [0, 1, 2].map((j) => Math.round(this.n[i * 3 + j] * 32767)), Math.round(this.w[i] * 32767)), i * 8);
    return { v: Buffer.from(v.buffer).toString('base64'), i: Buffer.from(new Uint16Array(this.i).buffer).toString('base64') };
  }
}
/** Belly paint: the front and underside, fading up the sides. */
const under = (z = 0.1, wide = 0.26, top = 9) => ([x, y, p], n) => 0.5 * step01(z - 0.08, z + 0.1, p) * step01(wide + 0.08, wide - 0.06, Math.abs(x)) * step01(top + 0.05, top - 0.05, y) * step01(-0.2, 0.35, n[2] - n[1] * 0.35);
/** A head: skull, long snout, cheeks and brow. Faces +z from `at`. */
const head = (p, [x, y, z], s, snout = 1, wide = 1) => {
  const q = [Math.abs(p[0] - x) / s, (p[1] - y) / s, (p[2] - z) / s];
  let d = ell(...q, 0.245 * wide, 0.215, 0.24);
  d = smin(d, ell(q[0], q[1] + 0.07, q[2] - 0.2 * snout, 0.15 * wide, 0.115, 0.2 * snout), 0.12);
  d = smin(d, ell(q[0] - 0.13 * wide, q[1] + 0.06, q[2] - 0.02, 0.12, 0.11, 0.13), 0.07);
  d = smin(d, ell(q[0] - 0.055, q[1] + 0.005, q[2] - 0.2 * snout - 0.13 * snout, 0.045, 0.035, 0.05), 0.04);
  d = smin(d, ell(q[0] - 0.125 * wide, q[1] - 0.115, q[2] - 0.1, 0.085, 0.045, 0.09), 0.05);
  return d * s;
};
const paw = (m, x, y, z, r = 0.085) => { let d = ell(m[0] - x, m[1] - y, m[2] - z, r, r * 0.62, r * 1.3); for (const t of [-0.6, 0, 0.6]) d = smin(d, ell(m[0] - x - t * r, m[1] - y + r * 0.2, m[2] - z - r * 1.15, r * 0.34, r * 0.34, r * 0.4), 0.02); return d; };

const kinds = {
  /** Hillback: a heavy, mossy walker with small wings and a row of plates. */
  hillback() {
    const f = (p) => { const m = flip(p); let d = ell(p[0], p[1] - 0.5, p[2] + 0.14, 0.4, 0.36, 0.52);
      d = smin(d, limb(p, [[0, 0.56, 0.22], [0, 0.78, 0.42], [0, 0.96, 0.5]], [0.24, 0.19, 0.17]), 0.14);
      d = smin(d, limb(m, [[0.27, 0.42, 0.2], [0.3, 0.2, 0.26], [0.3, 0.07, 0.28]], [0.15, 0.11, 0.1]), 0.07); d = smin(d, paw(m, 0.3, 0.055, 0.34, 0.11), 0.05);
      d = smin(d, limb(m, [[0.3, 0.42, -0.36], [0.36, 0.2, -0.36], [0.35, 0.07, -0.3]], [0.18, 0.12, 0.1]), 0.07); d = smin(d, paw(m, 0.35, 0.055, -0.24, 0.11), 0.05);
      d = smin(d, limb(p, [[0, 0.46, -0.55], [0.18, 0.26, -0.82], [0.48, 0.14, -0.82], [0.7, 0.16, -0.6]], [0.24, 0.16, 0.1, 0.03]), 0.12);
      return smin(d, head(p, [0, 1.06, 0.56], 1.02), 0.08); };
    return new Clay().add(f, [-0.6, -0.08, -1.05], [0.85, 1.45, 1.1], 0.052, under(0.2, 0.17, 1.08)).face([0, 1.06, 0.56], 1.02, 1, 1, 0.069).wings([0.24, 0.8, -0.1], [[0.3, 0.42, 0], [0.5, 0.16, -0.12], [0.36, -0.12, -0.2]])
      .both([[0.13, 1.2, 0.46], [0.22, 1.38, 0.34], [0.2, 1.52, 0.2]], [0.055, 0.04, 0.012], TRIM).spikes([[0, 1.14, 0.3, 0.1], [0, 0.98, 0.16, 0.13], [0, 0.9, -0.06, 0.16], [0, 0.88, -0.3, 0.16], [0, 0.72, -0.55, 0.13], [0.16, 0.42, -0.78, 0.09]]);
  },
  /** Serpent: a long river dragon coiled on itself, whiskers and a mane. */
  serpent() {
    const line = Array.from({ length: 23 }, (_, i) => { const t = i / 22, a = -0.7 + t * 9.1; return [Math.cos(a) * (0.62 - 0.3 * t), 0.17 + 0.62 * t * t + 0.12 * t, Math.sin(a) * (0.5 - 0.22 * t) - 0.12]; });
    const pts = [...line, [0.03, 1.1, 0.0], [0, 1.3, 0.16]], r = pts.map((_, i) => 0.035 + 0.155 * step01(0, 9, i) - 0.03 * step01(16, 24, i));
    const f = (p) => { const m = flip(p); let d = limb(p, pts, r, 0.02); d = smin(d, limb(m, [[0.1, 0.8, 0.1], [0.2, 0.7, 0.24], [0.16, 0.62, 0.36]], [0.08, 0.055, 0.045]), 0.04); d = smin(d, paw(m, 0.16, 0.61, 0.38, 0.055), 0.03); return smin(d, head(p, [0, 1.4, 0.32], 0.95, 1.2, 0.92), 0.07); };
    const c = new Clay().add(f, [-0.85, -0.05, -0.85], [0.85, 1.72, 1.0], 0.046, (p, n) => 0.5 * step01(0.0, -0.75, n[1]) + (p[1] > 0.9 && p[2] > 0.1 ? 0.5 * step01(0.25, -0.35, n[1]) * step01(0.2, 0.05, Math.abs(p[0])) * step01(1.4, 1.26, p[1]) : 0)).face([0, 1.4, 0.32], 0.95, 1.2, 0.92, 0.062)
      .both([[0.1, 1.35, 0.66], [0.26, 1.28, 0.74], [0.42, 1.32, 0.7], [0.52, 1.44, 0.64]], [0.02, 0.016, 0.012, 0.005], TRIM).both([[0.1, 1.54, 0.24], [0.16, 1.72, 0.1], [0.28, 1.8, 0.06]], [0.04, 0.028, 0.01], TRIM);
    for (let i = 4; i < pts.length - 1; i += 2) c.spikes([[pts[i][0], pts[i][1] + r[i] * 0.8, pts[i][2], 0.075 + 0.05 * (i / 24), 0.3]], 0.5);
    return c.both([[0.16, 1.44, 0.2], [0.34, 1.48, 0.06], [0.42, 1.4, -0.06]], [0.06, 0.05, 0.01], TRIM);
  },
  /** Cliffwing: upright on two legs under enormous wings. */
  cliffwing() {
    const f = (p) => { const m = flip(p); let d = ell(p[0], p[1] - 0.58, p[2] + 0.02, 0.25, 0.34, 0.25);
      d = smin(d, limb(p, [[0, 0.78, 0.04], [0, 1.02, 0.02], [0, 1.2, 0.14]], [0.18, 0.12, 0.12]), 0.12);
      d = smin(d, limb(m, [[0.16, 0.4, 0], [0.26, 0.24, 0.12], [0.24, 0.07, 0.04]], [0.15, 0.085, 0.06]), 0.06); d = smin(d, paw(m, 0.24, 0.05, 0.12, 0.09), 0.04);
      d = smin(d, limb(p, [[0, 0.4, -0.16], [-0.1, 0.18, -0.46], [-0.42, 0.1, -0.56], [-0.72, 0.18, -0.36]], [0.17, 0.1, 0.06, 0.02]), 0.1);
      return smin(d, head(p, [0, 1.3, 0.22], 0.86, 1.25, 0.9), 0.07); };
    return new Clay().add(f, [-0.85, -0.06, -0.75], [0.45, 1.65, 0.8], 0.046, under(0.06, 0.15, 1.31)).face([0, 1.3, 0.22], 0.86, 1.25, 0.9, 0.057)
      .wings([0.16, 0.92, -0.08], [[0.42, 0.72, -0.05], [0.86, 0.46, -0.06], [0.92, 0.0, -0.02], [0.6, -0.36, -0.02], [0.18, -0.4, -0.04]], 0.034, 0.1)
      .both([[0.1, 1.44, 0.14], [0.17, 1.62, 0], [0.14, 1.74, -0.12]], [0.045, 0.032, 0.01], TRIM).limb([[-0.68, 0.17, -0.4], [-0.82, 0.24, -0.26]], [0.07, 0.008], TRIM).spikes([[0, 1.24, -0.04, 0.09], [0, 1.06, -0.1, 0.1], [0, 0.86, -0.18, 0.1]]);
  },
  /** Puffdrake: nearly all belly, wings far too small. */
  puffdrake() {
    const f = (p) => { const m = flip(p); let d = ell(p[0], p[1] - 0.44, p[2], 0.41, 0.4, 0.38);
      d = smin(d, head(p, [0, 0.74, 0.16], 0.98, 0.72, 1.12), 0.1);
      d = smin(d, limb(m, [[0.17, 0.2, 0.12], [0.2, 0.08, 0.24]], [0.13, 0.09]), 0.05); d = smin(d, paw(m, 0.2, 0.055, 0.3, 0.1), 0.05); d = smin(d, limb(m, [[0.33, 0.52, 0.18], [0.42, 0.4, 0.3]], [0.07, 0.045]), 0.04);
      return smin(d, limb(p, [[0, 0.26, -0.3], [0.24, 0.12, -0.46], [0.46, 0.18, -0.32]], [0.15, 0.09, 0.03]), 0.09); };
    return new Clay().add(f, [-0.6, -0.06, -0.65], [0.6, 1.1, 0.72], 0.042, under(0.12, 0.25, 0.6)).face([0, 0.74, 0.16], 0.98, 0.72, 1.12, 0.075).wings([0.34, 0.6, -0.06], [[0.2, 0.26, -0.02], [0.32, 0.1, -0.06], [0.24, -0.08, -0.08]], 0.022)
      .both([[0.12, 0.92, 0.1], [0.17, 1.04, 0.04]], [0.045, 0.012], TRIM).spikes([[0, 0.96, 0.02, 0.09], [0, 0.84, -0.22, 0.09], [0, 0.62, -0.36, 0.08]]);
  },
  /** Shellback: a domed shell with plates, slow and flat-footed. */
  shellback() {
    const f = (p) => { const m = flip(p); let d = ell(p[0], p[1] - 0.34, p[2] + 0.08, 0.46, 0.2, 0.52);
      d = smin(d, limb(p, [[0, 0.38, 0.36], [0, 0.56, 0.58], [0, 0.72, 0.62]], [0.17, 0.14, 0.14]), 0.09);
      for (const [x, z] of [[0.36, 0.26], [0.38, -0.36]]) { d = smin(d, limb(m, [[x - 0.06, 0.3, z], [x + 0.06, 0.08, z + 0.05]], [0.13, 0.1]), 0.05); d = smin(d, paw(m, x + 0.07, 0.055, z + 0.1, 0.1), 0.04); }
      d = smin(d, limb(p, [[0, 0.3, -0.52], [-0.12, 0.16, -0.78], [-0.36, 0.12, -0.88]], [0.13, 0.08, 0.02]), 0.07);
      return smin(d, head(p, [0, 0.82, 0.68], 0.9, 0.95), 0.07); };
    const shell = (p) => { let d = smax(ell(p[0], p[1] - 0.36, p[2] + 0.12, 0.56, 0.5, 0.62), 0.36 - p[1], 0.06); for (const [x, y, z, r] of [[0, 0.86, -0.12, 0.2], [0.27, 0.74, 0.1, 0.17], [-0.27, 0.74, 0.1, 0.17], [0.3, 0.72, -0.34, 0.17], [-0.3, 0.72, -0.34, 0.17], [0, 0.72, 0.28, 0.15], [0, 0.7, -0.5, 0.16]]) d = smin(d, ell(p[0] - x, p[1] - y, p[2] - z, r, r * 0.52, r), 0.035); return d; };
    return new Clay().add(f, [-0.65, -0.06, -1.05], [0.65, 1.15, 1.2], 0.05, under(0.4, 0.13, 0.84)).add(shell, [-0.68, 0.24, -0.86], [0.68, 1.06, 0.62], 0.05, (p, n) => (n[1] > 0.86 ? 0.2 : 0.62)).face([0, 0.82, 0.68], 0.9, 0.95, 1, 0.062).both([[0.1, 0.96, 0.6], [0.2, 1.08, 0.5]], [0.05, 0.012], TRIM);
  },
  /** Ruffneck: a proud collar that opens like a fan. */
  ruffneck() {
    const f = (p) => { const m = flip(p); let d = ell(p[0], p[1] - 0.42, p[2] + 0.1, 0.27, 0.3, 0.38);
      d = smin(d, limb(p, [[0, 0.5, 0.1], [0, 0.76, 0.2], [0, 0.94, 0.24]], [0.2, 0.14, 0.13]), 0.1);
      d = smin(d, limb(m, [[0.17, 0.4, 0.2], [0.2, 0.2, 0.28], [0.19, 0.06, 0.28]], [0.1, 0.07, 0.065]), 0.05); d = smin(d, paw(m, 0.19, 0.05, 0.33, 0.08), 0.03);
      d = smin(d, limb(m, [[0.22, 0.34, -0.22], [0.32, 0.17, -0.14], [0.27, 0.06, -0.16]], [0.16, 0.08, 0.065]), 0.05); d = smin(d, paw(m, 0.27, 0.05, -0.08, 0.085), 0.03);
      d = smin(d, limb(p, [[0, 0.34, -0.4], [0.2, 0.18, -0.62], [0.5, 0.2, -0.6], [0.62, 0.42, -0.5]], [0.17, 0.1, 0.06, 0.03]), 0.08);
      return smin(d, head(p, [0, 1.02, 0.34], 0.92, 1.1), 0.06); };
    const c = new Clay().add(f, [-0.5, -0.06, -0.85], [0.8, 1.35, 0.95], 0.046, under(0.18, 0.13, 1.04)).face([0, 1.02, 0.34], 0.92, 1.1, 1, 0.062);
    const tips = Array.from({ length: 7 }, (_, i) => { const a = -0.75 + (i / 6) * 2.15; return [Math.cos(a) * 0.62, Math.sin(a) * 0.62, -0.1]; });
    return c.wings([0.05, 0.96, 0.16], tips, 0.02, 0.02).both([[0.09, 1.18, 0.26], [0.13, 1.32, 0.18]], [0.04, 0.01], TRIM).pair(0, 0.45, 0, 0.001, TRIM).add((p) => ell(p[0] - 0.63, p[1] - 0.5, p[2] + 0.46, 0.07, 0.13, 0.08), [0.5, 0.32, -0.6], [0.76, 0.68, -0.3], 0.03, TRIM, 0);
  },
  /** Ramhorn: broad in the shoulder, with great curling horns. */
  ramhorn() {
    const f = (p) => { const m = flip(p); let d = ell(p[0], p[1] - 0.56, p[2] + 0.12, 0.35, 0.33, 0.5);
      d = smin(d, ell(p[0], p[1] - 0.68, p[2] - 0.18, 0.36, 0.33, 0.3), 0.12);
      d = smin(d, limb(p, [[0, 0.8, 0.26], [0, 0.98, 0.44]], [0.24, 0.2]), 0.1);
      d = smin(d, limb(m, [[0.26, 0.54, 0.22], [0.31, 0.28, 0.24], [0.29, 0.08, 0.26]], [0.16, 0.1, 0.095]), 0.06); d = smin(d, paw(m, 0.29, 0.06, 0.32, 0.11), 0.05);
      d = smin(d, limb(m, [[0.24, 0.5, -0.4], [0.34, 0.26, -0.44], [0.3, 0.08, -0.36]], [0.18, 0.1, 0.09]), 0.06); d = smin(d, paw(m, 0.3, 0.06, -0.3, 0.11), 0.05);
      d = smin(d, limb(p, [[0, 0.54, -0.56], [-0.14, 0.34, -0.8], [-0.44, 0.3, -0.84], [-0.62, 0.48, -0.7]], [0.17, 0.09, 0.06, 0.04]), 0.09);
      return smin(d, head(p, [0, 1.08, 0.52], 1.06, 1), 0.08); };
    const curl = Array.from({ length: 10 }, (_, i) => { const a = 1.9 - i * 0.56, r = 0.25 - i * 0.012; return [0.2 + i * 0.022, 1.12 + Math.sin(a) * r, 0.36 + Math.cos(a) * r * 0.95]; });
    return new Clay().add(f, [-0.8, -0.06, -1.05], [0.6, 1.5, 1.12], 0.053, under(0.3, 0.17, 1.1)).face([0, 1.08, 0.52], 1.06, 1, 1, 0.069).both(curl, curl.map((_, i) => 0.1 - i * 0.0088), TRIM)
      .add((p) => ell(p[0] + 0.62, p[1] - 0.53, p[2] + 0.69, 0.1, 0.13, 0.1), [-0.8, 0.34, -0.85], [-0.46, 0.72, -0.53], 0.034, TRIM, 0).spikes([[0, 1.0, 0.12, 0.12], [0, 0.94, -0.1, 0.13], [0, 0.88, -0.32, 0.12], [0, 0.76, -0.54, 0.1]]);
  },
  /** Finling: a pond swimmer with fins for ears and a paddle for a tail. */
  finling() {
    const f = (p) => { const m = flip(p); let d = limb(p, [[0, 0.28, -0.26], [0, 0.32, 0.06], [0, 0.5, 0.18], [0, 0.66, 0.18]], [0.22, 0.25, 0.18, 0.15], 0.1);
      d = smin(d, limb(m, [[0.18, 0.26, 0.12], [0.3, 0.08, 0.24]], [0.08, 0.06]), 0.04); d = smin(d, paw(m, 0.31, 0.045, 0.28, 0.085), 0.03); d = smin(d, paw(m, 0.24, 0.045, -0.2, 0.09), 0.05);
      d = smin(d, limb(p, [[0, 0.24, -0.4], [0.16, 0.2, -0.62], [0.32, 0.36, -0.66]], [0.14, 0.075, 0.05]), 0.08);
      return smin(d, head(p, [0, 0.76, 0.26], 0.92, 0.85, 1.08), 0.07); };
    return new Clay().add(f, [-0.5, -0.06, -0.85], [0.5, 1.1, 0.8], 0.042, under(0.16, 0.16, 0.78)).face([0, 0.76, 0.26], 0.92, 0.85, 1.08, 0.069).leaf([0.29, 0.31, -0.65], [0.5, 0.78, -0.62], 0.2, [0.1, 0, 1], 0.3)
      .wings([0.17, 0.78, 0.18], [[0.12, 0.26, -0.04], [0.3, 0.2, -0.08], [0.34, 0.02, -0.08], [0.2, -0.1, -0.04]], 0.018, 0.02).spikes([[0, 0.94, 0.14, 0.12], [0, 0.74, 0.0, 0.1], [0, 0.54, -0.18, 0.09]], 0.36);
  },
  /** Leafling: leaves for wings and a sprig on its head. */
  leafling() {
    const f = (p) => { const m = flip(p); let d = ell(p[0], p[1] - 0.3, p[2] + 0.02, 0.21, 0.25, 0.22);
      d = smin(d, limb(p, [[0, 0.44, 0.03], [0, 0.62, 0.08]], [0.14, 0.12]), 0.08); d = smin(d, limb(m, [[0.12, 0.2, 0.04], [0.14, 0.06, 0.1]], [0.1, 0.07]), 0.04); d = smin(d, paw(m, 0.14, 0.05, 0.14, 0.08), 0.05); d = smin(d, limb(m, [[0.14, 0.38, 0.1], [0.19, 0.27, 0.22]], [0.055, 0.04]), 0.03);
      d = smin(d, limb(p, [[0, 0.18, -0.16], [-0.18, 0.08, -0.32], [-0.42, 0.14, -0.24], [-0.46, 0.28, -0.14]], [0.11, 0.07, 0.045, 0.02]), 0.06);
      return smin(d, head(p, [0, 0.74, 0.16], 0.94, 0.8, 1.08), 0.06); };
    const c = new Clay().add(f, [-0.62, -0.06, -0.5], [0.4, 1.08, 0.7], 0.04, under(0.06, 0.13, 0.76)).face([0, 0.74, 0.16], 0.94, 0.8, 1.08, 0.071);
    for (const s of [1, -1]) c.leaf([s * 0.12, 0.48, -0.1], [s * 0.64, 0.86, -0.16], 0.15).leaf([s * 0.12, 0.42, -0.12], [s * 0.62, 0.42, -0.22], 0.115).leaf([0, 0.92, 0.1], [s * 0.22, 1.22, 0.08], 0.075);
    return c;
  },
  /** Thornback: prickles from brow to tail. */
  thornback() {
    const f = (p) => { const m = flip(p); let d = ell(p[0], p[1] - 0.44, p[2] + 0.1, 0.36, 0.32, 0.46);
      for (const [x, z] of [[0.24, 0.24], [0.28, -0.32]]) { d = smin(d, limb(m, [[x, 0.32, z], [x + 0.07, 0.07, z + 0.05]], [0.13, 0.09]), 0.05); d = smin(d, paw(m, x + 0.07, 0.055, z + 0.11, 0.095), 0.04); }
      d = smin(d, limb(p, [[0, 0.36, -0.46], [0.2, 0.2, -0.7], [0.48, 0.16, -0.66]], [0.17, 0.1, 0.03]), 0.09); d = smin(d, limb(p, [[0, 0.54, 0.26], [0, 0.72, 0.42]], [0.2, 0.17]), 0.09);
      return smin(d, head(p, [0, 0.82, 0.48], 0.98, 0.95), 0.08); };
    const c = new Clay().add(f, [-0.52, -0.06, -0.85], [0.6, 1.15, 1.05], 0.05, under(0.3, 0.15, 0.84)).face([0, 0.82, 0.48], 0.98, 0.95, 1, 0.067);
    for (let ring = 0; ring < 5; ring++) for (let k = -2; k <= 2; k++) { const z = 0.2 - ring * 0.17, a = k * 0.5 + (ring % 2 ? 0.25 : 0), w = Math.sqrt(Math.max(0.05, 1 - ((z + 0.1) / 0.5) ** 2)), x = Math.sin(a) * 0.36 * w, y = 0.44 + Math.cos(a) * 0.32 * w; if (k === 2 && ring % 2) continue; c.limb([[x * 0.9, y - 0.02, z], [x * 1.6, y + 0.2 * Math.cos(a), z - 0.1]], [0.055, 0.004], TRIM, 7); }
    return c.both([[0.11, 0.98, 0.42], [0.18, 1.16, 0.32]], [0.05, 0.01], TRIM).spikes([[0, 1.0, 0.36, 0.11], [0, 0.9, 0.22, 0.1]]);
  },
  /** Peeper: a hatchling still sitting in the lower half of its egg. */
  peeper() {
    const f = (p) => { const m = flip(p); let d = ell(p[0], p[1] - 0.36, p[2], 0.25, 0.3, 0.24); d = smin(d, head(p, [0, 0.72, 0.1], 1.12, 0.6, 1.1), 0.06); return smin(d, limb(m, [[0.2, 0.46, 0.14], [0.27, 0.4, 0.27]], [0.055, 0.045]), 0.03); };
    const zig = (a) => 0.05 * Math.abs(((a / (Math.PI / 5)) % 2 + 2) % 2 - 1), egg = (p) => { const d = ell(p[0], p[1] - 0.33, p[2], 0.37, 0.4, 0.37); return smax(Math.abs(d + 0.03) - 0.032, p[1] - 0.36 - zig(Math.atan2(p[2], p[0])), 0.01); };
    return new Clay().add(f, [-0.45, 0.02, -0.42], [0.45, 1.12, 0.62], 0.04, under(0.05, 0.2, 0.55)).add(egg, [-0.45, -0.1, -0.45], [0.45, 0.5, 0.45], 0.028, 0.95, 0).face([0, 0.72, 0.1], 1.12, 0.6, 1.1, 0.089).both([[0.1, 0.93, 0.06], [0.13, 1.03, 0.02]], [0.045, 0.012], TRIM).wings([0.2, 0.54, -0.1], [[0.14, 0.2, 0], [0.26, 0.08, -0.04], [0.18, -0.04, -0.04]], 0.018);
  },
  /** Wiggler: a hatchling serpent with a cap of eggshell. */
  wiggler() {
    const f = (p) => { let d = limb(p, [[0.46, 0.09, -0.16], [0.28, 0.12, -0.32], [-0.04, 0.14, -0.3], [-0.28, 0.15, -0.08], [-0.2, 0.16, 0.18], [0.06, 0.22, 0.2], [0.08, 0.42, 0.08], [0, 0.6, 0.08]], [0.03, 0.08, 0.115, 0.13, 0.135, 0.14, 0.13, 0.12], 0.03); return smin(d, head(p, [0, 0.72, 0.16], 1.08, 0.7, 1.08), 0.05); };
    const cap2 = (p) => { const d = ell(p[0], p[1] - 0.8, p[2] - 0.06, 0.25, 0.26, 0.25); return smax(Math.abs(d) - 0.03, 0.86 + 0.045 * Math.abs(((Math.atan2(p[2] - 0.06, p[0]) / (Math.PI / 4)) % 2 + 2) % 2 - 1) - p[1], 0.01); };
    return new Clay().add(f, [-0.5, -0.04, -0.5], [0.58, 1.05, 0.72], 0.04, (p, n) => 0.5 * step01(0.1, -0.6, n[1]) * step01(0.65, 0.5, p[1])).add(cap2, [-0.3, 0.78, -0.24], [0.3, 1.14, 0.36], 0.026, 0.95, 0).face([0, 0.72, 0.16], 1.08, 0.7, 1.08, 0.085).both([[0.2, 0.7, 0.06], [0.36, 0.74, -0.02]], [0.06, 0.012], TRIM);
  },
};
export const KINDS = Object.keys(kinds);
const one = (f, lo, hi, step, paint = 0, ao = 1) => new Clay().add(f, lo, hi, step, paint, ao);

/** The explorer: a small cat in a hooded cloak, with a staff and a lamp. */
const explorer = () => {
  const f = (p) => { const m = flip(p); let d = smax(limb(p, [[0, 0.06, 0], [0, 0.44, 0]], [0.24, 0.13]), 0.01 - p[1], 0.03); d = smin(d, ell(p[0], p[1] - 0.62, p[2], 0.2, 0.18, 0.18), 0.04); d = smin(d, limb(m, [[0.12, 0.74, 0], [0.15, 0.87, 0]], [0.07, 0.02]), 0.03); return d; };
  return new Clay().add(f, [-0.36, -0.05, -0.36], [0.36, 0.98, 0.36], 0.035, ([, y, z], n) => (y < 0.5 ? TRIM : 0.5 * step01(0.05, 0.12, z) * step01(0.62, 0.56, y) * step01(0, 0.4, n[2]))).pair(0.075, 0.645, 0.158, 0.034, DARK, [0.8, 1.1, 0.6]).limb([[0.27, 0.02, 0.1], [0.27, 0.86, 0.1]], [0.022, 0.022], DARK, 6).pair(0, 0.6, 0.18, 0.014, DARK);
};
const nest = (p) => { const a = Math.atan2(p[2], p[0]), r = len(p[0], p[2]); return len(r - 0.15 - 0.012 * Math.sin(a * 9 + p[1] * 40), (p[1] - 0.035) * 1.1) - 0.05 - 0.01 * Math.sin(a * 14 - p[1] * 60); };
const crystal = (p) => { let d = 9; for (const [x, z, h, r, lx, lz] of [[0, 0, 0.62, 0.12, 0.05, 0], [0.17, 0.06, 0.4, 0.09, 0.14, 0.03], [-0.15, 0.05, 0.46, 0.1, -0.12, 0.02], [0.04, 0.16, 0.26, 0.07, 0.02, 0.1]]) { const t = clamp(p[1] / h), X = p[0] - x - lx * t, Z = p[2] - z - lz * t, hex = Math.max(Math.abs(X) * 0.866 + Math.abs(Z) * 0.5, Math.abs(Z)); d = Math.min(d, smax(smax(hex - r, (hex + (p[1] - h) * 0.62) * 0.85, 0.008), -p[1] - 0.05, 0.01)); } return d * 0.8; };
const shroom = (p) => { let d = 9; for (const [x, z, h, r] of [[0, 0, 0.42, 0.2], [0.22, 0.1, 0.24, 0.13], [-0.18, 0.12, 0.17, 0.1]]) { d = Math.min(d, cap(p, [x, 0, z], [x, h, z], 0.05, 0.035), smax(ell(p[0] - x, p[1] - h, p[2] - z, r, r * 0.8, r), h - 0.02 - p[1], 0.02)); } return d; };
const pine = (p) => { const r = len(p[0], p[2]), a = Math.atan2(p[2], p[0]); let d = cap(p, [0, 0, 0], [0, 0.3, 0], 0.05, 0.04); for (const [y, h, w] of [[0.18, 0.42, 0.27], [0.42, 0.38, 0.21], [0.66, 0.34, 0.14]]) d = Math.min(d, smax((r - w * (1 - (p[1] - y) / h) + 0.018 * Math.sin(a * 7 + y * 20)) * 0.8, y - p[1] + 0.05 * r, 0.02)); return d; };
const rubble = (p) => { let d = 9; [[-0.3, 0.32, -0.06, 0.4, 0.46, 0.36, 0.25], [0.34, 0.4, -0.1, 0.36, 0.56, 0.34, -0.3], [0.02, 0.2, 0.36, 0.34, 0.3, 0.24, 0.12], [-0.62, 0.14, 0.24, 0.24, 0.22, 0.22, -0.5], [0.64, 0.15, 0.24, 0.22, 0.22, 0.2, 0.55], [-0.04, 0.74, -0.14, 0.3, 0.26, 0.26, 0.5]].forEach(([x, y, z, a, b, c, t], i) => { const X = p[0] - x, Y = p[1] - y, Z = p[2] - z, u = t * 1.7 + i, lean = t * 0.5, A = X * Math.cos(u) + Z * Math.sin(u), C = Z * Math.cos(u) - X * Math.sin(u), q = [A * Math.cos(lean) + Y * Math.sin(lean), Y * Math.cos(lean) - A * Math.sin(lean), C]; let k = box(...q, a * 0.86, b * 0.9, c * 0.9, 0.05); for (const [l, m, n, o] of [[0.7, 0.6, 0.39, 0.8], [-0.62, 0.62, 0.48, 0.82], [0.5, 0.55, -0.67, 0.84], [-0.6, -0.2, 0.77, 0.86]]) k = smax(k, q[0] * l + q[1] * m + q[2] * n - o * (Math.abs(l) * a + Math.abs(m) * b + Math.abs(n) * c) * 0.78, 0.035); d = Math.min(d, k); }); return smax(d, -p[1] - 0.03, 0.02); };

/**
 * The hill: three ledges, one behind and above the other, like rice terraces. Row 0 is at the back. In the rock behind
 * every space is a round hollow, and a path runs along the front of each ledge.
 */
export const HILL = { col: 2.3, row: 3.3, rise: 1.15, x0: -3.45, z0: -3.3 };
const hill = (p) => {
  const [x, y, z] = p, { row, rise, z0 } = HILL, wob = 0.07 * Math.sin(x * 2.1 + z) + 0.05 * Math.sin(x * 4.7 - z * 2.3 + 1);
  let d = 9;
  for (let r = 0; r < 3; r++) {
    const top = (2 - r) * rise, zc = z0 + r * row, back = zc - 1.38;
    // The ledge itself, down to the table.
    d = smin(d, box(x + 0.02, y - top / 2 + 0.4, z - (zc + 0.25 + wob), 6.25 + 0.06 * Math.sin(z * 3), top / 2 + 0.4, 1.7, 0.16), 0.05);
    // The rock behind it, taller in the middle of each space and hollowed out there.
    const u = x - HILL.x0 - clamp(Math.round((x - HILL.x0) / HILL.col), 0, 3) * HILL.col, high = 1.28 + 0.2 * Math.cos(u * 2.73) + 0.12 * Math.sin(x * 1.3 + r * 2);
    let rock = box(x, y - top - high / 2 + 0.1, z - back - 0.05 + wob, 6.0, high / 2 + 0.1, 0.42 + 0.05 * Math.sin(x * 3.1 + y * 2), 0.2);
    rock = smax(rock, -ell(u, y - top - 0.3, z - back - 0.5, 0.86, 0.74, 0.72), 0.07);
    d = smin(d, rock, 0.12);
  }
  return d * 0.85;
};
const out = {};
const save = (name, clay) => { out[name] = clay.pack(); console.log(name, clay.p.length / 3, 'verts', clay.i.length / 3, 'tris'); };
for (const k of KINDS) save(k, kinds[k]());
save('explorer', explorer());
save('egg', one((p) => ell(p[0], p[1] - 0.15, p[2], 0.105 - 0.03 * (p[1] - 0.15), 0.145, 0.105), [-0.16, -0.05, -0.16], [0.16, 0.34, 0.16], 0.03, 0, 0));
save('nest', one(nest, [-0.26, -0.06, -0.26], [0.26, 0.13, 0.26], 0.028, TRIM, 0));
save('puck', one((p) => smax(len(p[0], p[2]) - 0.17, Math.abs(p[1] - 0.045) - 0.045, 0.03), [-0.22, -0.04, -0.22], [0.22, 0.14, 0.22], 0.034, ([x, , z], n) => (n[1] > 0.7 && len(x, z) < 0.13 ? 0.5 : 0), 0));
save('slab', one((p) => box(p[0], p[1] - 0.02, p[2], 0.86, 0.03, 0.62, 0.03), [-0.95, -0.06, -0.7], [0.95, 0.1, 0.7], 0.075, ([x, , z]) => (Math.max(Math.abs(x) - 0.76, Math.abs(z) - 0.52) > 0 ? 0.5 : 0), 0));
save('crystal', one(crystal, [-0.42, -0.08, -0.25], [0.45, 0.72, 0.4], 0.035));
save('shroom', one(shroom, [-0.34, -0.08, -0.25], [0.4, 0.64, 0.32], 0.034, ([, y], n) => (n[1] > -0.2 ? 0 : 0.5)));
save('pine', one(pine, [-0.36, -0.08, -0.36], [0.36, 1.1, 0.36], 0.042));
save('rubble', one(rubble, [-1, -0.06, -0.6], [1, 1.1, 0.8], 0.055));
save('hill', one(hill, [-6.6, -0.85, -5.5], [6.6, 4.1, 5.4], 0.13));
writeFileSync(new URL('../src/games/naga/three/meshes.json', import.meta.url), JSON.stringify(out));
