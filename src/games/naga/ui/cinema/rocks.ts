import { mulberry } from '../../cards';

/** The shapes of the painted mountain. Units: 0,0 is the ledge in front of the middle cave, y goes down. */
export type Rock = { lit: string; shade: string; cap: string; grain: string; worn: string; fold: string; deep: number };
export type Half = { rocks: Rock[]; stones: Stone[] };
export type Stone = { d: string; light: number };
const n = (v: number) => Math.round(v * 10) / 10;
export const poly = (p: number[][]) => `M${p.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}Z`;

/** One crag, split by its ridge into a lit side and a dark side. */
function crag(x: number, base: number, w: number, h: number, r: () => number, deep: number, wander = 1): Rock {
  const j = (v: number) => v * (0.82 + r() * 0.36), top = [x - w * 0.1 * r(), base - h], next = [x + j(w * 0.13), base - h * (0.9 + r() * 0.05)];
  const ridge = [[x + j(w * 0.05), base - h * 0.68], [x - j(w * 0.07) * wander, base - h * 0.4], [x + w * 0.04 * wander, base]];
  const left = [[x - w / 2, base], [x - j(w * 0.44), base - h * 0.3], [x - j(w * 0.27), base - h * 0.62]], right = [[x + j(w * 0.27), base - h * 0.6], [x + j(w * 0.45), base - h * 0.27], [x + w / 2, base]];
  // Chisel marks: dark slivers down the lit side, pale ones down the dark side.
  const sliver = (k: number, y0: number, long: number) => { const X = x + k * w, Y = base - h * y0, t = w * (0.018 + r() * 0.03); return `M${n(X)} ${n(Y)}L${n(X + t)} ${n(Y + h * long * 0.4)}L${n(X - w * 0.03)} ${n(Y + h * long)}L${n(X - t)} ${n(Y + h * long * 0.35)}Z`; };
  const grain = sliver(-0.14, 0.6 + r() * 0.1, 0.24) + sliver(-0.25, 0.42 + r() * 0.1, 0.2) + sliver(-0.1, 0.3 + r() * 0.1, 0.2) + sliver(-0.34, 0.2, 0.14), worn = sliver(0.14, 0.62 + r() * 0.1, 0.2) + sliver(0.24, 0.4 + r() * 0.12, 0.24) + sliver(0.12, 0.28, 0.18) + sliver(0.36, 0.2, 0.13);
  return {
    deep, grain, worn, fold: poly([next, right[0], right[1], right[2], [x + w * 0.24, base - h * 0.1], [x + j(w * 0.2), base - h * 0.42]]), lit: poly([...left, top, ...ridge]), shade: poly([top, next, ...right, ...[...ridge].reverse()]),
    cap: poly([left[2], top, [ridge[0][0] - w * 0.05, ridge[0][1] - h * 0.06], [x - w * 0.12, base - h * 0.7]]),
  };
}

/** Our mountain: two halves that meet at the middle ridge, so it can open like a gate. */
export const mountain: readonly [Half, Half] = (() => {
  const r = mulberry(41), halves: [Half, Half] = [{ rocks: [], stones: [] }, { rocks: [], stones: [] }];
  const add = (c: Rock, x: number) => halves[x < 0 ? 0 : 1].rocks.push(c);
  // The summit: one crag cut along its own ridge, a side for each half.
  const top = crag(0, -90, 250, 262, r, 0.25, 0);
  halves[0].rocks.push({ ...top, shade: '', worn: '', fold: '' }); halves[1].rocks.push({ ...top, lit: '', cap: '', grain: '' });
  const rows: [number, number, number, number, number, number][] = [ // base, from, to, width, height, depth
    [-70, 66, 470, 116, 168, 0.3], [-40, 104, 520, 100, 134, 0.45], [-10, 142, 560, 88, 84, 0.62], [14, 122, 600, 76, 46, 0.8],
  ];
  for (const [base, from, to, w, h, deep] of rows) for (const side of [-1, 1]) for (let x = to; x > from; x -= w * 0.56) {
    const fall = 1 - ((x - from) / (to - from)) * 0.62; // lower towards the sides
    add(crag(side * (x + r() * 14), base + r() * 10, w * (0.85 + r() * 0.4), h * fall * (0.75 + r() * 0.5), r, deep), side);
  }
  return halves;
})();

/** Rough stones around a cave mouth, left half first. */
export function arch(cx: number, base: number, w: number, h: number, count: number, thick: number, seed: number): Stone[] {
  const r = mulberry(seed), at = (a: number, k: number) => [cx - Math.cos(a) * (w / 2 + k), base - Math.sin(a) * (h + k)];
  return Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI, b = ((i + 1) / count) * Math.PI, gap = 0.018, t = thick * (0.8 + r() * 0.45), u = thick * (0.8 + r() * 0.45), mid = (a + b) / 2;
    return { d: poly([at(a + gap, -2), at(a + gap, t), at(mid, Math.max(t, u) * 1.05), at(b - gap, u), at(b - gap, -2), at(mid, -3)]), light: Math.max(0, Math.cos(mid - 0.95)) * (0.75 + r() * 0.25) };
  });
}
export const mouth = (cx: number, base: number, w: number, h: number) => `M${n(cx - w / 2)} ${base}A${w / 2} ${h} 0 0 1 ${n(cx + w / 2)} ${base}Z`;
/** Icicles of stone hanging in a cave. */
export function teeth(cx: number, base: number, w: number, h: number, seed: number) {
  const r = mulberry(seed); let d = '';
  for (let i = 1; i < 8; i++) { const x = cx - w / 2 + (w * i) / 8, up = base - h * Math.sqrt(Math.max(0, 1 - ((x - cx) / (w / 2)) ** 2)), s = w * (0.05 + r() * 0.03); d += `M${n(x - s)} ${n(up - 4)}L${n(x + s)} ${n(up - 4)}L${n(x + s * 0.2)} ${n(up + h * (0.1 + r() * 0.14))}Z`; }
  return d;
}

/** A far range of hills: the outline and the sides that catch the light. */
export function range(seed: number, high: number, step: number): { body: string; lit: string } {
  const r = mulberry(seed), p: number[][] = []; let lit = '';
  for (let x = -760; x <= 760; x += step * (0.7 + r() * 0.6)) p.push([x, -high * (0.62 + r() * 0.38)], [x + step * 0.5, -high * (0.22 + r() * 0.24)]);
  for (let i = 2; i < p.length; i += 2) { const [x, y] = p[i], [a, b] = p[i - 1]; lit += poly([[a, b], [x, y], [x + step * 0.03, y * 0.62], [x - step * 0.1, y * 0.34], [a + step * 0.06, b * 0.6]]); }
  return { body: `M-760 700L${p.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}L760 700Z`, lit };
}
/** Long flat brush marks for mist and cloud. */
export function brush(seed: number, count: number, y0: number, y1: number, long: number, thick: number) {
  const r = mulberry(seed); let d = '';
  for (let i = 0; i < count; i++) { const x = -620 + r() * 1240, y = y0 + r() * (y1 - y0), l = long * (0.4 + r() * 0.8), t = thick * (0.4 + r() * 0.8); d += `M${n(x - l / 2)} ${n(y)}Q${n(x - l * 0.2)} ${n(y - t)} ${n(x + l * 0.1)} ${n(y - t * 0.7)}T${n(x + l / 2)} ${n(y)}Q${n(x)} ${n(y + t * 0.7)} ${n(x - l / 2)} ${n(y)}Z`; }
  return d;
}
export function specks(seed: number, count: number, y0: number, y1: number, size: number) {
  const r = mulberry(seed); let d = '';
  for (let i = 0; i < count; i++) { const x = n(-600 + r() * 1200), y = n(y0 + r() * (y1 - y0)), s = n(size * (0.4 + r() * 0.9)); d += `M${x} ${n(y - s)}Q${x} ${y} ${n(x + s)} ${y}Q${x} ${y} ${x} ${n(y + s)}Q${x} ${y} ${n(x - s)} ${y}Q${x} ${y} ${x} ${n(y - s)}Z`; }
  return d;
}
