import { paints } from './bursts.ts';
import { bytes, FLOATS, MOTES, S, type Ramp } from './sim.ts';

// The hill as scene.ts lays it out: spaces 2.3 apart, ledges 3.3 deep and 1.15 high.
const spaceX = (i: number) => -3.45 + i * 2.3, top = (c: number) => (2 - c) * 1.15, deep = (c: number) => -3.3 + c * 3.3;
const chance = (n: number, k: number) => { let t = Math.imul((n * 1013 + k * 7919 + 1) ^ 0x5bd1e995, 0x2c1b3c6d); t ^= t >>> 15; t = Math.imul(t, 0x297a2d39); return ((t ^ (t >>> 15)) >>> 0) / 4294967296; };
const Kind = { dust: 0, fly: 1, ember: 2, glint: 3 } as const;
/** Which mote is what, by the round: motes in the light by day, fireflies from dusk, embers and glints always. */
const kindOf = (i: number, dark: boolean) => (i < 24 ? (dark ? (i < 13 ? Kind.fly : -1) : Kind.dust) : i < 34 ? Kind.ember : Kind.glint);
/** How long one of each lives, in seconds. Each is seen once, then comes back somewhere else. */
const spans = [13, 11, 6, 7];

/** Writes the air of the place at time `t`. Nothing is remembered: where a mote is follows from the clock alone. */
export function drift(t: number, round: number, caves: boolean[][], f: Float32Array, b: Uint8Array, start: number): number {
  let n = start; const dark = round >= 2;
  for (let i = 0; i < MOTES; i++) {
    const kind = kindOf(i, dark); if (kind < 0) continue;
    const span = spans[kind] * (0.8 + 0.4 * chance(i, 1)), at = t / span + chance(i, 2), turn = Math.floor(at), k = at - turn, seed = i + turn * 57, p = chance(seed, 3), q = chance(seed, 4), r = chance(seed, 5);
    let x: number, y: number, z: number, size: number, sprite: number, a: number, soft = 0.5, c: Ramp; const s = k * span;
    // In slowly, out slowly.
    a = Math.min(1, k * 4, (1 - k) * 4); a *= a * (3 - 2 * a);
    if (kind === Kind.dust) { x = -5.4 + p * 10.6; const row = i % 3; y = top(row) + 0.5 + q * 1.5 + s * 0.03; z = deep(row) - 0.2 + r * 1.6; x += s * 0.075 + 0.12 * Math.sin(s * 0.5 + p * 6); size = 0.05 + 0.05 * r; sprite = S.glow; a *= 0.55; c = paints.gilt; soft = 0.6; }
    else if (kind === Kind.fly) { const row = i % 3; x = -5.2 + p * 10.4 + 0.5 * Math.sin(s * 0.42 + p * 6) + 0.2 * Math.sin(s * 0.9 + r * 6); y = top(row) + 0.35 + q * 0.7 + 0.16 * Math.sin(s * 0.6 + q * 6); z = deep(row) + 0.75 + r * 0.7 + 0.25 * Math.cos(s * 0.36 + r * 6); size = 0.17; sprite = S.glow; c = paints.fly; soft = 0.75; a *= 0.95; }
    else if (kind === Kind.ember) { x = -5.5 + (p < 0.6 ? p * 1.4 : p * 9); y = top(0) + 0.1 + s * 0.24; z = deep(0) - 0.35 + r * 0.5; x += 0.14 * Math.sin(s * 1.1 + q * 6) + s * 0.03; size = 0.055 + 0.035 * q; sprite = S.ember; c = paints.ruby; soft = 0.3; a *= (1 - k * 0.5); }
    else { const row = p < 0.75 ? 2 : 0, col = Math.floor(q * 4); if (!caves[row]?.[col] && row === 0) continue; x = spaceX(col) + (r < 0.5 ? -0.78 : 0.84) + (r - 0.5) * 0.2; y = top(row) + 0.3 + r * 0.35; z = deep(row) - 0.72; size = 0.2 + 0.08 * r; sprite = S.star; c = paints.violet; soft = 0.12; a = Math.max(0, 1 - Math.abs(k - 0.5) * 9); a *= a; if (row === 2 && !caves[2]?.[col]) { x = -5.3 + r * 0.7; size *= 0.7; } }
    if (a < 0.01) continue;
    const w = n * FLOATS; f[w] = x; f[w + 1] = y; f[w + 2] = z; f[w + 3] = size; f[w + 4] = size; f[w + 5] = kind === Kind.ember ? p * 3 + s * 0.4 : 0; f[w + 6] = sprite; f[w + 7] = 0; f[w + 8] = -99; f[w + 9] = soft;
    bytes(b, (w + 10) * 4, c, a, 0.45, kind === Kind.dust ? 0.3 : 0.9); n++;
  }
  return n;
}
