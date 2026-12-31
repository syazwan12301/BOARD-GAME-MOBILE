import type { V3 } from '../../../../three/orbit';
import type { Burst, VfxOpts } from '../vfx.ts';
import { D, S, type Decals, type Dice, type Look, type Particles, type Ramp, type Trails } from './sim.ts';
import type { Pieces, Shape } from './physics.ts';

/** Everything a burst may use. `later` runs something after a wait, `flow` runs it again and again for a while. */
export type Kit = {
  p: Particles; d: Decals; r: Trails; b: Pieces; dice: Dice;
  floor(x: number, z: number, y: number): number;
  later(wait: number, run: () => void): void;
  flow(wait: number, last: number, every: number, run: (t: number) => void): void;
  tint(piece: number, ramp: Ramp, shine: number, through: number): void;
};

const hex = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const ramp = (core: string, body: string, edge: string): Ramp => [...hex(core), ...hex(body), ...hex(edge)];
export const paints = {
  fire: ramp('#FFF3B4', '#FF8426', '#A5182F'), ruby: ramp('#FFDCC2', '#E8465C', '#701437'), honey: ramp('#FFF4C4', '#F5A62A', '#8F4210'), violet: ramp('#F6E6FF', '#A070EC', '#3D1C80'),
  gilt: ramp('#FFF6CE', '#F4B233', '#7E4016'), teal: ramp('#E6FFF0', '#38B3A6', '#0E4A58'), dust: ramp('#F6E0BC', '#CDA27C', '#85586A'),
  soot: ramp('#A0637A', '#5E3B5E', '#2A1A3C'), fly: ramp('#FFFFD0', '#D9EC5A', '#4E8A3A'), milk: ramp('#FFFFFF', '#D6E6F8', '#6F8CC8'), blush: ramp('#FFF1DC', '#F7A08C', '#A23F55'), shell: ramp('#FFFBEA', '#F6DDAE', '#B07A45'),
  bone: ramp('#FFF1D8', '#F0765C', '#8A2A40'), stone: ramp('#D9BDAE', '#846478', '#38264A'), gem: ramp('#EED8FF', '#8E55E6', '#3A1A82'), coin: ramp('#FFF0A6', '#F2AE36', '#8E4A18'), nugget: ramp('#FFE48A', '#EE9A22', '#7E3C12'),
} as const;
/** Three colours out of one: towards warm light, and towards a dark, cooler shade of itself. */
export function shades([r, g, b]: V3): Ramp {
  const at = [r, g, b], light = [1, 0.965, 0.86], dark = [0.17, 0.07, 0.25], mix = (to: number[], k: number) => at.map((v, i) => Math.round(255 * Math.max(0, Math.min(1, v + (to[i] - v) * k))));
  return [...mix(light, 0.74), ...mix(at, 0), ...mix(dark, 0.66)];
}

// Smoke and dust
const skirt: Look = { s: S.puff, frames: 2, layer: 0, a: 0.86, soft: 0.2, from: 0.35, to: 1.1, hold: 0.1, fade: 0.5, drag: 4.6, rise: 0.5, curl: 0.5 };
const plume: Look = { ...skirt, a: 0.8, to: 1.25, drag: 3.4, rise: 1.3, curl: 0.9 };
const soot: Look = { ...skirt, a: 0.62, from: 0.4, to: 1.5, hold: 0.05, drag: 1.6, rise: 1.5, curl: 1.6 };
// Light
const flash: Look = { s: S.glow, layer: 2, a: 0.85, add: 0.55, glow: 0.9, from: 0.7, to: 1.15, soft: 0.8, hold: 0.1, fade: 0.1 };
const star: Look = { s: S.star, layer: 2, a: 1, add: 0.35, glow: 1, from: 0.35, to: 1.1, hold: 0.3, fade: 0.8, soft: 0.08 };
const glint: Look = { ...star, from: 0.6, to: 1, hold: 0.15 };
const streak: Look = { s: S.streak, layer: 2, a: 1, add: 0.35, glow: 0.9, from: 1, to: 0.55, aim: 0.42, drag: 5, hold: 0.25, fade: 0.8, soft: 0.1, wide: 0.75 };
const ember: Look = { s: S.ember, layer: 2, a: 1, add: 0.35, glow: 1, from: 1.1, to: 0.45, drag: 1.7, rise: 1.0, curl: 2.4, spin: 3, hold: 0.5, fade: 0.75, soft: 0.12 };
const cinder: Look = { ...ember, g: 7, rise: 0, curl: 0.5, drag: 1.2 };
const flame: Look = { s: S.flame, frames: 4, layer: 1, a: 1, add: 0.08, glow: 0.5, from: 0.5, to: 1.05, hold: 0.12, fade: 0.85, drag: 2.2, rise: 2.4, curl: 0.5, soft: 0.07 };
const breath: Look = { ...flame, a: 0.85, add: 0.25, soft: 0.3, aim: 0.1, from: 0.35, to: 1.25, drag: 1.3, rise: 1.0, curl: 1.0, wide: 1.1, hold: 0.2 };
const wing: Look = { s: S.claw, layer: 1, a: 0.95, add: 0.3, glow: 0.7, from: 0.5, to: 1.15, aim: 0, drag: 5.5, hold: 0.12, fade: 0.7, soft: 0.08, wide: 1.25 };
const halo: Look = { s: S.ring, layer: 2, a: 1, add: 0.35, glow: 0.9, from: 0.25, to: 1.1, hold: 0.1, fade: 0.7, soft: 0.08 };
// Bodies
const splinter: Look = { s: S.shard, layer: 1, a: 1, glow: 0.35, add: 0.1, from: 1, to: 0.8, aim: 0.05, g: 7, drag: 1.4, hold: 0.55, fade: 0.9 };
const flake: Look = { s: S.scale, layer: 1, a: 1, glow: 0.2, from: 0.7, to: 1, spin: 6, g: 2.6, drag: 2.7, curl: 2.2, hold: 0.62, fade: 0.9 };
const petal: Look = { ...flake, s: S.petal, spin: 4, g: 1.7, drag: 3.0, curl: 2.8, glow: 0.1 };
const drop: Look = { s: S.drop, layer: 1, a: 1, glow: 0.12, from: 1, to: 0.75, aim: 0.06, g: 11, drag: 0.4, hold: 0.7, fade: 0.9 };
const tucked: Look = { s: S.scale, layer: 1, a: 1, add: 0.1, glow: 0.3, from: 0.4, to: 1, pull: 6.5, swirl: 7, spin: 5, hold: 0.8, fade: 0.9 };
const drawn: Look = { ...ember, rise: 0, curl: 0, drag: 0, pull: 6.5, swirl: 7, from: 0.4, to: 1, hold: 0.8, fade: 0.9 };
const helix: Look = { ...flame, swirl: 7.5, rise: 2.4, drag: 0.8, curl: 0, aim: 0.05, from: 0.7, to: 0.8, hold: 0.3 };
const stay: Look = { ...ember, rise: 0.55, curl: 1.4, drag: 2.4, hold: 0.6, fade: 0.6 };

const TAU = Math.PI * 2;
/** Even spokes with a little unevenness, so a ring reads as a ring and not as a scatter. */
const spokes = (k: Kit, n: number, run: (c: number, s: number, i: number, q: number) => void) => { const off = k.dice.next() * TAU; for (let i = 0; i < n; i++) { const a = off + ((i + k.dice.between(-0.28, 0.28)) / n) * TAU; run(Math.cos(a), Math.sin(a), i, k.dice.next()); } };
const ringOf = (k: Kit, look: Look, c: Ramp, n: number, [x, y, z]: V3, r: number, out: number, up: number, size: number, life: number, floor: number, wait = 0) =>
  spokes(k, n, (a, b, _i, q) => k.p.add(look, c, x + a * r, y, z + b * r, a * out * (0.75 + q * 0.5), up * (0.6 + q * 0.8), b * out * (0.75 + q * 0.5), size * (0.75 + q * 0.5), life * (0.75 + q * 0.4), floor, wait, x, z));
const one = (k: Kit, look: Look, c: Ramp, [x, y, z]: V3, size: number, life: number, floor: number, wait = 0, a = 1) => k.p.add(look, c, x, y, z, 0, 0, 0, size, life, floor, wait, x, z, a);
/** Solid pieces thrown up and out, a little towards the front of the hill, where there is room to land. */
function throwOut(k: Kit, shape: Shape, c: Ramp, n: number, [x, y, z]: V3, out: number, up: number, size: number, life: number, floor: number, shine = 0.2, through = 0) {
  spokes(k, n, (a, b, i, q) => k.tint(k.b.toss(shape, size * (0.7 + q * 0.55), x + a * 0.1, y, z + b * 0.1, a * out * (0.55 + q * 0.7), up * (0.75 + k.dice.next() * 0.45), b * out * (0.5 + q * 0.6) + out * 0.25, k.dice.between(-13, 13), k.dice.between(-7, 7), k.dice.between(-13, 13), life * (0.85 + q * 0.25), floor, q * 6, i * 1.7), c, shine, through));
}
/** Pieces that go to `to` one after another, each with a brush stroke behind it and a small answer where it lands. */
function send(k: Kit, shape: Shape | null, c: Ramp, trail: Ramp, n: number, a: V3, to: V3, size: number, floor: number, shine: number, through: number, land: (at: V3, last: boolean) => void) {
  const far = Math.hypot(to[0] - a[0], to[1] - a[1], to[2] - a[2]), last = Math.min(0.62, 0.36 + far * 0.035), high = 0.55 + far * 0.13;
  for (let i = 0; i < n; i++) {
    const wait = 0.05 + i * Math.min(0.075, 0.3 / n), side = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.13, from: V3 = [a[0] + side, a[1] + 0.12, a[2]], h = high * (0.86 + 0.28 * k.dice.next());
    if (shape) k.tint(k.b.fly(shape, size, ...from, ...to, h, last, wait, k.dice.between(6, 11), k.dice.between(-5, 5), 0.5, i), c, shine, through);
    k.r.add(trail, ...from, ...to, h, last, wait, size * (shape ? 1.25 : 2), 0.55);
    k.later(wait + last - 0.01, () => land(to, i === n - 1));
  }
  k.d.add(D.shock, trail, a[0], floor, a[2], size, size * 2.6, 0.3, 0, 0, 0.8, 0.35, 0.6);
}

type Paint = (k: Kit, at: V3, o: VfxOpts, s: number, floor: number, own: Ramp | null) => void;
export const bursts: Record<Burst, Paint> = {
  // A soft skirt of dust that slides out along the ground.
  dust(k, at, o, s, f, own) { ringOf(k, skirt, own ?? paints.dust, o.n ?? 8, [at[0], f + 0.1 * s, at[2]], 0.2 * s, 2.7 * s, 0.4 * s, 0.44 * s, 0.6, f); },
  // One paw step: two small puffs behind it, gone at once.
  step(k, at, _o, s, f, own) { for (const q of [-1, 1]) k.p.add(skirt, own ?? paints.dust, at[0] + q * 0.07 * s, f + 0.05 * s, at[2], q * 0.45 * s, 0.25 * s, 0.1 * s, 0.24 * s, 0.32, f); },
  // The rock cracks and shines through, then bursts.
  rubble(k, at, o, s, f, own) {
    const c = own ?? paints.honey, [x, , z] = at, mid: V3 = [x, f + 0.3 * s, z], hit = 0.1;
    k.d.add(D.crack, c, x, f, z, 1.15 * s, 1.25 * s, 0.95, 0, k.dice.next() * 6, 1, 0.35, 0.9);
    one(k, flash, c, mid, 1.9 * s, 0.3, f, hit * 0.6);
    k.later(hit, () => {
      throwOut(k, 'chunk', paints.stone, o.n ?? 12, mid, 2.3 * s, 5.0 * s, 0.17 * s, 1.35, f, 0.06);
      k.d.add(D.shock, c, x, f, z, 0.3 * s, 1.5 * s, 0.42, 0, 0, 0.95, 0.3, 0.7);
      ringOf(k, streak, c, 9, mid, 0.15 * s, 4.6 * s, 3.8 * s, 0.24 * s, 0.32, f);
      ringOf(k, skirt, paints.dust, 11, [x, f + 0.12 * s, z], 0.32 * s, 2.6 * s, 0.5 * s, 0.62 * s, 0.72, f);
      ringOf(k, plume, paints.dust, 5, mid, 0.22 * s, 0.75 * s, 2.0 * s, 0.7 * s, 0.85, f);
      ringOf(k, cinder, c, 9, mid, 0.12 * s, 1.7 * s, 3.4 * s, 0.13 * s, 0.85, f);
    });
  },
  // A dragon sets down: the ground answers in a ring, two gusts leave its wings, loose scales flutter after.
  landing(k, at, o, s, f, own) {
    const c = own ?? paints.fire, [x, , z] = at, low: V3 = [x, f + 0.12 * s, z];
    k.d.add(D.crack, c, x, f, z, 1.0 * s, 1.15 * s, 0.8, 0, k.dice.next() * 6, 0.95, 0.35, 0.85);
    k.d.add(D.shock, c, x, f, z, 0.35 * s, 1.75 * s, 0.5, 0, 0, 1, 0.3, 0.75); k.d.add(D.pool, c, x, f, z, 1.2 * s, 1.7 * s, 0.7, 0, 0, 0.6, 0.6, 0.6);
    ringOf(k, skirt, paints.dust, 14, low, 0.5 * s, 3.3 * s, 0.35 * s, 0.6 * s, 0.7, f);
    for (const q of [-1, 1]) for (const n of [0, 1]) k.p.add(wing, c, x + q * 0.4 * s, f + (0.35 + n * 0.28) * s, z + 0.05, q * (4.2 - n * 0.9) * s, (1.0 + n * 1.3) * s, 0.3 * s, (0.72 - n * 0.16) * s, 0.42, f, n * 0.045);
    spokes(k, 9, (a, b, i, q) => k.p.add(flame, c, x + a * 0.62 * s, f + 0.22 * s, z + b * 0.62 * s, a * 1.1 * s, 1.0 * s, b * 1.1 * s, (0.5 + q * 0.25) * s, 0.42 + q * 0.12, f, 0.02 + (i % 3) * 0.02));
    throwOut(k, 'chunk', paints.stone, o.n ?? 7, [x, f + 0.12 * s, z], 2.9 * s, 3.4 * s, 0.11 * s, 1.1, f, 0.06);
    ringOf(k, flake, c, 9, [x, f + 0.7 * s, z], 0.3 * s, 2.0 * s, 2.6 * s, 0.19 * s, 1.15, f, 0.03); ringOf(k, ember, c, 8, [x, f + 0.4 * s, z], 0.45 * s, 1.0 * s, 1.5 * s, 0.12 * s, 1.25, f, 0.05);
  },
  // One clean glint with a few splinters of light.
  spark(k, at, o, s, f, own) {
    const c = own ?? paints.gilt; one(k, flash, c, at, 0.85 * s, 0.24, f); one(k, star, c, at, 0.95 * s, 0.34, f);
    spokes(k, o.n ?? 6, (a, b, _i, q) => k.p.add(streak, c, at[0] + a * 0.1, at[1] + b * 0.1, at[2], a * 3.4 * s, b * 3.4 * s, 0, (0.13 + q * 0.06) * s, 0.26 + q * 0.08, -99));
  },
  // The nest lights up and petals open round it. `n` or `to` sends real eggs.
  egg(k, at, o, s, f, own) {
    const c = own ?? paints.shell, [x, , z] = at;
    const bloom = ([X, Y, Z]: V3, end = true) => {
      const g = k.floor(X, Z, Y); k.d.add(D.pool, paints.honey, X, g, Z, 0.45 * s, 0.75 * s, 0.7, 0, 0, 0.75, 0.6, 0.7); one(k, halo, paints.honey, [X, Y + 0.14 * s, Z], 0.72 * s, 0.34, g);
      if (!end) return;
      spokes(k, 8, (a, b, i, q) => k.p.add(petal, i % 2 ? paints.blush : paints.shell, X + a * 0.14 * s, Y + 0.14 * s, Z + b * 0.14 * s, a * 1.9 * s, (1.7 + q * 0.7) * s, b * 1.9 * s, (0.17 + q * 0.05) * s, 0.95, g)); one(k, glint, paints.gilt, [X, Y + 0.42 * s, Z], 0.42 * s, 0.3, g, 0.1);
    };
    if (o.to) send(k, 'egg', c, paints.honey, o.n ?? 1, at, o.to, 0.17 * s, f, 0.35, 0, bloom);
    else { bloom(at); if (o.n) throwOut(k, 'egg', c, o.n, [x, f + 0.2 * s, z], 1.2 * s, 3.8 * s, 0.17 * s, 1.15, f, 0.35); }
  },
  // Coins jump out and clatter down, or run to the purse.
  coin(k, at, o, s, f, own) {
    const c = own ?? paints.coin, up: V3 = [at[0], f + 0.2 * s, at[2]];
    if (o.to) { send(k, 'coin', c, paints.gilt, o.n ?? 4, at, o.to, 0.15 * s, f, 0.9, 0, (p, end) => { one(k, glint, paints.gilt, p, (end ? 0.8 : 0.45) * s, 0.26, -99); if (end) bursts.spark(k, p, { n: 5 }, 0.7 * s, -99, paints.gilt); }); return; }
    one(k, flash, paints.gilt, up, 1.1 * s, 0.25, f); k.d.add(D.shock, paints.gilt, at[0], f, at[2], 0.15 * s, 0.7 * s, 0.32, 0, 0, 0.9, 0.35, 0.7);
    throwOut(k, 'coin', c, o.n ?? 6, up, 1.25 * s, 5.2 * s, 0.16 * s, 1.3, f, 0.9);
    spokes(k, 5, (a, b, i, q) => { k.p.add(streak, paints.gilt, up[0] + a * 0.1, up[1], up[2] + b * 0.1, a * 1.4 * s, (4.2 + q * 2) * s, b * 1.4 * s, 0.13 * s, 0.32, f); k.p.add(glint, paints.gilt, up[0] + a * 0.45 * s, up[1] + (0.45 + q * 0.5) * s, up[2] + b * 0.3 * s, 0, 0, 0, (0.24 + q * 0.14) * s, 0.24, f, 0.12 + i * 0.07); });
  },
  // Hot from the fire: steam curls up as it lands.
  meat(k, at, o, s, f, own) {
    const c = own ?? paints.bone;
    const warm = ([X, Y, Z]: V3) => { const g = k.floor(X, Z, Y); ringOf(k, ember, paints.ruby, 5, [X, Y + 0.1, Z], 0.12 * s, 0.7 * s, 1.1 * s, 0.1 * s, 0.6, g); for (let i = 0; i < 3; i++) k.p.add(plume, paints.blush, X + (i - 1) * 0.16 * s, Y + 0.2 * s, Z, (i - 1) * 0.2, (0.8 + i * 0.25) * s, 0, 0.27 * s, 0.6, g, i * 0.05, X, Z, 0.8); };
    if (o.to) { send(k, 'meat', c, paints.ruby, o.n ?? 1, at, o.to, 0.23 * s, f, 0.3, 0, (p, end) => { one(k, halo, paints.ruby, p, 0.6 * s, 0.28, -99); if (end) warm(p); }); return; }
    k.d.add(D.pool, paints.ruby, at[0], f, at[2], 0.4 * s, 0.8 * s, 0.6, 0, 0, 0.7, 0.55, 0.6); throwOut(k, 'meat', c, o.n ?? 3, [at[0], f + 0.25 * s, at[2]], 1.2 * s, 4.3 * s, 0.22 * s, 1.2, f, 0.3); warm([at[0], f + 0.1, at[2]]);
    spokes(k, 5, (a, b, _i, q) => k.p.add(flame, paints.fire, at[0] + a * 0.2 * s, f + 0.12 * s, at[2] + b * 0.2 * s, a * 0.8 * s, 1.0 * s, b * 0.8 * s, (0.34 + q * 0.14) * s, 0.34, f));
  },
  // Heavy nuggets, few of them, with a slow molten light on the ground.
  gold(k, at, o, s, f, own) {
    const c = own ?? paints.nugget;
    const melt = ([X, Y, Z]: V3) => { const g = k.floor(X, Z, Y); k.d.add(D.pool, paints.honey, X, g, Z, 0.5 * s, 0.95 * s, 0.75, 0, 0, 0.85, 0.55, 0.8); ringOf(k, cinder, paints.honey, 9, [X, Y + 0.12, Z], 0.1 * s, 1.5 * s, 2.9 * s, 0.13 * s, 0.75, g); };
    if (o.to) { send(k, 'chunk', c, paints.honey, o.n ?? 1, at, o.to, 0.21 * s, f, 0.8, 0.1, (p, end) => { one(k, halo, paints.honey, p, 0.65 * s, 0.28, -99); if (end) { melt(p); one(k, glint, paints.gilt, p, 0.7 * s, 0.3, -99); } }); return; }
    melt([at[0], f, at[2]]); throwOut(k, 'chunk', c, o.n ?? 4, [at[0], f + 0.2 * s, at[2]], 1.0 * s, 4.0 * s, 0.24 * s, 1.25, f, 0.8, 0.1); k.d.add(D.crack, paints.honey, at[0], f, at[2], 0.7 * s, 0.75 * s, 0.7, 0, 1, 0.9, 0.35, 0.9);
    for (let i = 0; i < 3; i++) one(k, glint, paints.gilt, [at[0] + (i - 1) * 0.36 * s, f + (0.75 - 0.2 * (i % 2)) * s, at[2]], 0.36 * s, 0.26, f, 0.12 + i * 0.1);
  },
  // Splinters stand out like a flower, clear stones ring down among them.
  crystal(k, at, o, s, f, own) {
    const c = own ?? paints.violet, gem = own ?? paints.gem;
    const ring = (p: V3, g: number, q = 1) => { one(k, flash, c, p, 1.0 * s * q, 0.26, g); one(k, star, c, p, 0.85 * s * q, 0.36, g); spokes(k, 9, (a, b, i) => k.p.add(splinter, c, p[0] + a * 0.12 * s, p[1], p[2] + b * 0.12 * s, a * 2.3 * s * q, (1.9 + (i % 3) * 0.8) * s * q, b * 2.3 * s * q, (0.24 + (i % 2) * 0.1) * s * q, 0.55, g)); };
    if (o.to) { send(k, 'crystal', gem, paints.violet, o.n ?? 1, at, o.to, 0.21 * s, f, 0.9, 0.22, (p, end) => { if (end) ring(p, k.floor(p[0], p[2], p[1]), 0.75); else one(k, glint, c, p, 0.5 * s, 0.26, -99); }); return; }
    ring([at[0], f + 0.25 * s, at[2]], f); k.d.add(D.pool, c, at[0], f, at[2], 0.5 * s, 1.0 * s, 0.7, 0, 0, 0.9, 0.22, 0.8); throwOut(k, 'crystal', gem, o.n ?? 5, [at[0], f + 0.2 * s, at[2]], 1.3 * s, 4.4 * s, 0.2 * s, 1.25, f, 0.9, 0.22);
    for (let i = 0; i < 3; i++) one(k, glint, c, [at[0] + (i - 1) * 0.42 * s, f + (0.5 + 0.35 * (i % 2)) * s, at[2] + 0.1], 0.32 * s, 0.24, f, 0.18 + i * 0.1);
  },
  // A drop falls into a bowl: a crown stands up and beads fly off it.
  milk(k, at, o, s, f, own) {
    const c = own ?? paints.milk;
    const crown = ([X, Y, Z]: V3, q = 1) => { const g = k.floor(X, Z, Y); k.d.add(D.crown, c, X, g, Z, 0.12 * s * q, 0.72 * s * q, 0.42, 0, k.dice.next(), 1, 0, 0.15); ringOf(k, drop, c, 11, [X, Y + 0.08, Z], 0.16 * s * q, 1.25 * s * q, 3.5 * s * q, 0.19 * s * q, 0.62, g); k.p.add(drop, c, X, Y + 0.1, Z, 0, 4.3 * s * q, 0, 0.27 * s * q, 0.66, g, 0.05); one(k, halo, c, [X, Y + 0.2 * s, Z], 0.6 * s * q, 0.26, g); };
    if (!o.to) { crown([at[0], f, at[2]]); return; }
    const n = o.n ?? 1; send(k, null, c, c, n, at, o.to, 0.17 * s, f, 0, 0, (p, end) => { if (end) crown(p, 0.85); });
  },
  // Something slides away underneath: everything draws in, then one breath of dust.
  tuck(k, at, o, s, f, own) {
    const c = own ?? paints.teal, [x, y, z] = at; k.d.add(D.focus, c, x, f, z, 1.15 * s, 0.6 * s, 0.42, 0, 0.785, 1, 0.08, 0.6);
    spokes(k, o.n ?? 8, (a, b, i, q) => k.p.add(tucked, i % 3 ? c : paints.gilt, x + a * 0.95 * s, f + (0.25 + q * 0.3) * s, z + b * 0.95 * s, 0, -0.5 * s, 0, 0.19 * s, 0.42, f, 0, x, z));
    k.later(0.3, () => { ringOf(k, skirt, paints.dust, 7, [x, f + 0.08 * s, z], 0.42 * s, 1.5 * s, 0.2 * s, 0.34 * s, 0.42, f); one(k, glint, c, [x, y + 0.35 * s, z], 0.55 * s, 0.28, f); });
  },
  // A hatchling grows up. Light is drawn in, then a turning column of fire, a ring, and a shower of its old scales.
  grown(k, at, _o, s, f, own) {
    const c = own ?? paints.gilt, [x, , z] = at, hit = 0.2;
    k.d.add(D.seal, c, x, f, z, 1.15 * s, 1.35 * s, 1.35, 0, 0, 1, 0.08, 0.8); spokes(k, 12, (a, b, i, q) => k.p.add(drawn, i % 2 ? c : paints.gilt, x + a * 1.25 * s, f + (0.2 + q * 0.7) * s, z + b * 1.25 * s, 0, 0.6 * s, 0, 0.13 * s, 0.28, f, q * 0.05, x, z));
    k.later(hit, () => {
      const mid: V3 = [x, f + 0.6 * s, z]; one(k, flash, c, mid, 2.1 * s, 0.34, f, 0, 0.75); one(k, star, c, [x, f + 1.0 * s, z], 1.7 * s, 0.42, f, 0.03);
      k.d.add(D.shock, c, x, f, z, 0.4 * s, 1.9 * s, 0.55, 0, 0, 1, 0.35, 0.85);
      // Two strands of fire wind up round it.
      for (let i = 0; i < 20; i++) { const n = i >> 1, a = (i % 2) * Math.PI - n * 0.42, r = (0.66 - n * 0.016) * s; k.p.add(helix, i % 2 ? paints.fire : c, x + Math.cos(a) * r, f + (0.2 + n * 0.1) * s, z + Math.sin(a) * r, 0, 2.6 * s, 0, (0.5 - n * 0.012) * s, 0.5, f, n * 0.03, x, z); }
      ringOf(k, flake, c, 14, [x, f + 1.0 * s, z], 0.25 * s, 2.7 * s, 3.4 * s, 0.22 * s, 1.35, f, 0.06); ringOf(k, streak, paints.gilt, 8, mid, 0.3 * s, 2.0 * s, 6.0 * s, 0.2 * s, 0.4, f);
      ringOf(k, skirt, paints.dust, 10, [x, f + 0.1 * s, z], 0.5 * s, 2.7 * s, 0.3 * s, 0.5 * s, 0.65, f); ringOf(k, stay, c, 14, [x, f + 0.8 * s, z], 0.5 * s, 0.8 * s, 1.3 * s, 0.12 * s, 1.9, f, 0.12);
    });
  },
  // The guild's ring draws itself on the ground and three lights rise from its caves.
  guild(k, at, _o, s, f, own) {
    const c = own ?? paints.gilt, [x, , z] = at; k.d.add(D.seal, c, x, f, z, 1.2 * s, 1.25 * s, 1.25, 0, 0, 1, 0.08, 0.8);
    [paints.ruby, paints.honey, paints.violet].forEach((q, i) => { const a = 1.5708 + i * 2.0944, X = x + Math.cos(a) * 0.5 * s, Z = z - Math.sin(a) * 0.5 * s, w = 0.36 + i * 0.07; k.p.add(flame, q, X, f + 0.3 * s, Z, 0, 0.5 * s, 0, 0.62 * s, 0.5, f, w); k.p.add(streak, q, X, f + 0.2 * s, Z, 0, 5.5 * s, 0, 0.2 * s, 0.42, f, w); for (let n = 0; n < 3; n++) k.p.add(ember, q, X, f + 0.25 * s, Z, k.dice.between(-0.6, 0.6), 1.3 * s, k.dice.between(-0.4, 0.4), 0.12 * s, 0.75, f, w + n * 0.04); });
    one(k, star, c, [x, f + 0.45 * s, z], 0.95 * s, 0.4, f, 0.5);
  },
  // Breath along a line: a white-hot root, tongues that open and curl up, soot over it, a scorched glow where it hits.
  fire(k, at, o, s, _f, own) {
    const c = own ?? paints.fire, to = o.to ?? [at[0] + 2.4 * s, at[1] - 0.4 * s, at[2] + 0.3 * s], d: V3 = [to[0] - at[0], to[1] - at[1], to[2] - at[2]], far = Math.hypot(...d) || 1, u = d.map((v) => v / far) as V3, g = k.floor(to[0], to[2], to[1]), speed = far / 0.27;
    one(k, flash, c, at, 0.7 * s, 0.2, -99); for (let i = 0; i < 6; i++) k.p.add(drawn, c, at[0] + k.dice.between(-0.4, 0.4) * s, at[1] + k.dice.between(-0.2, 0.2) * s, at[2] + k.dice.between(-0.4, 0.4) * s, 0, 0, 0, 0.11 * s, 0.1, -99, 0, at[0], at[2]);
    k.flow(0.08, 0.46, 1 / 75, (t) => {
      const b = k.dice, w = 0.17 * speed * 0.5, v = speed * b.between(0.9, 1.12), power = Math.min(1, t * 6, (1 - t) * 3 + 0.4);
      k.p.add(breath, c, at[0], at[1], at[2], u[0] * v + b.between(-w, w), u[1] * v + b.between(-w, w) * 0.7, u[2] * v + b.between(-w, w), (0.52 + b.next() * 0.22) * s * power, 0.33 + b.next() * 0.09, g);
      if (b.next() < 0.22) k.p.add(ember, c, at[0] + u[0] * 0.3, at[1] + u[1] * 0.3, at[2] + u[2] * 0.3, u[0] * v * 0.8 + b.between(-1.4, 1.4), u[1] * v * 0.8 + b.between(0, 1.6), u[2] * v * 0.8 + b.between(-1.4, 1.4), 0.12 * s, 0.75, g);
      if (t > 0.4 && b.next() < 0.2) k.p.add(soot, paints.soot, at[0] + d[0] * b.between(0.5, 1), at[1] + d[1] * 0.8 + 0.25 * s, at[2] + d[2] * b.between(0.5, 1), u[0], 0.9, u[2], 0.42 * s, 0.6, g);
    });
    k.later(0.3, () => { k.d.add(D.crack, c, to[0], g, to[2], 0.85 * s, 0.95 * s, 1.0, 0, 2, 1, 0.35, 0.95); k.d.add(D.pool, c, to[0], g, to[2], 0.8 * s, 1.4 * s, 0.85, 0, 0, 0.75, 0.6, 0.8); ringOf(k, flame, c, 8, [to[0], g + 0.2 * s, to[2]], 0.28 * s, 1.5 * s, 0.8 * s, 0.6 * s, 0.46, g); ringOf(k, ember, c, 7, [to[0], g + 0.2 * s, to[2]], 0.2 * s, 1.4 * s, 2.0 * s, 0.12 * s, 1.1, g); });
  },
  // Chosen: a ring closes in, once, and stays quiet.
  ring(k, at, _o, s, f, own) { const c = own ?? paints.gilt; k.d.add(D.focus, c, at[0], f, at[2], 1.5 * s, 1.0 * s, 0.7, 0, 0, 1, 0.08, 0.6); ringOf(k, stay, c, 5, [at[0], f + 0.08 * s, at[2]], 0.85 * s, 0.05 * s, 0.7 * s, 0.1 * s, 0.75, f, 0.12); },
  // The end of the game: the great seal, three rockets in the colours of the caves, coins, and petals that take their time.
  win(k, at, o, s, f, own) {
    const c = own ?? paints.gilt, [x, , z] = at, caves = [paints.ruby, paints.honey, paints.violet]; k.d.add(D.seal, c, x, f, z, 1.7 * s, 1.85 * s, 1.7, 0, 0, 1, 0.08, 0.8);
    k.later(0.12, () => { throwOut(k, 'coin', paints.coin, o.n ?? 10, [x, f + 0.25 * s, z], 1.7 * s, 6.2 * s, 0.17 * s, 1.6, f, 0.9); one(k, flash, c, [x, f + 0.5 * s, z], 1.7 * s, 0.26, f, 0, 0.7); k.d.add(D.shock, c, x, f, z, 0.4 * s, 2.1 * s, 0.55, 0, 0, 1, 0.35, 0.8); ringOf(k, skirt, paints.dust, 9, [x, f + 0.1 * s, z], 0.5 * s, 2.6 * s, 0.3 * s, 0.5 * s, 0.6, f); });
    caves.forEach((q, i) => {
      const to: V3 = [x + (i - 1) * 1.7 * s, f + (2.0 + (i % 2) * 0.65) * s, z - 0.1], wait = 0.1 + i * 0.13, last = 0.34; k.r.add(q, x, f + 0.2, z, ...to, 0.35 * s, last, wait, 0.24 * s, 0.6);
      k.later(wait + last, () => { one(k, flash, q, to, 1.3 * s, 0.32, -99); one(k, star, q, to, 1.25 * s, 0.42, -99); spokes(k, 10, (a, b) => k.p.add(streak, q, to[0] + a * 0.12, to[1] + b * 0.12, to[2], a * 5.0 * s, b * 5.0 * s, 0, 0.19 * s, 0.42, -99));
        spokes(k, 13, (a, b, n, w) => k.p.add(n % 3 ? petal : flake, n % 4 === 3 ? paints.gilt : q, to[0] + a * 0.15, to[1] + b * 0.15, to[2], a * (2.2 + w) * s, (b * 1.9 + 0.9) * s, k.dice.between(-0.8, 1.6) * s, (0.17 + w * 0.06) * s, 1.7 + w * 0.7, f)); });
    });
  },
};
/** Reduce Motion: the same news told by light alone. */
export const quiet: Record<Burst, Ramp> = { dust: paints.dust, step: paints.dust, rubble: paints.honey, landing: paints.fire, spark: paints.gilt, egg: paints.shell, coin: paints.gilt, meat: paints.ruby, gold: paints.honey, crystal: paints.violet, milk: paints.milk, tuck: paints.teal, grown: paints.gilt, guild: paints.gilt, fire: paints.fire, ring: paints.gilt, win: paints.gilt };
export const big: Partial<Record<Burst, number>> = { landing: 1.5, grown: 1.8, win: 2.4, rubble: 1.4, guild: 1.5, step: 0.3, ring: 1.2, fire: 1.1 };
export const softly: Look = { ...flash, a: 0.5, add: 0.4, glow: 0.4, soft: 1, from: 1, to: 1, hold: 1, fade: 0.25 };
