import { rest, type Act, type Pose } from './pose.ts';

/** A smooth curve through `keys` of [time, value], never past the values on either side; level before the first and after the last. */
export function track(k: number, ...keys: readonly (readonly [at: number, v: number])[]): number {
  const n = keys.length - 1;
  if (k <= keys[0][0]) return keys[0][1];
  if (k >= keys[n][0]) return keys[n][1];
  let i = 0; while (k > keys[i + 1][0]) i++;
  const slope = (j: number) => (keys[j + 1][1] - keys[j][1]) / (keys[j + 1][0] - keys[j][0]);
  const lean = (j: number) => { if (j === 0 || j === n) return 0; const a = slope(j - 1), b = slope(j); return a * b <= 0 ? 0 : (2 * a * b) / (a + b); };
  const [a, p] = keys[i], [b, q] = keys[i + 1], w = b - a, t = (k - a) / w, t2 = t * t, t3 = t2 * t;
  return p * (2 * t3 - 3 * t2 + 1) + lean(i) * w * (t3 - 2 * t2 + t) + q * (3 * t2 - 2 * t3) + lean(i + 1) * w * (t3 - t2);
}

/** Spotted it: crouched on soft legs, chin up, eager to go. `notice` ends here and `climb` starts here. */
const EAGER = { drop: 0.3, pitch: 0.06, stretch: -0.05, headPitch: 0.34, headTilt: 0.06, tailLift: 0.2, tailSway: 0.12, ears: 1, eyes: -0.5 };

/** Sees the ladder: a small start, head and ears up, one paw off the floor, then down ready to spring. */
export function notice(): Act {
  return { time: 0.24, at: (k) => {
    const p = rest();
    p.drop = track(k, [0, 0], [0.25, 0.12], [0.58, 0], [1, EAGER.drop]);
    p.pitch = track(k, [0, 0], [0.2, -0.04], [0.6, 0.26], [1, EAGER.pitch]);
    p.stretch = track(k, [0, 0], [0.6, 0.08], [1, EAGER.stretch]);
    p.headPitch = track(k, [0, 0], [0.18, -0.1], [0.66, 0.5], [1, EAGER.headPitch]);
    p.headTilt = track(k, [0, 0], [0.3, 0], [0.75, 0.2], [1, EAGER.headTilt]);
    p.ears = track(k, [0, 0], [0.15, -0.2], [0.55, EAGER.ears]);
    p.tailLift = track(k, [0, 0], [0.3, -0.15], [0.85, 0.35], [1, EAGER.tailLift]);
    p.tailSway = track(k, [0, 0], [0.25, 0], [1, EAGER.tailSway]);
    p.eyes = track(k, [0, 0], [0.5, EAGER.eyes]);
    p.legs[0].lift = track(k, [0, 0], [0.25, 0], [0.65, 0.55], [1, 0]);
    p.legs[0].swing = track(k, [0, 0], [0.25, 0], [0.65, 0.4], [1, 0]);
    return { go: 0, up: 0, pose: p };
  } };
}

/** One leg through its round of two steps: the first half reaches through the air, the second pulls. */
function paw(leg: Pose['legs'][number], turn: number, ahead: number, behind: number, high: number, wide: number, k: number) {
  const u = turn - Math.floor(turn);
  leg.swing = track(u, [0, -behind], [0.44, ahead], [0.5, ahead * 0.94], [1, -behind]) * k;
  leg.lift = track(u, [0, 0], [0.2, high], [0.5, 0]) * k;
  leg.splay = track(u, [0, 0.1], [0.28, wide], [0.5, wide * 0.6], [1, 0.1]) * k;
}

const TAU = Math.PI * 2;
/** Up a ladder of `long` squares, hand over hand, and one proud step on to the square at its top. `rungs`: when a paw takes hold. */
export function climb(long: number): { act: Act; rungs: number[] } {
  const steps = Math.min(11, Math.max(3, Math.round(long / 0.56))), stride = Math.min(0.128, 0.092 + 0.009 * long), land = 0.18;
  const time = steps * stride + land, top = (steps * stride) / time, last = 1 - Math.min(0.1, 0.3 / long);
  const act: Act = { time, at: (k) => {
    const s = Math.min(steps, (k / top) * steps), e = Math.max(0, (k - top) / (1 - top)), p = rest();
    const on = track(s, [0, 0], [0.8, 1]) * track(e, [0, 1], [0.45, 0]); // how much of it is climbing
    const side = (late: number) => Math.cos((s - late) * Math.PI) * on; // + while the +x front paw reaches
    const pull = (late: number) => (1 - Math.cos((s - late) * TAU)) * 0.5 * on; // strongest between two rungs
    // The +x front paw goes with the -x back paw; the back ones a little later.
    paw(p.legs[0], s / 2, 1.25, 0.7, 0.75, 0.8, on); paw(p.legs[1], (s + 1) / 2, 1.25, 0.7, 0.75, 0.8, on);
    paw(p.legs[3], (s - 0.18) / 2, 0.8, 0.9, 0.6, 0.4, on); paw(p.legs[2], (s + 0.82) / 2, 0.8, 0.9, 0.6, 0.4, on);
    const arc = Math.sin((s - 0.5) * Math.PI) * on; // from one side to the other as each paw reaches past
    p.drop = EAGER.drop * track(s, [0, 1], [1, 0]) * (1 - e) + 0.5 * on - 0.14 * pull(0);
    p.pitch = EAGER.pitch * track(s, [0, 1], [1, 0]) * (1 - e) + 0.1 * on + track(e, [0, 0], [0.42, 0.24], [0.75, -0.03], [1, 0]);
    p.stretch = EAGER.stretch * track(s, [0, 1], [1, 0]) * (1 - e) + 0.12 * on - 0.13 * pull(0.25) + track(e, [0, 0], [0.3, 0.06], [0.68, -0.07], [1, 0]);
    p.squash = track(e, [0, 0], [0.35, 0.05], [0.68, -0.08], [1, 0]);
    p.arch = 0.2 * pull(0.3) - 0.06 * on;
    p.roll = -0.2 * side(0); p.bend = -0.26 * side(0.12);
    p.headYaw = 0.2 * side(0.3) + 0.04 * arc; p.headTilt = EAGER.headTilt * (1 - Math.min(1, s)) * (1 - e) + 0.1 * side(0.4);
    p.headPitch = 0.24 * track(s, [0, EAGER.headPitch / 0.24], [1, 1]) * track(e, [0, 1], [0.5, 1.25], [1, 0]) - 0.08 * pull(0.35);
    p.tailSway = EAGER.tailSway * track(s, [0, 1], [1, 0]) + 0.6 * side(0.45);
    p.tailLift = track(s, [0, EAGER.tailLift], [1.2, -0.3]) * track(e, [0, 1], [0.5, 0]) + track(e, [0, 0], [0.62, 0.3], [1, 0]);
    p.tailCurl = track(s, [0, 0], [1, -0.25]) * track(e, [0, 1], [0.7, 0]);
    p.ears = track(s, [0, EAGER.ears], [1, 0.55]) * track(e, [0, 1], [0.45, 1.5], [1, 0]);
    p.eyes = EAGER.eyes * track(s, [0, 1], [1, 0]);
    p.joy = track(e, [0.1, 0], [0.36, 1], [0.76, 1], [1, 0]);
    // The proud step: front paws up high, one after the other, then the rest of the kitten.
    p.legs[0].lift += track(e, [0, 0], [0.3, 0.8], [0.62, 0]); p.legs[0].swing += track(e, [0, 0], [0.34, 0.7], [0.64, 0.1], [1, 0]);
    p.legs[1].lift += track(e, [0.06, 0], [0.4, 0.6], [0.72, 0]); p.legs[1].swing += track(e, [0.06, 0], [0.42, 0.5], [0.74, 0.08], [1, 0]);
    for (const i of [2, 3]) { p.legs[i].swing += track(e, [0, 0], [0.34, -0.5], [0.7, 0.12], [1, 0]); p.legs[i].lift += track(e, [0.3, 0], [0.52, 0.4], [0.74, 0]); }
    // Every pull is a small surge, and the first one starts from nothing.
    const surge = s - (0.1 * Math.sin(s * TAU)) * Math.min(1, s), begin = surge / steps;
    const go = last * (begin - (Math.sin(Math.min(1, s / 2) * Math.PI) * 0.35) / steps);
    return { go: e > 0 ? last + (1 - last) * track(e, [0, 0], [0.34, 0.5], [0.68, 1]) : go, up: 0.018 * pull(0) + track(e, [0, 0], [0.34, 0.11], [0.66, 0]), pose: p };
  } };
  return { act, rungs: Array.from({ length: steps }, (_, i) => ((i + 1) / steps) * top) };
}
