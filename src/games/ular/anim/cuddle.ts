/** Kittens on one square lie in a heap. The second washes the first, the third is jealous, and the fourth makes it up to the third. */
import { track } from './ladder.ts';
import { rest, type Act, type Pose } from './pose.ts';

type Key = readonly [at: number, v: number];
/** Where each lies, counted from the bottom: aside and towards you in squares, height and heading. */
export const heap: readonly { x: number; z: number; y: number; yaw: number }[] = [
  { x: -0.09, z: 0.3, y: 0, yaw: -0.12 }, { x: 0.1, z: 0.02, y: 0.3, yaw: -0.3 }, { x: -0.1, z: -0.22, y: 0.6, yaw: 0.3 }, { x: 0.1, z: -0.44, y: 0.9, yaw: -0.28 },
];
/** How big they are when `many` share. */
export const heapSize = (many: number) => (many > 3 ? 1.15 : many > 2 ? 1.22 : 1.35);

/** How number `k` from the bottom lies when nothing is going on. `perked` when it is their turn: ears and head up. */
export function lying(k: number, perked = false): Pose {
  const p = rest(), s = k % 2 ? -1 : 1, [a, b, c, d] = p.legs; p.drop = 1; p.tailLift = -1.25; p.tailSway = 1.3 * s; p.tailCurl = 0.4;
  if (k === 0) { a.swing = 0.7; b.swing = 0.5; p.headTilt = -0.08; p.headPitch = 0.05; }
  else { // draped over the one below, a paw round each shoulder
    a.swing = b.swing = 1.15; a.splay = b.splay = 0.34; c.splay = d.splay = 0.3; p.pitch = -0.1; p.bend = 0.12 * s; p.headTilt = 0.1 * s; p.headPitch = k === 2 ? -0.16 : -0.06;
  }
  if (k === 2) { p.ears = -0.75; p.eyes = 0.3; p.tailLift = -0.5; }
  if (perked) { p.ears = 1; p.eyes = -0.2; p.headPitch += 0.2; p.tailLift += 0.5; }
  return p;
}

const LICK = 0.4; // seconds for one stroke of the tongue
/** One stretch of `n` licks from `t0` on: how far the head dips and comes up again, and how far the tongue is out. */
const strokes = (t: number, t0: number, n: number) => {
  const u = (t - t0) / LICK, i = Math.floor(u), f = u - i; if (i < 0 || i >= n) return { nod: 0, tongue: 0 };
  return { nod: track(f, [0, 0], [0.3, -0.2], [0.8, 0.16], [1, 0]), tongue: track(f, [0.12, 0], [0.34, 1], [0.7, 1], [0.86, 0]) };
};
export type Wash = { time: number; acts: Act[]; tongue: (k: number, t: number) => number; hearts: { from: number; t: number }[] };

/** One washing, for the whole heap, lying as `held`. It starts and ends there. */
export function wash(held: Pose[]): Wash {
  const many = held.length, time = many > 3 ? 5.2 : many > 2 ? 4.2 : 3.1, FIRST = 0.55, SECOND = 2.75;
  const on = (p: Pose, t: number, key: Exclude<keyof Pose, 'legs'>, ...keys: Key[]) => { p[key] += track(t, [0, 0], ...keys, [time, 0]); };
  const washing = (p: Pose, t: number, t0: number, n: number, s: number) => {
    const end = t0 + n * LICK, { nod } = strokes(t, t0, n); p.headPitch += nod;
    on(p, t, 'headPitch', [t0 - 0.3, 0], [t0, -0.08], [end, -0.08], [end + 0.35, -0.06], [end + 0.8, 0]);
    on(p, t, 'headTilt', [t0 - 0.3, 0], [t0, 0.1 * s], [end, 0.1 * s], [end + 0.35, 0.3 * s], [end + 0.8, 0]); // then it lays its cheek down
    on(p, t, 'headYaw', [t0 - 0.3, 0], [t0, 0.22 * s], [(t0 + end) / 2, 0.02 * s], [end, 0.2 * s], [end + 0.8, 0]);
    p.joy = Math.max(p.joy, track(t, [t0 - 0.1, 0], [t0 + 0.1, 1], [end + 0.55, 1], [end + 0.75, 0])); p.ears += track(t, [t0 - 0.3, 0], [t0, -0.25], [end, -0.25], [end + 0.8, 0]);
  };
  const washed = (p: Pose, t: number, t0: number, n: number, s: number) => {
    const end = t0 + n * LICK, { nod } = strokes(t - 0.05, t0, n); // it gives a little with every stroke
    p.headPitch += nod * 0.4; p.headTilt += nod * 0.3 * s;
    on(p, t, 'headPitch', [t0 - 0.1, 0], [t0 + 0.25, 0.14], [end + 0.3, 0.16], [end + 0.9, 0]); on(p, t, 'headTilt', [t0 - 0.1, 0], [t0 + 0.25, 0.2 * s], [end + 0.3, 0.24 * s], [end + 0.9, 0]);
    p.joy = track(t, [t0, 0], [t0 + 0.2, 1], [end + 0.6, 1], [end + 0.8, 0]); on(p, t, 'tailCurl', [t0, 0], [end, 0.5], [end + 0.9, 0]);
  };
  return {
    time, tongue: (k, t) => (k === 1 ? strokes(t, FIRST, 4).tongue : k === 3 ? strokes(t, SECOND, 3).tongue : 0),
    hearts: [{ from: 1, t: FIRST + 4 * LICK }, ...(many > 3 ? [{ from: 3, t: SECOND + 3 * LICK }] : [])],
    acts: held.map((base, k) => ({ time, at: (q) => {
      const t = Math.min(1, q) * time, p: Pose = { ...base, legs: base.legs.map((l) => ({ ...l })) as Pose['legs'] };
      if (k === 0) washed(p, t, FIRST, 4, 1);
      if (k === 1) washing(p, t, FIRST, 4, -1);
      if (k === 2) { // glares down, leans round for a better look, lashes its tail, turns its nose up, and has to look again
        const off = many > 3 ? SECOND - 0.3 : 3.1;
        on(p, t, 'headPitch', [0.5, 0], [0.9, -0.24], [1.7, -0.24], [2.1, 0.3], [off - 0.25, 0.3], [off + 0.2, 0]);
        on(p, t, 'headYaw', [0.5, 0], [0.9, -0.4], [1.3, 0.25], [1.7, 0.1], [2.1, 0.75], [off - 0.25, 0.75], [off + 0.2, 0]);
        on(p, t, 'headTilt', [0.5, 0], [0.9, -0.25], [1.3, 0.25], [1.7, 0], [off, 0]); on(p, t, 'ears', [0.5, 0], [0.8, -0.25], [off, -0.25], [off + 0.3, 0]);
        on(p, t, 'tailSway', [0.7, 0], [0.95, 0.7], [1.25, -0.6], [1.55, 0.5], [1.85, 0]); on(p, t, 'eyes', [1.8, 0], [2.0, 0.7], [off - 0.15, 0.7], [off + 0.1, 0]);
        if (many > 3) { washed(p, t, SECOND, 3, -1); on(p, t, 'ears', [SECOND, 0], [SECOND + 0.5, 0.75], [time - 0.5, 0.75]); on(p, t, 'eyes', [SECOND, 0], [SECOND + 0.3, -0.3], [time - 0.5, -0.3]); }
      }
      if (k === 3) washing(p, t, SECOND, 3, 1);
      return { go: 0, up: 0, pose: p };
    } })),
  };
}
/** No, no: a shake of the head without getting up. */
export const refuse = (base: Pose): Act => ({ time: 0.66, at: (k) => {
  const p: Pose = { ...base, legs: base.legs.map((l) => ({ ...l })) as Pose['legs'] };
  p.headYaw += track(k, [0, 0], [0.2, 0.55], [0.45, -0.5], [0.7, 0.3], [1, 0]); p.ears += track(k, [0, 0], [0.25, -0.7], [0.7, -0.7], [1, 0]); return { go: 0, up: 0, pose: p };
} });
