// Bakes what dresses Gua Naga's hill: trees, stones, lanterns, crystals, water and the land the hill stands in. Usage: node scripts/bake-props.mjs
import { writeFileSync } from 'node:fs';
import { ell, grad, len, mesh, occlusion, smax } from './sdf.mjs';

const SCALE = 16;
/** Paint, as in bake-naga.mjs: 0 to 0.5 runs from body to belly. LIGHT shines when the instance says so. */
const TRIM = 0.65, DARK = 0.8, LIGHT = 0.95;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), step01 = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const unit = (v) => { const l = len(...v) || 1; return v.map((c) => c / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sub = (a, b) => a.map((v, i) => v - b[i]);
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

class Kit {
  p = []; o = []; n = []; w = []; i = [];
  v(p, n, w, o = 1) { this.p.push(...p); this.n.push(...n); this.w.push(w); this.o.push(o); return this.p.length / 3 - 1; }
  /** A flat triangle or fan with its own corners, so its edges stay crisp. */
  flat(pts, w, o = 1) { const n = unit(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]))), k = pts.map((p, j) => this.v(p, n, Array.isArray(w) ? w[j] : w, Array.isArray(o) ? o[j] : o)); for (let j = 1; j < k.length - 1; j++) this.i.push(k[0], k[j], k[j + 1]); return this; }
  field(f, lo, hi, step, paint, ao = 1) {
    const g = (x, y, z) => f([x, y, z]), m = mesh(g, lo, hi, step), base = this.p.length / 3;
    for (let k = 0; k < m.pos.length; k += 3) { const at = m.pos.slice(k, k + 3), n = grad(g, at); this.v(at, n, typeof paint === 'function' ? paint(at, n) : paint, ao ? occlusion(g, at, n) : 1); }
    for (const v of m.idx) this.i.push(v + base);
    return this;
  }
  /** A turned shape: `line` is [radius, height, paint, occlusion]. `jag` pulls every other corner in, like a ragged hem. */
  turn(line, sides, at = [0, 0, 0], jag = 0, lean = [0, 0]) {
    const base = this.p.length / 3;
    line.forEach(([r, y, w, o = 1], k) => {
      const a = line[Math.max(0, k - 1)], b = line[Math.min(line.length - 1, k + 1)], dr = b[0] - a[0], dy = b[1] - a[1], l = len(dr, dy) || 1;
      for (let s = 0; s < sides; s++) { const t = (s / sides) * Math.PI * 2 + k * 0.2, rr = r * (1 - jag * (s % 2) * (r > 0.03 ? 1 : 0)), c = Math.cos(t), z = Math.sin(t); this.v([at[0] + c * rr + lean[0] * y, at[1] + y - jag * (s % 2 ? -0.25 : 0.1) * r, at[2] + z * rr + lean[1] * y], [(c * dy) / l, -dr / l, (z * dy) / l], w, o); }
    });
    for (let k = 0; k < line.length - 1; k++) for (let s = 0; s < sides; s++) { const a = base + k * sides + s, b = base + k * sides + ((s + 1) % sides); this.i.push(a, a + sides, b, b, a + sides, b + sides); }
    return this;
  }
  /** A tapering tube along points. */
  tube(pts, r, paint, sides = 5) {
    const base = this.p.length / 3;
    pts.forEach((p, k) => { const d = unit(sub(pts[Math.min(pts.length - 1, k + 1)], pts[Math.max(0, k - 1)])), a = unit(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), b = cross(d, a), w = Array.isArray(r) ? r[k] : r; for (let s = 0; s < sides; s++) { const t = (s / sides) * Math.PI * 2, n = a.map((v, j) => v * Math.cos(t) + b[j] * Math.sin(t)); this.v(p.map((v, j) => v + n[j] * w), n, paint, 0.8); } });
    for (let k = 0; k < pts.length - 1; k++) for (let s = 0; s < sides; s++) { const a = base + k * sides + s, b = base + k * sides + ((s + 1) % sides); this.i.push(a, a + sides, b, b, a + sides, b + sides); }
    return this;
  }
  /** A pointed leaf or blade from `o` along `d`, bending down by `sag`. */
  blade(o, d, wide, sag, paint = [0, 0.5], cuts = 3) {
    const a = unit(cross(d, [0, 1, 0])), base = this.p.length / 3;
    for (let k = 0; k <= cuts; k++) { const t = k / cuts, m = o.map((v, j) => v + d[j] * t - (j === 1 ? sag * t * t : 0)), h = wide * (k === cuts ? 0 : Math.sin(Math.PI * (0.22 + 0.7 * t))), w = paint[0] + (paint[1] - paint[0]) * t, n = unit([d[0] * 0.3, 1, d[2] * 0.3 + 0.5]); for (const s of [-1, 1]) this.v(m.map((v, j) => v + a[j] * s * h), n, w, 0.55 + 0.45 * t); }
    for (let k = 0; k < cuts; k++) { const q = base + k * 2; this.i.push(q, q + 1, q + 3, q, q + 3, q + 2); }
    return this;
  }
  pack() {
    const nv = this.p.length / 3, v = new Int16Array(nv * 8), s = (x) => Math.round(clamp(x, -1, 1) * 32767);
    if (nv > 65535) throw new Error('too many vertices');
    for (let i = 0; i < nv; i++) v.set([...[0, 1, 2].map((j) => s(this.p[i * 3 + j] / SCALE)), s(this.o[i]), ...[0, 1, 2].map((j) => s(this.n[i * 3 + j])), s(this.w[i])], i * 8);
    return { v: Buffer.from(v.buffer).toString('base64'), i: Buffer.from(new Uint16Array(this.i).buffer).toString('base64') };
  }
}

/** A stone cut by planes. */
const cut = (r, planes, round = 0.03) => (p) => planes.reduce((d, [x, y, z, o]) => smax(d, p[0] * x + p[1] * y + p[2] * z - o, round), ell(p[0], p[1], p[2], ...r));
const planes = (k, r) => Array.from({ length: k }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / k, a = i * 2.399 + rnd(), s = Math.sqrt(1 - y * y), n = [Math.cos(a) * s, y, Math.sin(a) * s]; return [...n, len(n[0] * r[0], n[1] * r[1], n[2] * r[2]) * (0.68 + 0.16 * rnd())]; });

const kinds = {
  /** The door of a cave that is still sealed: six fitted stones in an arch, with light in the cracks behind them. Each stone keeps to its own strip of paint, so the shader can let them fall one by one. The middles are LUMP in shaders.ts. */
  scree() {
    const k = new Kit(), mid = [[-0.56, 0.2, 0.06], [0.55, 0.22, 0.05], [0, 0.17, 0.1], [-0.44, 0.58, -0.05], [0.45, 0.56, -0.05], [0.02, 0.62, -0.02]], arch = (x, y) => (Math.hypot(x / 0.98, Math.max(y, 0) / 0.88) - 1) * 0.95;
    mid.forEach((m, i) => {
      const f = (p) => {
        let d = smax(arch(p[0], p[1]), -p[1] - 0.04, 0.05); d = smax(d, Math.abs(p[2] - m[2] * 0.6 + 0.34 * (p[1] - 0.5) + 0.12 * p[0] * p[0]) - 0.18, 0.09);
        mid.forEach((o, j) => { if (j !== i) { const v = [o[0] - m[0], o[1] - m[1]], l = Math.hypot(...v); d = smax(d, ((p[0] - (m[0] + o[0]) / 2) * v[0] + (p[1] - (m[1] + o[1]) / 2) * v[1]) / l + 0.012, 0.06); } });
        return d;
      };
      k.field(f, [m[0] - 0.62, -0.1, m[2] - 0.5], [m[0] + 0.62, 1.32, m[2] + 0.5], 0.085, (i + 0.5) * 0.08);
    });
    const rim = Array.from({ length: 13 }, (_, i) => { const a = Math.PI * (i / 12); return [Math.cos(a) * 0.9, Math.sin(a) * 0.8, -0.17 - 0.2 * Math.sin(a)]; });
    return k.flat([[0, 0.02, -0.12], ...rim], LIGHT);
  },
  rock() { const r = [0.5, 0.42, 0.44]; return new Kit().field(cut(r, planes(12, r), 0.025), [-0.55, -0.47, -0.5], [0.55, 0.47, 0.5], 0.135, (p, n) => 0.5 * step01(0.4, 0.9, n[1])); },
  tree() {
    const k = new Kit().turn([[0.07, 0, TRIM, 0.5], [0.05, 0.4, TRIM, 0.4]], 5);
    [[0.46, 0.22, 0.62], [0.38, 0.52, 0.56], [0.29, 0.82, 0.5], [0.19, 1.1, 0.46]].forEach(([r, y, h], i) => k.turn([[r * 0.35, y + 0.05, 0, 0.25], [r, y - 0.04, 0.34, 0.9], [r * 0.5, y + h * 0.42, 0.1, 0.75], [0.012, y + h, 0, 0.6]], 11, [0, 0, 0], 0.3 - i * 0.02, [0.02, 0]));
    return k;
  },
  gem() {
    const k = new Kit();
    for (const [x, z, h, r, lx, lz] of [[0, 0, 0.74, 0.12, 0.04, 0.02], [0.17, 0.05, 0.46, 0.09, 0.2, 0.06], [-0.16, 0.03, 0.56, 0.1, -0.18, 0.04], [0.06, 0.17, 0.3, 0.075, 0.08, 0.2], [-0.09, 0.16, 0.24, 0.06, -0.16, 0.2], [0.27, 0.13, 0.2, 0.05, 0.3, 0.2]]) {
      const ring = (y, s, t) => Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * Math.PI * 2 + t; return [x + lx * y + Math.cos(a) * r * s, y, z + lz * y + Math.sin(a) * r * s]; }), a = ring(-0.03, 0.8, x * 9), b = ring(h * 0.72, 1.1, x * 9), top = [x + lx * h + r * 0.15, h, z + lz * h];
      for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; k.flat([a[i], b[i], b[j], a[j]], [0, 0.32, 0.32, 0], [0.45, 1, 1, 0.45]); k.flat([b[i], top, b[j]], [0.4, 0.5, 0.4]); }
    }
    return k;
  },
  cap() {
    const k = new Kit();
    for (const [x, z, h, r, l] of [[0, 0, 0.42, 0.21, 0.04], [0.24, 0.09, 0.25, 0.14, 0.1], [-0.2, 0.12, 0.17, 0.1, -0.12]]) k.turn([[0.05, 0, 0.5, 0.5], [0.035, h * 0.6, 0.5, 0.7], [0.03, h, 0.5, 0.45]], 6, [x, 0, z], 0, [l, 0]).turn([[0.03, h - 0.03, LIGHT, 0.8], [r * 0.93, h - 0.035, LIGHT, 1], [r, h, 0.05, 1], [r * 0.86, h + r * 0.38, 0, 1], [r * 0.5, h + r * 0.66, 0, 1], [0.005, h + r * 0.76, 0, 1]], 11, [x, 0, z], 0, [l, 0]);
    return k;
  },
  /** Hangs from its hook at the origin. */
  lantern() {
    const k = new Kit().tube([[0, 0.02, -0.3], [0, 0.07, -0.12], [0, 0.03, 0.0], [0, -0.05, 0.0]], [0.028, 0.024, 0.018, 0.012], DARK, 5);
    return k.turn([[0.015, -0.05, TRIM], [0.05, -0.07, TRIM], [0.15, -0.13, TRIM], [0.155, -0.155, TRIM, 0.7], [0.1, -0.16, DARK, 0.5]], 8).turn([[0.09, -0.155, LIGHT, 0.9], [0.125, -0.22, LIGHT], [0.125, -0.32, LIGHT], [0.085, -0.38, LIGHT, 0.9]], 8).turn([[0.1, -0.375, TRIM, 0.7], [0.1, -0.4, TRIM], [0.04, -0.43, TRIM], [0.012, -0.5, TRIM]], 8);
  },
  tuft() { const k = new Kit(); for (let i = 0; i < 9; i++) { const a = i * 2.4 + 0.3, r = 0.1 + 0.1 * rnd(), h = 0.16 + 0.17 * rnd(); k.blade([Math.cos(a) * 0.05, -0.01, Math.sin(a) * 0.05], [Math.cos(a) * r, h, Math.sin(a) * r], 0.026, 0.05, [0, 0.5]); } return k; },
  fern() { const k = new Kit(); for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.2, r = 0.3 + 0.08 * rnd(); k.blade([0, 0, 0], [Math.cos(a) * r, 0.3 + 0.1 * rnd(), Math.sin(a) * r], 0.065, 0.2, [0, 0.45], 5); } return k; },
  /** Creeper over the lip of the rock, hanging down from the origin against a wall that faces +z. */
  vine() {
    const k = new Kit();
    for (const [x, l, s] of [[-0.12, 0.62, 1], [0.05, 0.86, 2], [0.2, 0.46, 3]]) { const at = (t) => [x + 0.05 * Math.sin(t * 5 + s), 0.06 - l * t, 0.05 + 0.07 * Math.sin(Math.PI * Math.min(1, t * 1.6)) * (1 - t * 0.4)], n = Math.round(l * 11); k.tube([[x, 0.09, -0.16], ...[0, 0.33, 0.66, 1].map(at)], [0.014, 0.014, 0.012, 0.009, 0.004], TRIM, 3); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, o = at(t), g = i % 2 ? 1 : -1, z = 0.085 * (1.15 - 0.5 * t); k.blade(o, [g * z * 1.15, -z * 0.3, z * 0.9], z * 0.52, z * 0.7, [0.05, 0.45], 2); } }
    return k;
  },
  /** Roots that come through the rock. */
  root() { const k = new Kit(); for (const [x, l, b] of [[-0.2, 0.7, -0.12], [0, 0.95, 0.1], [0.17, 0.55, 0.2]]) k.tube([[x * 0.4, 0.12, -0.22], [x * 0.6, 0.02, 0.03], [x, -l * 0.35, 0.1], [x + b * 0.6, -l * 0.7, 0.07], [x + b, -l, 0.12]], [0.07, 0.065, 0.045, 0.028, 0.006], TRIM, 5); return k; },
  drip() { const k = new Kit(); for (const [x, l, r] of [[-0.46, 0.2, 0.07], [-0.33, 0.36, 0.085], [-0.2, 0.13, 0.05], [0.42, 0.22, 0.07]]) k.turn([[r, 0.05, 0, 0.35], [r * 0.7, -l * 0.35, 0.1, 0.7], [r * 0.32, -l * 0.75, 0.3, 1], [0.002, -l, 0.5, 1]], 6, [x, 0, 0], 0.12); return k; },
  fire() {
    const k = new Kit();
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, s = 0.06 + 0.02 * rnd(); k.turn([[s, -0.01, 0.1, 0.5], [s * 1.05, s * 0.6, 0.2], [s * 0.55, s * 1.25, 0.5], [0.002, s * 1.35, 0.5]], 6, [Math.cos(a) * 0.27, 0, Math.sin(a) * 0.27]); }
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.5; k.tube([[Math.cos(a) * 0.22, 0.03, Math.sin(a) * 0.22], [Math.cos(a) * 0.02, 0.24, Math.sin(a) * 0.02]], [0.042, 0.03], TRIM, 6); }
    return k.turn([[0.17, 0.012, LIGHT], [0.1, 0.035, LIGHT], [0.003, 0.045, LIGHT]], 8);
  },
  /** Water down the right end of the hill: over the top, across a ledge, down again, into a pool. Occlusion carries how far along, paint how far across. */
  fall() {
    const k = new Kit(), line = [[5.62, 3.52, -4.75], [5.62, 3.55, -4.3], [5.62, 3.32, -4.08], [5.62, 2.9, -4.02], [5.62, 2.42, -3.98], [5.62, 2.34, -3.8], [5.6, 2.335, -3.1], [5.62, 2.335, -2.3], [5.62, 2.33, -1.62], [5.62, 2.1, -1.28], [5.62, 1.6, -1.2], [5.62, 1.17, -1.16]], wide = [0.2, 0.22, 0.24, 0.26, 0.3, 0.3, 0.25, 0.27, 0.27, 0.28, 0.32, 0.36];
    let run = 0; const base = 0;
    line.forEach((p, i) => { if (i) run += len(...sub(p, line[i - 1])); const d = unit(sub(line[Math.min(line.length - 1, i + 1)], line[Math.max(0, i - 1)])), n = cross([-1, 0, 0], d).map((v) => v); for (let j = 0; j <= 4; j++) { const u = j / 2 - 1, off = 0.05 * (1 - u * u); k.v([p[0] + u * wide[i], p[1] + n[1] * off, p[2] + n[2] * off], unit([u * 0.35, n[1], n[2]]), j / 4, run / 10); } });
    for (let i = 0; i < line.length - 1; i++) for (let j = 0; j < 4; j++) { const q = base + i * 5 + j; k.i.push(q, q + 1, q + 6, q, q + 6, q + 5); }
    return k;
  },
  /** The mountain the hill is cut from. It stays out of sight under the ledges and falls away into the mist on every side. */
  land() {
    const k = new Kit(), N = 74, X = 15.6, wave = (x, z) => 0.5 * Math.sin(x * 0.9 + 1.3 * Math.sin(z * 0.7)) + 0.3 * Math.sin(z * 1.7 + x * 0.6 + 2) + 0.2 * Math.sin(x * 2.9 - z * 2.1);
    const y = (x, z) => {
      const dx = Math.max(Math.abs(x) - 6.12, 0), df = Math.max(z - 4.95, 0), db = Math.max(-4.7 - z, 0), out = len(dx, df, db), inside = Math.max(Math.abs(x) - 6.12, z - 4.95, -4.7 - z);
      const terrace = 1.15 * (step01(1.9, 1.5, z) + step01(-1.4, -1.8, z)) + 1.0 * step01(-4.1, -5.0, z) * step01(5.6, 6.6, Math.abs(x));
      return terrace - 0.1 - 0.42 * dx ** 1.35 - 0.34 * df ** 1.3 - 0.9 * db ** 1.1 + wave(x, z) * Math.min(0.75, out * 0.22) - (inside < 0 ? Math.min(0.9, -inside * 3) : 0);
    };
    const at = (i) => { const t = (i / N) * 2 - 1; return X * Math.sign(t) * Math.abs(t) ** 1.15; }, id = [];
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) { const x = at(i), z = at(j), e = 0.05, h = y(x, z), n = unit([(y(x - e, z) - y(x + e, z)) / (2 * e), 1, (y(x, z - e) - y(x, z + e)) / (2 * e)]); id.push(k.v([x, h, z], n, 0.25, clamp(0.55 + 0.3 * wave(x * 1.3, z * 1.3) + 0.3 * Math.min(1, len(Math.max(Math.abs(x) - 6.12, 0), Math.max(z - 4.95, 0))), 0.25, 1))); }
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const x = at(i + 0.5), z = at(j + 0.5); if (Math.max(Math.abs(x) - 5.6, z - 4.3, -4.4 - z) < 0 || len(x, z) > 15.2) continue; const a = id[i * (N + 1) + j], b = id[(i + 1) * (N + 1) + j]; k.i.push(a, a + 1, b + 1, a, b + 1, b); }
    // Leave out corners nothing uses.
    const map = new Map(), t = new Kit(); t.i = k.i.map((v) => { if (!map.has(v)) map.set(v, t.v(k.p.slice(v * 3, v * 3 + 3), k.n.slice(v * 3, v * 3 + 3), k.w[v], k.o[v])); return map.get(v); });
    return t;
  },
};
const out = {};
for (const [name, make] of Object.entries(kinds)) { const k = make(); out[name] = k.pack(); console.log(name, k.p.length / 3, 'verts', k.i.length / 3, 'tris'); }
const text = JSON.stringify(out);
writeFileSync(new URL('../src/games/naga/three/props.json', import.meta.url), text);
console.log(Math.round(text.length / 1024), 'KB');
