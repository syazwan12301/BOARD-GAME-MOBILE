import { track } from './ladder.ts';
import { rest, type Act, type Pose } from './pose.ts';

/** Eek: where `fright` ends and `mount` starts. Small and round, leaning away, ready to jump. */
const eek = (): Pose => ({
  ...rest(), drop: 0.62, pitch: 0.1, arch: 0.5, stretch: -0.27, squash: 0.02,
  legs: [{ swing: 0.42, lift: 0, splay: 0.12 }, { swing: 0.3, lift: 0, splay: 0.16 }, { swing: 0.3, lift: 0, splay: 0.14 }, { swing: 0.42, lift: 0, splay: 0.1 }],
  headYaw: 0.42, headPitch: 0.02, headTilt: 0.16, tailLift: 0.1, tailCurl: -0.5, ears: -1, eyes: -0.7,
});
/** The snake wakes: every leg goes stiff, ears flat, tail bolt upright, and the kitten shrinks back from it. */
export function fright(): Act {
  const end = eek();
  return { time: 0.34, at: (k) => {
    const p = rest(), back = track(k, [0.32, 0], [0.8, 1.08], [1, 1]);
    p.squash = track(k, [0, 0], [0.16, 0.16], [0.36, 0.12], [1, end.squash]);
    p.stretch = track(k, [0, 0], [0.16, -0.12], [0.36, -0.1], [0.8, -0.23], [1, end.stretch]);
    p.arch = track(k, [0, 0], [0.18, 0.55], [0.4, 0.6], [1, end.arch]);
    p.drop = end.drop * back; p.pitch = end.pitch * back;
    p.legs.forEach((l, i) => {
      const q = end.legs[i], own = track(k, [0.3 + i * 0.05, 0], [0.84 + i * 0.05, 1]);
      l.swing = q.swing * own; l.splay = track(k, [0, 0], [0.16, 0.2], [0.4, 0.2], [1, q.splay]);
      l.lift = i < 2 ? track(k, [0.3 + i * 0.12, 0], [0.5 + i * 0.12, 0.4], [0.74 + i * 0.12, 0]) : 0;
    });
    p.headPitch = track(k, [0, 0], [0.18, 0.28], [0.42, 0.24], [1, end.headPitch]);
    p.headYaw = track(k, [0.4, 0], [1, end.headYaw]); p.headTilt = track(k, [0.4, 0], [1, end.headTilt]);
    p.ears = track(k, [0.02, 0], [0.2, -1]);
    p.eyes = track(k, [0, 0], [0.14, -1], [0.6, -1], [1, end.eyes]);
    p.tailLift = track(k, [0.04, 0], [0.3, 0.5], [0.6, 0.45], [1, end.tailLift]);
    p.tailCurl = track(k, [0.04, 0], [0.3, -1], [0.6, -0.9], [1, end.tailCurl]);
    return { go: 0, up: track(k, [0, 0], [0.16, 0.035], [0.34, 0]), pose: p };
  } };
}

/** How the kitten sits on the snake. `lean` -1 forward .. 1 back, `paws` 0 holding on .. 1 flung out to the sides, where they show from above. */
function seated(lean: number, paws: number): Pose {
  const p = rest(), up = (k: number) => Math.min(1, Math.max(0, k));
  p.sit = 1; p.pitch = 0.3 * lean; p.headPitch = 0.06 - 0.2 * lean; p.arch = 0.14 - 0.12 * lean; p.tailLift = -0.35 - 0.15 * lean;
  // One paw lets go a little before the other.
  const a = up(paws * 1.25), b = up(paws * 1.25 - 0.25);
  p.legs[0] = { swing: 0.5 + 0.3 * a, lift: 0.1 - 0.1 * a, splay: 0.1 + 2.05 * a };
  p.legs[1] = { swing: 0.42 + 0.25 * b, lift: 0.14 - 0.1 * b, splay: 0.1 + 1.8 * b };
  p.legs[2] = { swing: 1.1 + 0.06 * lean, lift: 0.05, splay: 0.62 }; p.legs[3] = { swing: 1.02 + 0.1 * lean, lift: 0.1, splay: 0.7 };
  return p;
}
const START = { lean: -0.25, ears: -0.7, eyes: 0.5, tail: 0.05 }, STOP = { lean: -0.75, ears: 0.1, eyes: 0, joy: 1, tail: 0 };
function atStart(): Pose { const p = seated(START.lean, 0); p.ears = START.ears; p.eyes = START.eyes; p.tailCurl = START.tail; return p; }
function atEnd(): Pose { const p = seated(STOP.lean, 0); p.ears = STOP.ears; p.eyes = STOP.eyes; p.joy = STOP.joy; p.tailCurl = STOP.tail; return p; }

type Plain = Exclude<keyof Pose, 'legs'>;
/** From `a` to `b`, each number in its own time: `when` gives the start and end for those that lead or trail. */
function shift(a: Pose, b: Pose, k: number, when: Partial<Record<Plain, readonly [number, number]>>, legs: readonly (readonly [number, number])[]): Pose {
  const p = rest(), go = (x: number, y: number, [s, e]: readonly [number, number]) => track(k, [s, x], [e, y]);
  for (const n of Object.keys(a) as (keyof Pose)[]) if (n !== 'legs') p[n] = go(a[n], b[n], when[n] ?? [0, 1]);
  p.legs.forEach((l, i) => { const q = a.legs[i], r = b.legs[i]; l.swing = go(q.swing, r.swing, legs[i]); l.lift = go(q.lift, r.lift, legs[i]); l.splay = go(q.splay, r.splay, legs[i]); });
  return p;
}

/** A hop on to the snake's neck, back legs coming through to the front, landing on its rump. */
export function mount(): Act {
  const a = eek(), b = atStart();
  return { time: 0.16, at: (k) => {
    const p = shift(a, b, k, { sit: [0.25, 0.9], ears: [0.3, 1], tailLift: [0.35, 1], headPitch: [0.2, 1] }, [[0.1, 0.9], [0.2, 1], [0.15, 0.85], [0.1, 0.9]]);
    p.stretch += track(k, [0, 0], [0.3, 0.2], [0.7, 0.1], [0.9, -0.05], [1, 0]); p.squash += track(k, [0.5, 0], [0.86, -0.1], [1, 0]);
    p.legs.forEach((l, i) => { l.lift += track(k, [0, 0], [0.45, i < 2 ? 0.35 : 0.5], [0.9, 0]); });
    return { go: track(k, [0, 0], [0.5, 0.52], [0.94, 1]), up: track(k, [0, 0], [0.45, 0.12], [0.9, 0]), pose: p };
  } };
}

/** How far into a slide the speed has built up, and where it starts to fade; the speeds at each end against the fastest. */
const FAST = 0.32, FADE = 0.64, FIRST = 0.18, FINAL = 0.3;
/** The way covered while the speed eases from `a` to `b` over `w`, `t` of the way through. */
const eased = (a: number, b: number, w: number, t: number) => w * (a * t + (b - a) * (t ** 3 - t ** 4 / 2));
const gone = (k: number) => k < FAST ? eased(FIRST, 1, FAST, k / FAST) : k < FADE ? eased(FIRST, 1, FAST, 1) + k - FAST : eased(FIRST, 1, FAST, 1) + FADE - FAST + eased(1, FINAL, 1 - FADE, (k - FADE) / (1 - FADE));
const WHOLE = gone(1);

/** Down a snake `long` squares from head to tail. `curve` is how it bends here, radians a square, + towards the kitten's +x. */
export function slide(long: number): { time: number; go: (k: number) => number; pose: (k: number, curve: number) => Pose } {
  const brave = Math.min(1, 0.45 + long * 0.14); // on a short one the paws hardly leave the snake
  return {
    time: Math.min(1.7, 0.45 + 0.15 * long),
    go: (k) => gone(Math.min(1, Math.max(0, k))) / WHOLE,
    pose: (k, curve) => {
      const p = seated(track(k, [0, START.lean], [0.26, 1], [0.6, 0.85], [0.88, -1], [1, STOP.lean]), brave * track(k, [0.12, 0], [0.38, 1], [0.66, 0.95], [0.88, 0]));
      const c = Math.tanh(curve * 0.7) * track(k, [0, 0], [0.14, 1], [0.86, 1], [1, 0]);
      p.roll += 0.34 * c; p.bend += 0.3 * c; p.headYaw += 0.62 * c; p.headTilt += 0.16 * c; p.tailSway -= 0.7 * c;
      p.legs[0].splay += 0.2 * Math.max(0, -c); p.legs[1].splay += 0.2 * Math.max(0, c); // the outer paw reaches out for balance
      p.ears = track(k, [0, START.ears], [0.3, -0.85], [0.62, -0.5], [1, STOP.ears]);
      p.eyes = track(k, [0, START.eyes], [0.2, -0.5], [0.42, 0]);
      p.joy = track(k, [0.34, 0], [0.42, STOP.joy]);
      p.tailCurl = track(k, [0, START.tail], [0.35, -0.5], [0.65, -0.4], [1, STOP.tail]);
      return p;
    },
  };
}

/** Off the tail and on to all fours, then one shake that runs from the nose to the tail. */
export function dismount(): Act {
  const a = atEnd(), b = rest();
  return { time: 0.35, at: (k) => {
    const p = shift(a, b, k, { sit: [0, 0.34], pitch: [0, 0.36], arch: [0, 0.5], headPitch: [0, 0.4], tailLift: [0.1, 0.7], ears: [0.3, 0.9], joy: [0.36, 0.48] }, [[0, 0.3], [0.04, 0.36], [0.04, 0.36], [0, 0.42]]);
    p.pitch += track(k, [0, 0], [0.2, -0.16], [0.42, 0.03], [0.6, 0]); p.roll = track(k, [0, 0], [0.2, 0.2], [0.44, -0.05], [0.62, 0]);
    p.drop = track(k, [0.12, 0], [0.42, 0.34], [0.72, 0.04], [1, 0]);
    p.stretch = track(k, [0, 0], [0.18, 0.14], [0.42, -0.1], [0.72, 0.02], [1, 0]);
    p.legs[2].lift += track(k, [0, 0], [0.18, 0.5], [0.36, 0]); p.legs[3].lift += track(k, [0, 0], [0.22, 0.6], [0.42, 0]);
    const shake = (from: number, size: number) => track(k, [from, 0], [from + 0.11, size], [from + 0.26, -size * 0.8], [from + 0.4, size * 0.25], [from + 0.5, 0]);
    p.headTilt = shake(0.34, 0.42); p.headYaw = shake(0.36, 0.5); p.bend = shake(0.41, -0.16); p.roll += shake(0.42, 0.1); p.tailSway = shake(0.49, -0.6);
    p.ears += track(k, [0.36, 0], [0.5, -0.5], [0.72, -0.3], [0.95, 0]); p.eyes = track(k, [0.24, 0], [0.36, 1], [0.68, 1], [0.9, 0]);
    return { go: track(k, [0, 0], [0.18, 0.55], [0.42, 1]), up: track(k, [0, 0], [0.18, 0.07], [0.38, 0]), pose: p };
  } };
}
