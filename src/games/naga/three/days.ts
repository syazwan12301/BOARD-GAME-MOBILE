/** How many colours the shaders read for a moment of the day. */
const SIZE = 16;
/** Where the third number of `power` sits: how much of the night there is. */
export const POWER = 11 * 3 + 2;
type C = string | [number, number, number];
type Day = {
  /** Where the key light comes from, its strength and colour, and the light that fills the shade from above and below. */
  from: C; key: C; fill: C; bounce: C; rim: C;
  /** The painted sky, from the top down, and the ranges from far to near. */
  fog: C; top: C; mid: C; low: C; peak: C; ridge: C;
  /** Light of the caves, of the lanterns, and of the stars. */
  power: C;
  /** Across, up (both in shares of the width) and how much of each there is. */
  sun: C; moon: C;
  shaft: C;
  /** What the shadows of the finished picture lean to. */
  grade: C;
};
const hex = (c: C) => (typeof c === 'string' ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255) : c);
const pack = (d: Day): Float32Array => {
  const l = Math.hypot(...(d.from as number[])), out = [(d.from as number[]).map((v) => v / l), d.key, d.fill, d.bounce, d.rim, d.fog, d.top, d.mid, d.low, d.peak, d.ridge, d.power, d.sun, d.moon, d.shaft, d.grade].flatMap((c) => hex(c as C));
  if (out.length !== SIZE * 3) throw new Error('a day is sixteen colours');
  return new Float32Array(out);
};
/** Dawn, golden day, dusk, night: one for each round. The last is the steady light portraits are painted in. */
export const days: readonly Float32Array[] = [
  { from: [-0.80, 0.52, 0.46], key: [2.5, 1.45, 1.20], fill: [0.36, 0.36, 0.62], bounce: [0.17, 0.10, 0.17], rim: [1.7, 1.05, 1.05], fog: '#B08BB0', top: '#4F62A6', mid: '#B983B4', low: '#FBC3A4', peak: '#A98BBC', ridge: '#4E3F70', power: [0.62, 0.42, 0.06], sun: [-0.24, 0.27, 0.8], moon: [0.26, -0.5, 0], shaft: [0.62, 0.40, 0.34], grade: [0.95, 0.92, 1.06] },
  { from: [-0.66, 0.66, 0.42], key: [2.8, 1.95, 1.0], fill: [0.22, 0.30, 0.52], bounce: [0.17, 0.10, 0.10], rim: [2.0, 1.55, 0.95], fog: '#8FA6B4', top: '#2E74A8', mid: '#86B9C4', low: '#FBE2A2', peak: '#87A3BC', ridge: '#37536E', power: [0.55, 0.25, 0], sun: [-0.27, 0.44, 1], moon: [0.26, -0.5, 0], shaft: [0.44, 0.33, 0.16], grade: [0.92, 0.95, 1.03] },
  { from: [-0.86, 0.40, 0.42], key: [2.9, 1.15, 0.42], fill: [0.25, 0.19, 0.52], bounce: [0.16, 0.06, 0.15], rim: [2.4, 0.95, 0.60], fog: '#6C3F70', top: '#241D54', mid: '#873E82', low: '#FF9650', peak: '#7E4379', ridge: '#2A1B45', power: [1.0, 0.95, 0.30], sun: [-0.18, 0.13, 1], moon: [0.26, -0.1, 0], shaft: [0.70, 0.30, 0.16], grade: [0.96, 0.88, 1.06] },
  { from: [0.52, 0.72, 0.34], key: [0.46, 0.56, 0.98], fill: [0.12, 0.11, 0.24], bounce: [0.07, 0.03, 0.10], rim: [0.75, 1.0, 1.9], fog: '#2A2658', top: '#090820', mid: '#1B1846', low: '#4A3A82', peak: '#3A346F', ridge: '#100C28', power: [1.35, 1.35, 1], sun: [-0.18, -0.4, 0], moon: [0.25, 0.27, 1], shaft: [0.10, 0.14, 0.30], grade: [0.88, 0.88, 1.10] },
  { from: [-0.55, 0.70, 0.60], key: [1.12, 0.92, 0.72], fill: [0.26, 0.26, 0.38], bounce: [0.17, 0.11, 0.13], rim: [0.75, 0.65, 0.72], fog: '#8C7A98', top: '#8C7A98', mid: '#8C7A98', low: '#8C7A98', peak: '#8C7A98', ridge: '#8C7A98', power: [0, 0, 0], sun: [0, 0, 0], moon: [0, 0, 0], shaft: [0, 0, 0], grade: [0.98, 0.96, 1.02] },
].map((d) => pack(d as Day));
/** Which of `days` is for portraits. */
export const STUDIO = 4;
