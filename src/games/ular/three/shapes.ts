import { LADDERS, SNAKES, spot } from '../board.ts';
import type { V3 } from '../../../three/orbit';

/** A line through the scene, sampled at even steps. */
export type Path = { p: V3[]; step: number; long: number };
/** Vertices of 8 numbers: place, normal, then how far along (or across) and how far round. */
export type Shape = { v: number[]; i: number[] };

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const unit = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

const STEP = 0.07, BODY = 0.155;
/** Which way each snake bends first, and how many bends it has: chosen so the long ones keep out of each other's way. */
const bends: readonly (readonly [side: number, waves: number])[] = [[1, 1], [1, 1], [-1, 2], [1, 1], [-1, 2], [1, 1], [1, 3], [-1, 1], [1, 1], [-1, 1]];

export const rails = LADDERS.map(([foot, top]) => {
  const a = spot(foot), b = spot(top), long = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / long, uz = (b.z - a.z) / long;
  return { a, b, long, ux, uz };
});
const LIE = 0.13; // how high ladders lie over the quilt

/** A point `s` along a path. */
export function along(path: Path, s: number): V3 {
  const f = Math.min(path.p.length - 1.001, Math.max(0, s / path.step)), i = Math.floor(f), a = path.p[i], b = path.p[i + 1];
  return [mix(a[0], b[0], f - i), mix(a[1], b[1], f - i), mix(a[2], b[2], f - i)];
}
/** How thick a snake is, `d` from its nose and `e` from the tip of its tail. */
function girth(d: number, e: number) {
  const body = BODY * mix(0.32, 1, smooth(0, 1.1, e)) * mix(0.84, 1, smooth(0.5, 1.1, d));
  const q = (d - 0.3) / 0.31, head = q < 1 && q > -1 ? 0.27 * Math.sqrt(1 - q * q) : 0;
  const k = 0.07, h = Math.max(k - Math.abs(head - body), 0) / k;
  const r = d < 0.3 ? head : Math.max(head, body) + (h * h * k) / 4;
  return e < 0.05 ? r * Math.sqrt(Math.max(0, 1 - (1 - e / 0.05) ** 2)) : r;
}
const NOSE = 0.3; // the nose reaches this far past the middle of its square

/** Every snake lies on the quilt, over the ladders, and over the snakes before it where they cross. */
export const snakes: Path[] = [];
SNAKES.forEach(([head, tail], n) => {
  const a = spot(head), b = spot(tail), long = Math.hypot(b.x - a.x, b.z - a.z), [side, waves] = bends[n];
  const ux = (b.x - a.x) / long, uz = (b.z - a.z) / long, sway = Math.min(0.5, 0.11 * long + 0.06) * side;
  const raw: [number, number][] = [];
  for (let i = 0; i <= 400; i++) {
    const t = i / 400, w = Math.sin(t * Math.PI * 2 * waves) * sway * smooth(0, 0.16, t) * smooth(1, 0.9, t), d = -NOSE + t * (long + NOSE);
    raw.push([a.x + ux * d - uz * w, a.z + uz * d + ux * w]);
  }
  let total = 0; const at = raw.map((p, i) => (total += i ? Math.hypot(p[0] - raw[i - 1][0], p[1] - raw[i - 1][1]) : 0));
  const count = Math.round(total / STEP), step = total / count, p: V3[] = [];
  for (let i = 0, j = 0; i <= count; i++) {
    const s = Math.min(total, i * step); while (j < raw.length - 2 && at[j + 1] < s) j++;
    const f = (s - at[j]) / (at[j + 1] - at[j] || 1); p.push([mix(raw[j][0], raw[j + 1][0], f), 0, mix(raw[j][1], raw[j + 1][1], f)]);
  }
  // What it has to climb over at each step, then eased so it drapes instead of kinking.
  let lift = p.map(([x, , z], i) => {
    const r = girth(i * step, total - i * step); let y = 0;
    for (const q of snakes) q.p.forEach(([qx, qy, qz], k) => { const d = Math.hypot(x - qx, z - qz), w = girth(k * q.step, q.long - k * q.step); if (d < r + w) y = Math.max(y, qy + w * 0.9); });
    for (const l of rails) { const t = (x - l.a.x) * l.ux + (z - l.a.z) * l.uz, o = Math.abs(-(x - l.a.x) * l.uz + (z - l.a.z) * l.ux); if (t > -0.15 && t < l.long + 0.15 && o < 0.2 + r) y = Math.max(y, LIE - 0.03); }
    return y;
  });
  for (let k = 0; k < 14; k++) { const was = lift; lift = was.map((v, i) => Math.max(v * 0.9, (was[Math.max(0, i - 2)] + was[Math.max(0, i - 1)] + v + was[Math.min(count, i + 1)] + was[Math.min(count, i + 2)]) / 5)); }
  p.forEach((q, i) => { q[1] = lift[i] + girth(i * step, total - i * step) * 0.86 + 0.03; });
  snakes.push({ p, step, long: total });
});
export const snakeGirth = (path: Path, s: number) => girth(s, path.long - s);

/** How high a paw stands at a spot on the board: on the quilt, a rung, or a snake's back. */
export function floorAt(x: number, z: number): number {
  let y = 0.07;
  for (const l of rails) { const t = (x - l.a.x) * l.ux + (z - l.a.z) * l.uz, o = Math.abs(-(x - l.a.x) * l.uz + (z - l.a.z) * l.ux); if (t > -0.2 && t < l.long + 0.2 && o < 0.25) y = Math.max(y, LIE + 0.05); }
  for (const q of snakes) for (let k = 0; k < q.p.length; k++) { const d = Math.hypot(x - q.p[k][0], z - q.p[k][2]), w = snakeGirth(q, k * q.step); if (d < w) y = Math.max(y, q.p[k][1] + Math.sqrt(w * w - d * d) * 0.8); }
  return y;
}

/** Sweep a circle along points. */
function sweep(out: Shape, p: V3[], r: (i: number) => number, s: (i: number) => number, sides: number, flat = 1) {
  const base = out.v.length / 8;
  p.forEach((c, i) => {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], dir = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    const right = unit(cross(dir, [0, 1, 0])), up = cross(right, dir), w = r(i);
    const slope = (r(Math.min(p.length - 1, i + 1)) - r(Math.max(0, i - 1))) / (Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1);
    for (let k = 0; k <= sides; k++) {
      const t = (k / sides) * Math.PI * 2, cs = Math.cos(t), sn = Math.sin(t) * flat;
      const o: V3 = [right[0] * cs + up[0] * sn, right[1] * cs + up[1] * sn, right[2] * cs + up[2] * sn], n = unit([o[0] - dir[0] * slope, o[1] - dir[1] * slope, o[2] - dir[2] * slope]);
      out.v.push(c[0] + o[0] * w, c[1] + o[1] * w, c[2] + o[2] * w, ...n, s(i), t);
    }
  });
  for (let i = 0; i < p.length - 1; i++) for (let k = 0; k < sides; k++) { const a = base + i * (sides + 1) + k, b = a + sides + 1; out.i.push(a, b, a + 1, a + 1, b, b + 1); }
}
export function snakeShape(q: Path): Shape {
  const out: Shape = { v: [], i: [] };
  // Extra rings at the nose, where the shape turns fastest.
  const at = [0.001, 0.004, 0.012, 0.03, 0.05]; for (let i = 1; i < q.p.length; i++) at.push(i * q.step);
  for (const e of [0.03, 0.01, 0.001]) at.push(q.long - e);
  at.sort((a, b) => a - b);
  sweep(out, at.map((s) => along(q, s)), (i) => snakeGirth(q, at[i]), (i) => at[i], 14, 0.92);
  return out;
}
export function ladderShape(n: number): Shape {
  const l = rails[n], out: Shape = { v: [], i: [] }, W = 0.155, over = 0.13;
  const at = (t: number, o: number, y: number): V3 => [l.a.x + l.ux * t - l.uz * o, y, l.a.z + l.uz * t + l.ux * o];
  const stick = (a: V3, b: V3, r: number, kind: number) => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), t = [0, 0.008, 0.03, 0.06, long / 2, long - 0.06, long - 0.03, long - 0.008, long];
    sweep(out, t.map((s) => [mix(a[0], b[0], s / long), mix(a[1], b[1], s / long), mix(a[2], b[2], s / long)] as V3), (i) => r * Math.sqrt(Math.max(0, 1 - Math.max(0, 1 - Math.min(t[i], long - t[i]) / 0.06) ** 2)) + 0.001, (i) => kind + t[i], 8);
  };
  const rungs = Math.max(2, Math.round(l.long / 0.36));
  for (let i = 0; i <= rungs; i++) { const t = (i / rungs) * l.long; stick(at(t, -W - 0.045, LIE - 0.02), at(t, W + 0.045, LIE - 0.02), 0.038, 100); }
  for (const s of [-1, 1]) stick(at(-over, s * W, LIE), at(l.long + over, s * W, LIE), 0.05, 0);
  return out;
}

export const RIM = 0.36, HALF = 5 + RIM, THICK = 0.3;
/** Padding: each patch swells between its seams. */
const swell = (x: number, z: number) => {
  if (Math.abs(x) >= 5 || Math.abs(z) >= 5) { const d = Math.max(Math.abs(x), Math.abs(z)) - 5, q = (d / RIM) * 2 - 1; return 0.02 + 0.08 * Math.sqrt(Math.max(0, 1 - q * q)); }
  const f = (v: number) => 1 - Math.abs((v - Math.floor(v)) * 2 - 1) ** 4; return 0.07 * Math.sqrt(f(x) * f(z));
};
/** The quilt, seams, rim and sides in one sheet. */
export function quiltShape(): Shape {
  const out: Shape = { v: [], i: [] }, cut: number[] = [], inner = [0, 0.07, 0.2, 0.4, 0.6, 0.8, 0.93];
  const rim = [0, 0.05, 0.15, 0.3, 0.5, 0.7, 0.85, 0.95].map((v) => v * RIM);
  for (const v of [...rim].reverse()) if (v) cut.push(-5 - v);
  for (let c = -5; c < 5; c++) for (const f of inner) cut.push(c + f);
  for (const v of rim) cut.push(5 + v);
  const ends = [-HALF, ...cut, HALF], N = ends.length;
  const round = (x: number, z: number) => { // soft corners
    const r = 0.5, k = HALF - r, ox = Math.abs(x) - k, oz = Math.abs(z) - k; if (ox <= 0 || oz <= 0) return [x, z];
    const l = Math.hypot(ox, oz), m = Math.max(ox, oz); return [Math.sign(x) * (k + (ox / l) * m), Math.sign(z) * (k + (oz / l) * m)];
  };
  const h = (x: number, z: number) => swell(Math.max(-HALF, Math.min(HALF, x)), Math.max(-HALF, Math.min(HALF, z)));
  for (const z of ends) for (const x of ends) {
    const e = 0.02, n = unit([h(x - e, z) - h(x + e, z), e * 2, h(x, z - e) - h(x, z + e)]), [px, pz] = round(x, z);
    out.v.push(px, h(x, z), pz, ...n, x, z);
  }
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = j * N + i; out.i.push(a, a + N, a + 1, a + 1, a + N, a + N + 1); }
  // The side: a band hanging from the edge.
  const edge: number[] = [];
  for (let i = 0; i < N - 1; i++) edge.push((N - 1) * N + i);
  for (let j = N - 1; j > 0; j--) edge.push(j * N + N - 1);
  for (let i = N - 1; i > 0; i--) edge.push(i);
  for (let j = 0; j < N - 1; j++) edge.push(j * N);
  const base = out.v.length / 8;
  for (const e of edge) { const x = out.v[e * 8], z = out.v[e * 8 + 2], n = unit([x ** 7, 0, z ** 7]); for (const [y, bulge] of [[0.02, 0], [-0.06, 0.05], [-0.15, 0.06], [-0.24, 0.05], [-THICK, 0]]) out.v.push(x + n[0] * bulge, y, z + n[2] * bulge, n[0], y > -0.1 ? 0.5 : 0, n[2], 9, 9); }
  edge.forEach((_, i) => { const a = base + i * 5, b = base + ((i + 1) % edge.length) * 5; for (let k = 0; k < 4; k++) out.i.push(a + k, a + k + 1, b + k, b + k, a + k + 1, b + k + 1); });
  return out;
}
/** A cube with soft edges; the last two numbers go unused. */
export function dieShape(): Shape {
  const out: Shape = { v: [], i: [] }, S = 10, r = 0.3;
  for (let f = 0; f < 6; f++) {
    const base = out.v.length / 8, ax = f >> 1, sg = f & 1 ? -1 : 1;
    for (let j = 0; j <= S; j++) for (let i = 0; i <= S; i++) {
      const g = (k: number) => Math.sin(((k / S) * 2 - 1) * Math.PI * 0.5), c: V3 = [0, 0, 0]; c[ax] = sg; c[(ax + 1) % 3] = g(i) * sg; c[(ax + 2) % 3] = g(j);
      const inn = c.map((v) => Math.max(r - 1, Math.min(1 - r, v))) as V3, n = unit([c[0] - inn[0], c[1] - inn[1], c[2] - inn[2]]);
      out.v.push(inn[0] + n[0] * r, inn[1] + n[1] * r, inn[2] + n[2] * r, ...n, 0, 0);
    }
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const a = base + j * (S + 1) + i; out.i.push(a, a + 1, a + S + 1, a + 1, a + S + 2, a + S + 1); }
  }
  return out;
}
export function ballShape(): Shape {
  const out: Shape = { v: [], i: [] }, R = 10, S = 14;
  for (let j = 0; j <= R; j++) for (let i = 0; i <= S; i++) { const a = (j / R) * Math.PI, b = (i / S) * Math.PI * 2, n = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)]; out.v.push(...n, ...n, 0, 0); }
  for (let j = 0; j < R; j++) for (let i = 0; i < S; i++) { const a = j * (S + 1) + i; out.i.push(a, a + 1, a + S + 1, a + 1, a + S + 2, a + S + 1); }
  return out;
}
/** A felt tongue, lying forwards along +x. */
export const tongueShape = (): Shape => {
  const p = [[0, 0.03], [0, -0.03], [0.13, 0.025], [0.13, -0.025], [0.15, 0], [0.24, 0.075], [0.2, 0.09], [0.24, -0.075], [0.2, -0.09]];
  return { v: p.flatMap(([x, z]) => [x, 0, z, 0, 1, 0, 0, 0]), i: [0, 2, 1, 1, 2, 3, 2, 4, 3, 2, 6, 5, 2, 5, 4, 3, 4, 7, 3, 7, 8] };
};

/** A felt heart, standing up and facing you, about one across. */
export const heartShape = (): Shape => {
  const n = 22, v = [0, 0.05, 0, 0, 0.6, 0.8, 0, 0], i: number[] = [];
  for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; v.push(0.5 * Math.sin(a) ** 3, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 32, 0, 0, 0.6, 0.8, 0, 0); i.push(0, k + 1, ((k + 1) % n) + 1); }
  return { v, i };
};

/** A snippet of cloth. */
export const scrapShape = (): Shape => ({ v: [[-1, -1], [1, -0.8], [0.8, 1], [-0.9, 0.9]].flatMap(([x, z]) => [x * 0.13, 0, z * 0.1, 0, 1, 0, 0, 0]), i: [0, 2, 1, 0, 3, 2] });

const SIZE = 256;
export const SHADE_SPAN = 12;
/** Soft shadow under everything that never moves, 12 units across. */
export function shadeMap(): Uint8Array {
  const a = new Float32Array(SIZE * SIZE), px = SIZE / SHADE_SPAN;
  const dab = (x: number, z: number, r: number, k: number) => {
    const cx = (x + SHADE_SPAN / 2) * px, cz = (z + SHADE_SPAN / 2) * px, R = (r + 0.16) * px;
    for (let j = Math.max(0, Math.floor(cz - R)); j <= Math.min(SIZE - 1, cz + R); j++) for (let i = Math.max(0, Math.floor(cx - R)); i <= Math.min(SIZE - 1, cx + R); i++) {
      const d = Math.hypot(i + 0.5 - cx, j + 0.5 - cz) / px; a[j * SIZE + i] = Math.max(a[j * SIZE + i], k * smooth(r + 0.15, r - 0.07, d));
    }
  };
  for (const q of snakes) q.p.forEach(([x, y, z], i) => { const r = snakeGirth(q, i * q.step); dab(x + 0.05 + y * 0.12, z - 0.02 - y * 0.1, r, 1 / (1 + Math.max(0, y - 0.2) * 2)); });
  for (const l of rails) {
    for (let t = -0.13; t < l.long + 0.13; t += 0.05) for (const s of [-0.155, 0.155]) dab(l.a.x + l.ux * t - l.uz * s + 0.06, l.a.z + l.uz * t + l.ux * s - 0.03, 0.05, 0.75);
    const n = Math.max(2, Math.round(l.long / 0.36)); for (let i = 0; i <= n; i++) for (let s = -0.155; s <= 0.155; s += 0.05) dab(l.a.x + (l.ux * l.long * i) / n - l.uz * s + 0.05, l.a.z + (l.uz * l.long * i) / n + l.ux * s - 0.03, 0.04, 0.6);
  }
  const out = new Uint8Array(SIZE * SIZE * 4); a.forEach((v, i) => out.fill(Math.round(v * 255), i * 4, i * 4 + 4));
  return out;
}
/** The corner of each square where its number is least covered: 0 far left, 1 far right, 2 near left, 3 near right. */
export function corners(): number[] {
  const shade = shadeMap(), px = SIZE / SHADE_SPAN;
  return Array.from({ length: 100 }, (_, i) => {
    const { x, z } = spot(i + 1); let best = 0, least = Infinity;
    for (let c = 0; c < 4; c++) {
      let s = c * 60; const cx = x + (c & 1 ? 0.2 : -0.2), cz = z + (c & 2 ? 0.28 : -0.28);
      for (let a = -0.24; a <= 0.24; a += 0.06) for (let b = -0.16; b <= 0.16; b += 0.06) s += shade[(Math.floor((cz + b + SHADE_SPAN / 2) * px) * SIZE + Math.floor((cx + a + SHADE_SPAN / 2) * px)) * 4];
      if (s < least) { least = s; best = c; }
    }
    return best;
  });
}
