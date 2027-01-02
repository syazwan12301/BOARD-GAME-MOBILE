/**
 * How a kitten holds itself. All zeros is standing at ease on four straight legs, tail up, looking ahead.
 * Angles are radians. The kitten faces +z, +x is its left side as it looks at you, y is up.
 */
export type Pose = {
  drop: number; // 0..1: belly sinks towards the floor, the legs fold under it and the paws stay put
  sit: number; // 0..1: rump on the floor, back sloping up, front legs straight
  pitch: number; // whole body about the hips' middle: + lifts the chest
  roll: number; // whole body to its own side
  arch: number; // spine: + rounds the back up, - lets it sag
  bend: number; // spine seen from above: + turns the chest towards +x
  stretch: number; // added to length along the spine and taken from thickness: -0.3..0.3
  squash: number; // added to height and taken from width: -0.3..0.3
  legs: [Leg, Leg, Leg, Leg]; // front +x, front -x, back +x, back -x
  headYaw: number; headPitch: number; headTilt: number; // + towards +x, + chin up, + ear down to +x
  tailSway: number; tailLift: number; tailCurl: number; // whole tail sideways; + up and back to front; + tip curls over more
  ears: number; // -1 flat back, 0 at ease, 1 pricked forward
  eyes: number; // 1 shut, 0 open, below 0 opens wider
  joy: number; // 0..1: the eyes become happy arcs
};
/** `swing` turns the leg at the shoulder or hip, + forwards. `lift` 0..1 folds it and picks the paw up. `splay` moves it outwards. */
export type Leg = { swing: number; lift: number; splay: number };

export const rest = (): Pose => ({
  drop: 0, sit: 0, pitch: 0, roll: 0, arch: 0, bend: 0, stretch: 0, squash: 0,
  legs: [0, 1, 2, 3].map(() => ({ swing: 0, lift: 0, splay: 0 })) as Pose['legs'],
  headYaw: 0, headPitch: 0, headTilt: 0, tailSway: 0, tailLift: 0, tailCurl: 0, ears: 0, eyes: 0, joy: 0,
});
type Plain = Exclude<keyof Pose, 'legs'>;
const plain = Object.keys(rest()).filter((k) => k !== 'legs') as Plain[];
/** Every number of `a` and `b`, `t` of the way from one to the other, written into `out`. */
export function blend(out: Pose, a: Pose, b: Pose, t: number): Pose {
  for (const k of plain) out[k] = a[k] + (b[k] - a[k]) * t;
  out.legs.forEach((l, i) => { const p = a.legs[i], q = b.legs[i]; l.swing = p.swing + (q.swing - p.swing) * t; l.lift = p.lift + (q.lift - p.lift) * t; l.splay = p.splay + (q.splay - p.splay) * t; });
  return out;
}
/** Add `b`, times `k`, on top of `out`. */
export function add(out: Pose, b: Pose, k = 1): Pose {
  for (const n of plain) out[n] += b[n] * k;
  out.legs.forEach((l, i) => { const q = b.legs[i]; l.swing += q.swing * k; l.lift += q.lift * k; l.splay += q.splay * k; });
  return out;
}

/** One moment of a movement. `go` is how far along its path the kitten is, 0..1; `up` how high off it, in squares. */
export type Moment = { go: number; up: number; pose: Pose };
/** A movement: pure, the same answer for the same `k` (0..1). It starts and ends so that the next one can follow on. */
export type Act = { time: number; at: (k: number) => Moment };
