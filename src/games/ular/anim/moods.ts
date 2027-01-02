/** What kittens do when they are not travelling. Every act plays once and ends in a pose that can be held for ever. */
import { blend, rest, type Act, type Pose } from './pose.ts';

// A movement is written as keys, per channel: at so many seconds, this much. Legs go by number: lift0 is the front +x paw.
type Part = 'swing' | 'lift' | 'splay';
type Channel = Exclude<keyof Pose, 'legs'> | `${Part}${0 | 1 | 2 | 3}`;
type Key = [t: number, v: number];
type Score = Partial<Record<Channel, Key[]>>;
type Shape = Partial<Record<Channel, number>>;

const legParts: Part[] = ['swing', 'lift', 'splay'];
const channels = [...Object.keys(rest()).filter((k) => k !== 'legs'), ...[0, 1, 2, 3].flatMap((i) => legParts.map((p) => p + i))] as Channel[];
const isLeg = (c: Channel): c is `${Part}${0 | 1 | 2 | 3}` => /\d$/.test(c);
const get = (p: Pose, c: Channel) => (isLeg(c) ? p.legs[+c.slice(-1)][c.slice(0, -1) as Part] : p[c]);
const put = (p: Pose, c: Channel, v: number) => { if (isLeg(c)) p.legs[+c.slice(-1)][c.slice(0, -1) as Part] = v; else p[c] = v; };
const shape = (s: Shape): Pose => { const p = rest(); for (const c of Object.keys(s) as Channel[]) put(p, c, s[c]!); return p; };
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const ease = (k: number) => k * k * (3 - 2 * k);

/** A smooth curve through the keys: still at every turning point and at both ends, and never past a key. */
function curve(keys: Key[]): (t: number) => number {
  const n = keys.length, rise = keys.slice(1).map(([t, v], i) => (v - keys[i][1]) / (t - keys[i][0]));
  const slope = keys.map((_, i) => (i === 0 || i === n - 1 || rise[i - 1] * rise[i] <= 0 ? 0 : (2 * rise[i - 1] * rise[i]) / (rise[i - 1] + rise[i])));
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    if (t >= keys[n - 1][0]) return keys[n - 1][1];
    const i = keys.findIndex(([at]) => at > t) - 1, [a, p] = keys[i], [b, q] = keys[i + 1], w = b - a, u = (t - a) / w, v = 1 - u;
    return p * v * v * (1 + 2 * u) + q * u * u * (3 - 2 * u) + w * u * v * (slope[i] * v - slope[i + 1] * u);
  };
}
/** From pose `a` to pose `b` by way of the keys. A channel without keys simply goes over, the tail last. */
function play(time: number, a: Pose, b: Pose, score: Score, up: (t: number) => number = () => 0): Act {
  const lines = channels.map((c) => {
    const late = c.startsWith('tail') ? 0.25 : c.startsWith('head') ? 0.12 : 0, keys = score[c] ?? [];
    return curve([[keys.length ? 0 : late * time, get(a, c)], ...keys, [keys.length ? time : (0.75 + late) * time, get(b, c)]]);
  });
  return { time, at: (k) => { const t = clamp(k, 0, 1) * time, pose = rest(); channels.forEach((c, i) => put(pose, c, lines[i](t))); return { go: 0, up: up(t), pose }; } };
}
/** Something small done on top of a pose, which it comes back to. Keys here are added to that pose. */
const onTop = (time: number, base: Pose, score: Score) =>
  play(time, base, base, Object.fromEntries((Object.keys(score) as Channel[]).map((c) => [c, score[c]!.map(([t, v]) => [t, v + get(base, c)])])));

/** Start `act` from whatever pose the kitten is in just now: it joins the act within `over` seconds. */
export function from(pose: Pose, act: Act, over = 0.16): Act {
  const start = blend(rest(), pose, pose, 0);
  return { time: act.time, at: (k) => { const m = act.at(k), t = clamp((k * act.time) / Math.min(over, act.time), 0, 1); return { ...m, pose: blend(rest(), start, m.pose, ease(t)) }; } };
}
/** Just go over into a pose. */
export const into = (a: Pose, b: Pose, time = 0.3): Act => play(time, a, b, {});

// ---- held poses -------------------------------------------------------------------------------------------------

const seats: Shape[] = [
  { sit: 1, headYaw: 0.12, headTilt: 0.06, tailSway: -3, tailLift: -1.2, tailCurl: 0.45, swing0: 0.06, swing1: -0.04 }, // upright, tail laid round its feet
  { drop: 1, headYaw: -0.3, headPitch: -0.05, bend: -0.18, tailSway: -3.1, tailLift: -1.4, tailCurl: 0.5 }, // a loaf
  { sit: 0.92, headYaw: -0.3, headTilt: -0.2, roll: -0.05, bend: -0.12, tailSway: -0.8, tailLift: -0.5, tailCurl: 0.2, swing0: 0.02, swing1: 0.12, splay1: 0.08 }, // sitting, head on one side
  { drop: 0.95, headYaw: 0.1, headPitch: 0.06, bend: 0.3, tailSway: 1.5, tailLift: -1.3, tailCurl: 0.3, swing0: 0.9, swing1: 0.55 }, // lying, front paws out
];
/** How the kitten of this seat (0..3) holds itself while the others play. */
export const waiting = (seat: number): Pose => shape(seats[seat % 4]);
/** The winner, for the rest of the evening. */
export const proud = (): Pose => shape({ sit: 1, pitch: 0.08, headPitch: 0.2, headYaw: 0.12, headTilt: 0.08, ears: 0.5, joy: 1, tailSway: 0.9, tailLift: -0.5, tailCurl: 0.9, splay0: 0.03 });
/** Flat on the floor, chin down, ears back; each looks away to its own side. */
export const sulking = (seat: number): Pose => { const s = seat % 2 ? -1 : 1; return shape({ drop: 1, arch: 0.15, headPitch: -0.4, headYaw: s > 0 ? 0.2 : -0.6, headTilt: 0.14 * s, bend: 0.22 * s, ears: -0.9, eyes: 0.35, tailSway: 0.35 * s, tailLift: -1, tailCurl: -0.2, swing0: 0.5, swing1: 0.35 }); };

// ---- acts -------------------------------------------------------------------------------------------------------

/** Turn over: from standing to the seat's own resting pose. */
export function sitDown(seat: number, base = rest()): Act {
  const b = waiting(seat), low = b.drop > 0.5;
  return play(0.5, base, b, {
    ...(low ? { drop: [[0.3, b.drop + 0.03]] } : { sit: [[0.05, base.sit], [0.3, 1.04]] }), // a little too far, then it gives
    squash: [[0.3, -0.07], [0.42, 0.01]], headPitch: [[0.14, 0.12], [0.34, -0.14]], lift2: [[0.1, 0.25], [0.2, 0]], lift3: [[0.08, 0], [0.18, 0.25], [0.28, 0]],
  } as Score);
}
/** My turn: up from the floor, ears and tail up, one stretch with the chest down and the rump high, and stand. */
export function ready(base = waiting(0)): Act {
  return play(0.64, base, rest(), {
    sit: [[0.15, 0]], drop: [[0.14, 0.05], [0.18, 0]], ears: [[0.1, 1], [0.5, 0.9]],
    pitch: [[0.1, 0.06], [0.3, -0.36], [0.37, -0.36], [0.52, 0.03]], arch: [[0.12, 0.12], [0.31, -0.5], [0.38, -0.48], [0.54, 0.06]], stretch: [[0.1, -0.05], [0.33, 0.16], [0.54, -0.02]],
    swing0: [[0.1, 0.1], [0.27, 0.72], [0.38, 0.7], [0.5, 0]], swing1: [[0.14, 0.05], [0.31, 0.62], [0.38, 0.62], [0.54, 0]], lift0: [[0.1, 0], [0.18, 0.35], [0.26, 0], [0.39, 0], [0.45, 0.25], [0.51, 0]], lift1: [[0.14, 0], [0.22, 0.35], [0.3, 0], [0.43, 0], [0.49, 0.2], [0.55, 0]],
    headYaw: [[0.16, 0]], headPitch: [[0.1, 0.2], [0.34, 0.42], [0.4, 0.4], [0.57, -0.05]], eyes: [[0.18, 0], [0.32, 0.9], [0.38, 0.9], [0.48, 0]],
    tailSway: [[0.2, 0.1], [0.42, -0.25]], tailLift: [[0.2, 0.25], [0.38, 0.4], [0.5, 0.15]], tailCurl: [[0.4, 0.35]],
  });
}
/** Follow the die or a kitten going by. `yaw` is where it ends up, `first` where it is when it comes into view, both from straight ahead. */
export function watch(yaw: number, base = waiting(0), first = yaw * 1.35, time = 1.2): Act {
  const turn = (a: number) => clamp(Math.atan2(Math.sin(a), Math.cos(a)), -1.15, 1.15), a = turn(first), b = turn(yaw), s = time / 1.2;
  const key = (t: number, v: number): Key => [t * s, v], lean = (v: number) => base.bend + (v - base.headYaw) * 0.22;
  return play(time, base, base, {
    headYaw: [key(0.15, a), key(0.24, a), key(0.66, b), key(0.9, b)], headPitch: [key(0.18, 0.06), key(0.7, -0.16), key(0.9, -0.16)], headTilt: [key(0.24, base.headTilt), key(0.74, Math.sign(b) * 0.16), key(0.92, Math.sign(b) * 0.16)],
    bend: [key(0.22, lean(a)), key(0.3, lean(a)), key(0.74, lean(b)), key(0.92, lean(b))], ears: [key(0.07, 0), key(0.22, 1), key(0.88, 0.8)],
    tailSway: [key(0.3, base.tailSway), key(0.6, base.tailSway - Math.sign(b) * 0.25), key(0.95, base.tailSway)],
  });
}
/** Too many pips for the last square: no, no, a paw scraped over the cloth, and it sits down again. */
export function nope(seat = 0, base = rest()): Act {
  const b = waiting(seat), down: Score = b.drop > 0.5 ? { drop: [[0.38, 0]] } : { sit: [[0.36, 0]] };
  return play(0.66, base, b, {
    ...down, headYaw: [[0.09, -0.62], [0.21, 0.6], [0.33, -0.42], [0.45, 0.22]], headTilt: [[0.13, 0.16], [0.25, -0.16], [0.37, 0.1]], headPitch: [[0.12, -0.2], [0.44, -0.22]],
    bend: [[0.13, 0.12], [0.25, -0.12], [0.37, 0.07]], ears: [[0.11, -1], [0.5, -0.8]], eyes: [[0.1, 0.7], [0.36, 0.7], [0.48, 0]],
    lift0: [[0.05, 0], [0.14, 0.6], [0.26, 0.05], [0.4, 0]], swing0: [[0.05, 0], [0.19, 1.2], [0.28, 0.85], [0.42, -0.3]], roll: [[0.18, -0.07], [0.42, 0]],
    squash: [[0.42, 0], [0.56, -0.06]], tailSway: [[0.1, 0], [0.24, 0.6], [0.4, -0.5]], tailLift: [[0.3, -0.2]],
  });
}
/** Someone lands beside me, on my +x side (1) or the other (-1): a start, a lean away, a look, and room is made. */
export function bumped(side: number, base = waiting(0)): Act {
  const s = side < 0 ? -1 : 1, near = s > 0 ? 0 : 1;
  return onTop(0.38, base, {
    squash: [[0.05, -0.08], [0.13, 0.1], [0.24, -0.03]], roll: [[0.13, -0.26 * s], [0.18, -0.24 * s]], bend: [[0.14, -0.3 * s], [0.2, -0.27 * s]],
    headYaw: [[0.05, -0.12 * s], [0.19, 0.5 * s], [0.25, 0.48 * s]], headTilt: [[0.17, -0.2 * s]], headPitch: [[0.12, 0.16]], ears: [[0.08, -0.9], [0.26, 0.4]], eyes: [[0.07, -0.4], [0.26, -0.2]],
    [`lift${near}`]: [[0.04, 0], [0.14, 0.45], [0.27, 0]], tailSway: [[0.06, 0], [0.2, -0.35 * s]], tailLift: [[0.16, 0.5]],
  });
}

const LEAP = { off: 0.3, land: 0.7, high: 0.5 };
/** Home on 100: down, one leap with the paws thrown up, a soft landing, and a proud sit. Ends in `proud()`. */
export function cheer(base = rest()): Act {
  const { off, land, high } = LEAP;
  return play(1.75, base, proud(), {
    drop: [[0.2, 0.62], [0.24, 0.62], [off, 0], [land, 0], [0.79, 0.5], [0.98, 0]], squash: [[0.2, -0.14], [off + 0.03, 0.2], [0.5, 0.04], [land, 0.1], [0.79, -0.16], [0.96, 0.05], [1.1, 0]], sit: [[0.96, 0], [1.24, 1.05], [1.4, 1]],
    pitch: [[0.19, -0.16], [0.36, 0.5], [0.5, 0.55], [land, 0.05], [0.79, -0.12], [0.97, 0.05], [1.3, 0.12]], arch: [[0.2, 0.25], [0.38, -0.3], [0.56, -0.15], [0.79, 0.25], [1, 0]], stretch: [[0.2, -0.1], [0.34, 0.16], [0.52, 0], [0.79, -0.08], [0.98, 0]],
    swing0: [[0.22, -0.1], [0.4, 1.5], [0.52, 1.45], [land, 0.3], [0.84, 0]], swing1: [[0.24, -0.1], [0.44, 1.3], [0.54, 1.3], [land, 0.2], [0.88, 0]], splay0: [[0.24, 0], [0.42, 0.5], [0.54, 0.45], [land, 0.05]], splay1: [[0.24, 0], [0.45, 0.4], [0.56, 0.4], [land, 0.05]],
    lift0: [[0.26, 0], [0.36, 0.35], [0.5, 0.1], [land, 0]], lift1: [[0.26, 0], [0.38, 0.4], [0.52, 0.15], [land, 0]],
    swing2: [[0.2, 0.1], [0.36, -0.7], [0.54, -0.2], [land, 0.15], [0.9, 0]], swing3: [[0.2, 0.1], [0.38, -0.55], [0.56, -0.1], [land, 0.1], [0.9, 0]], lift2: [[off, 0], [0.5, 0.45], [land, 0]], lift3: [[off, 0], [0.48, 0.6], [land, 0]],
    headPitch: [[0.21, -0.2], [0.42, 0.5], [0.56, 0.35], [0.82, -0.25], [1.06, 0.1], [1.4, 0.24]], headYaw: [[0.5, 0], [1.1, -0.1]], headTilt: [[0.4, -0.1], [0.56, 0.12], [1, 0]],
    ears: [[0.2, -0.5], [0.36, -0.8], [0.52, 0.6], [0.74, 1], [0.86, -0.3], [1.1, 0.8]], eyes: [[0.18, 0], [0.24, 0.3], [0.34, 0]], joy: [[0.34, 0], [0.4, 1]],
    tailSway: [[0.2, 0.2], [0.46, -0.3], [0.8, 0.25], [1.05, -0.1]], tailLift: [[0.24, 0.35], [0.42, -0.8], [0.64, 0.5], [0.86, -0.1], [1.05, 0.2]], tailCurl: [[0.44, -0.4], [0.9, 0.4], [1.2, 0.5]],
  }, (t) => { const u = clamp((t - off) / (land - off), 0, 1); return high * 4 * u * (1 - u); });
}
/** Lost: the ears go, then the head, then the rest of it, with one sigh. Ends in `sulking(seat)`. */
export function sulk(seat: number, base = waiting(seat)): Act {
  const b = sulking(seat), d = (seat % 4) * 0.05; // never all in step
  return play(1.1 + d, base, b, {
    ears: [[0.05 + d, 0.2], [0.24 + d, -1]], headPitch: [[0.12 + d, base.headPitch], [0.3 + d, 0.2], [0.72 + d, -0.5]], headYaw: [[0.3 + d, base.headYaw * 0.4], [0.9 + d, b.headYaw]], sit: [[0.36 + d, base.sit], [0.74 + d, 0]], drop: [[0.34 + d, base.drop * 0.85], [0.78 + d, 1]],
    squash: [[0.12 + d, 0], [0.33 + d, 0.09], [0.74 + d, -0.12]], eyes: [[0.3 + d, 0], [0.5 + d, 0.8], [0.8 + d, 0.7]], tailLift: [[0.4 + d, base.tailLift + 0.3], [0.9 + d, -1]],
  });
}
/** Well played: up on its rump, the front paws meet twice, and down again. Ends in `waiting(seat)`. */
export function clap(seat: number, base = waiting(seat)): Act {
  const b = waiting(seat), d = (seat % 4) * 0.06, at = (keys: Key[]): Key[] => keys.map(([t, v]) => [t + d, v]), s = seat % 2 ? -1 : 1;
  return play(1.3 + d, base, b, {
    sit: at([[0.05, base.sit], [0.28, 1], [0.95, 1]]), drop: at([[0.03, base.drop], [0.24, 0], [0.98, 0]]), pitch: at([[0.08, -0.05], [0.34, 0.5], [0.84, 0.46], [1.08, -0.05]]), squash: at([[0.1, -0.08], [0.32, 0.07], [0.9, 0.02], [1.08, -0.06]]), bend: at([[0.3, 0], [0.9, 0]]), roll: at([[0.3, 0], [0.46, 0.05 * s], [0.66, -0.05 * s], [0.84, 0]]),
    swing0: at([[0.12, 0], [0.34, 1.1], [0.84, 1.1], [1.06, 0]]), swing1: at([[0.14, 0], [0.37, 1.02], [0.84, 1.05], [1.1, 0]]), lift0: at([[0.14, 0], [0.34, 0.05], [0.84, 0.05], [1.04, 0]]), lift1: at([[0.16, 0], [0.37, 0.05], [0.84, 0.05], [1.08, 0]]),
    splay0: at([[0.14, 0], [0.37, 0.95], [0.49, -0.6], [0.61, 0.8], [0.73, -0.6], [0.86, 0.1], [1.04, 0]]), splay1: at([[0.14, 0], [0.37, 0.9], [0.49, -0.6], [0.61, 0.75], [0.73, -0.6], [0.86, 0.1], [1.04, 0]]),
    headYaw: at([[0.32, 0.1 * s], [0.86, 0.1 * s]]), headPitch: at([[0.12, -0.1], [0.36, 0.14], [0.49, -0.06], [0.6, 0.12], [0.73, -0.06], [0.9, 0.1]]), ears: at([[0.2, 1], [0.95, 0.8]]), joy: at([[0.28, 0], [0.34, 1], [0.98, 1]]), tailSway: at([[0.3, 0.4 * s], [0.62, -0.4 * s], [0.9, 0.2 * s]]), tailLift: at([[0.35, 0], [0.9, 0]]),
  });
}

// ---- idling ----------------------------------------------------------------------------------------------------

/** Tiny things to do on top of a held pose. `side` is 1 or -1. */
export const fidgets = {
  ear: (base: Pose, side: number): Act => onTop(0.5, base, { ears: [[0.07, -1], [0.16, 0.35], [0.24, -0.7], [0.35, 0.1]], headTilt: [[0.1, 0.2 * side], [0.3, 0.12 * side]], headYaw: [[0.14, -0.1 * side]] }),
  tail: (base: Pose, side: number): Act => onTop(1.1, base, { tailSway: [[0.1, 0.12 * side], [0.42, -0.9 * side], [0.8, 0.25 * side]], tailLift: [[0.3, 0.45], [0.8, 0.1]], tailCurl: [[0.2, -0.3], [0.52, 0.5], [0.9, -0.1]] }),
  lick: (base: Pose, side: number): Act => {
    const i = side > 0 ? 0 : 1;
    return onTop(1.4, base, {
      [`lift${i}`]: [[0.06, 0], [0.24, 0.5], [0.4, 0.15], [0.96, 0.15], [1.08, 0.4], [1.26, 0]], [`swing${i}`]: [[0.08, 0], [0.32, 1.75], [0.5, 1.55], [0.64, 1.75], [0.78, 1.55], [0.92, 1.75], [1.26, 0]], [`splay${i}`]: [[0.3, -0.3], [1, -0.3]], pitch: [[0.3, 0.16], [1, 0.16]], roll: [[0.26, -0.08 * side], [1.05, -0.08 * side]],
      headYaw: [[0.34, 0.25 * side - base.headYaw], [1.02, 0.25 * side - base.headYaw]], headTilt: [[0.36, -0.15 * side], [1, -0.15 * side]], headPitch: [[0.36, -0.3], [0.5, 0.05], [0.64, -0.28], [0.78, 0.05], [0.92, -0.26]], eyes: [[0.34, 0.8], [1, 0.8]],
    });
  },
  look: (base: Pose, side: number): Act => onTop(1.4, base, {
    headYaw: [[0.24, 0.75 * side - base.headYaw], [0.5, 0.75 * side - base.headYaw], [0.82, -0.6 * side - base.headYaw], [1.06, -0.6 * side - base.headYaw]], headPitch: [[0.13, -0.08], [0.3, 0.1], [0.66, -0.08], [0.9, 0.08]], headTilt: [[0.3, 0.1 * side], [0.52, 0.1 * side], [0.9, -0.1 * side]],
    bend: [[0.08, 0], [0.34, 0.14 * side], [0.54, 0.14 * side], [0.94, -0.12 * side], [1.1, -0.12 * side]], ears: [[0.1, 0], [0.3, 0.9], [1.05, 0.7]],
  }),
  blink: (base: Pose, side: number): Act => onTop(1, base, { eyes: [[0.3, 1 - base.eyes], [0.6, 1 - base.eyes]], headPitch: [[0.36, -0.16], [0.62, -0.14]], headTilt: [[0.42, 0.14 * side], [0.66, 0.12 * side]], ears: [[0.4, -0.35], [0.66, -0.3]] }),
  scratch: (base: Pose, side: number): Act => {
    const i = side > 0 ? 2 : 3;
    return onTop(1.2, base, {
      [`lift${i}`]: [[0.04, 0], [0.2, 0.6], [0.3, 0.25], [0.88, 0.25], [0.98, 0.5], [1.1, 0]], [`swing${i}`]: [[0.06, 0], [0.28, 1.25], [0.38, 0.8], [0.48, 1.25], [0.58, 0.8], [0.68, 1.25], [0.78, 0.85], [0.87, 1.1], [1.1, 0]], [`splay${i}`]: [[0.06, 0], [0.22, 1.25], [0.88, 1.25], [1.08, 0]],
      roll: [[0.24, -0.14 * side], [0.9, -0.14 * side]], bend: [[0.26, 0.35 * side], [0.9, 0.35 * side]], headTilt: [[0.28, 0.45 * side], [0.9, 0.45 * side]], headYaw: [[0.28, -0.1 * side - base.headYaw], [0.9, -0.1 * side - base.headYaw]], headPitch: [[0.3, 0.08], [0.88, 0.08]], eyes: [[0.26, 0.9], [0.88, 0.9]], ears: [[0.24, -0.6], [0.9, -0.6]],
    });
  },
};
export type Fidget = keyof typeof fidgets;
const names = Object.keys(fidgets) as Fidget[], QUIET = [5, 11];

/** Now and then one kitten, never two, does one small thing. In between `step` returns null and nothing needs drawing. */
export class Idle {
  /** The one that is moving, if any. */
  now: { seat: number; name: Fidget } | null = null;
  private act: Act | null = null; private t = 0; private wait: number; private last: { seat: number; name: Fidget } | null = null;
  private random: () => number;
  constructor(random: () => number) { this.random = random; this.wait = this.gap(); }
  private gap() { return QUIET[0] + this.random() * (QUIET[1] - QUIET[0]); }
  private pick<T>(all: T[]): T { return all[Math.min(all.length - 1, Math.floor(this.random() * all.length))]; }

  /** `held`: the pose each seat holds, null for a seat that is busy or empty. The last answer of a fidget is the held pose itself. */
  step(dt: number, held: (Pose | null)[]): { seat: number; pose: Pose } | null {
    if (!this.act) {
      if ((this.wait -= dt) > 0) return null;
      const free = held.flatMap((p, i) => (p ? [i] : [])), fresh = free.filter((i) => i !== this.last?.seat);
      if (!free.length) { this.wait = this.gap(); return null; }
      const seat = this.pick(fresh.length ? fresh : free), base = held[seat]!;
      const name = this.pick(names.filter((n) => n !== this.last?.name && (base.drop < 0.5 || (n !== 'lick' && n !== 'scratch')))); // lying on its paws, it has none to spare
      this.act = fidgets[name](base, this.random() < 0.5 ? 1 : -1); this.now = this.last = { seat, name }; this.t = 0;
    } else this.t += dt;
    const { seat } = this.now!, act = this.act, k = Math.min(1, this.t / act.time);
    if (k === 1) this.stop();
    return { seat, pose: act.at(k).pose };
  }
  /** Something else is going on: drop it and begin a new quiet spell. Start the next act with `from`, out of the pose last shown. */
  stop() { this.act = this.now = null; this.wait = this.gap(); }
}
