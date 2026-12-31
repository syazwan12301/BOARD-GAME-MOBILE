import { COIN, stoneCorners, type Shape } from './physics.ts';

/** Position, normal, and how much of the second colour, for each corner of each triangle. */
export const STRIDE = 7;
type P = readonly [number, number, number];
const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], unit = (a: P): P => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: P, b: P): P => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** A flat face. Turned outwards by hand: every shape here is seen from outside its middle. */
const face = (out: number[], a: P, b: P, c: P, paint: number, from: P = [0, 0, 0]) => {
  let n = unit(cross(sub(b, a), sub(c, a)));
  if (n[0] * (a[0] - from[0]) + n[1] * (a[1] - from[1]) + n[2] * (a[2] - from[2]) < 0) n = [-n[0], -n[1], -n[2]];
  for (const p of [a, b, c]) out.push(...p, ...n, paint);
};
/** Turned on a lathe: rings of height, radius, paint. Smooth all round; listed from the top down, so the outside faces out. */
const lathe = (rings: readonly (readonly [number, number, number])[], n: number, out: number[] = []) => {
  const at = (k: number, i: number) => {
    const [y, r, w] = rings[k], a = (i / n) * Math.PI * 2, [y0, r0] = rings[Math.max(0, k - 1)], [y1, r1] = rings[Math.min(rings.length - 1, k + 1)], nn = unit([Math.cos(a) * (y0 - y1), r1 - r0, Math.sin(a) * (y0 - y1)]);
    return [Math.cos(a) * r, y, Math.sin(a) * r, ...nn, w];
  };
  for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < n; i++) out.push(...at(k, i), ...at(k + 1, i), ...at(k + 1, i + 1), ...at(k, i), ...at(k + 1, i + 1), ...at(k, i + 1));
  return out;
};
const ring = (n: number, r: number, y: number): P[] => Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI * 2; return [Math.cos(a) * r, y, Math.sin(a) * r]; });

function chunk() {
  const out: number[] = [];
  [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]
    .forEach(([a, b, c], i) => face(out, stoneCorners[a], stoneCorners[b], stoneCorners[c], (i * 5) % 7 < 2 ? 0.55 : 0));
  return out;
}
function coin() {
  const out: number[] = [], n = 14, H = COIN, rim = ring(n, 1, H), lip = ring(n, 0.78, H), dish = ring(n, 0.72, H * 0.45), low = ring(n, 1, -H), flip = (p: P): P => [p[0], -p[1], p[2]], mark: P[] = [[0, 0, 0.42], [0.26, 0, 0], [0, 0, -0.42], [-0.26, 0, 0]].map(([x, , z]) => [x, H * 0.5, z]);
  for (let i = 0; i < n; i++) {
    const j = i + 1; face(out, rim[i], rim[j], low[j], 0.2); face(out, rim[i], low[j], low[i], 0.2);
    for (const s of [(p: P) => p, flip]) { face(out, s(rim[i]), s(rim[j]), s(lip[j]), 1); face(out, s(rim[i]), s(lip[j]), s(lip[i]), 1); face(out, s(lip[i]), s(lip[j]), s(dish[j]), 0); face(out, s(lip[i]), s(dish[j]), s(dish[i]), 0); face(out, s(dish[i]), s(dish[j]), s([0, H * 0.45, 0]), 0); }
  }
  // A dragon's eye on both sides.
  for (const s of [(p: P) => p, flip]) for (let i = 0; i < 4; i++) face(out, s(mark[i]), s(mark[(i + 1) % 4]), s([0, H * 1.25, 0]), 1);
  return out;
}
function crystal() {
  const out: number[] = [], n = 6, a = ring(n, 0.42, 0.45), b = ring(n, 0.34, -0.45);
  for (let i = 0; i < n; i++) { const w = i % 2 ? 0.75 : 0.1; face(out, a[i], a[i + 1], [0, 1.15, 0], 0.9 - w * 0.5); face(out, a[i], a[i + 1], b[i + 1], w); face(out, a[i], b[i + 1], b[i], w); face(out, b[i], b[i + 1], [0, -0.85, 0], 0); }
  return out;
}
const meat = () => {
  const out = lathe([[0.9, 0, 0], [0.82, 0.3, 0], [0.6, 0.5, 0], [0.3, 0.57, 0], [0, 0.5, 0], [-0.28, 0.33, 0], [-0.45, 0.2, 0], [-0.46, 0.12, 1], [-0.86, 0.1, 1]], 10);
  // Two knuckles at the end of the bone.
  for (const x of [-0.13, 0.13]) { const k = lathe([[-0.8, 0, 1], [-0.84, 0.1, 1], [-0.96, 0.15, 1], [-1.08, 0.12, 1], [-1.15, 0, 1]], 6); for (let i = 0; i < k.length; i += STRIDE) k[i] += x; for (const v of k) out.push(v); }
  return out;
};
const egg = () => lathe([[0.9, 0, 1], [0.84, 0.24, 1], [0.66, 0.44, 0.9], [0.38, 0.6, 0.35], [0.05, 0.7, 0.1], [-0.3, 0.7, 0], [-0.6, 0.53, 0], [-0.78, 0.28, 0], [-0.84, 0, 0]], 12);
export const build: Record<Shape, () => number[]> = { chunk, coin, crystal, meat, egg };
