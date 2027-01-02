import { rest, type Act, type Leg, type Pose } from './pose.ts';

/**
 * The travel from square to square. Paws are placed first and the legs follow from that: a planted leg swings back
 * exactly as fast as the body goes forward. All times below are parts of one Act, all lengths are squares.
 */
const LEG = 0.3; // shoulder to paw
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const ramp = (a: number, b: number, k: number) => { const t = clamp((k - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hill = (k: number) => Math.sin(Math.PI * clamp(k, 0, 1)) ** 2;
/** The swing that puts a paw this far ahead of its own shoulder or hip. */
const reach = (ahead: number) => Math.asin(clamp(ahead / LEG, -0.95, 0.95));

type Body = Partial<Omit<Pose, 'legs'>>;
type Side = [swing: number, lift: number, splay?: number];
type Key = { k: number; go: number; up: number; pose: Pose };
/** `legs`: front lead, front other, back lead, back other. `lead` is 1 when the +x side leads. */
function key(k: number, go: number, up: number, lead: number, body: Body, legs: Side[]): Key {
  const side = lead ? [0, 1, 2, 3] : [1, 0, 3, 2];
  return { k, go, up, pose: { ...rest(), ...body, legs: side.map((i): Leg => ({ swing: legs[i][0], lift: legs[i][1], splay: legs[i][2] ?? 0 })) as Pose['legs'] } };
}

type Name = Exclude<keyof Pose, 'legs'>;
const names = Object.keys(rest()).filter((n) => n !== 'legs') as Name[];
const flat = ({ go, up, pose }: Key) => [go, up, ...names.map((n) => pose[n]), ...pose.legs.flatMap((l) => [l.swing, l.lift, l.splay])];
/** Smooth through every key and never past one, so nothing dips below the floor or runs backwards. */
function track(keys: Key[]): (k: number) => Key {
  const at = keys.map((q) => q.k), v = keys.map(flat), n = keys.length, wide = v[0].length;
  const pace = v.slice(1).map((b, i) => b.map((x, c) => (x - v[i][c]) / (at[i + 1] - at[i])));
  const slope = v.map((_, i) => Array.from({ length: wide }, (_, c) => {
    if (!i || i === n - 1) return 0;
    const a = pace[i - 1][c], b = pace[i][c]; if (a * b <= 0) return 0;
    const h = at[i] - at[i - 1], g = at[i + 1] - at[i], p = 2 * g + h, q = g + 2 * h; return (p + q) / (p / a + q / b);
  }));
  return (k) => {
    let i = 0; while (i < n - 2 && k > at[i + 1]) i++;
    const h = at[i + 1] - at[i], t = (k - at[i]) / h, t2 = t * t, t3 = t2 * t;
    const o = v[i].map((a, c) => a * (2 * t3 - 3 * t2 + 1) + v[i + 1][c] * (3 * t2 - 2 * t3) + h * (slope[i][c] * (t3 - 2 * t2 + t) + slope[i + 1][c] * (t3 - t2)));
    const pose = rest(); names.forEach((name, c) => { pose[name] = o[c + 2]; });
    const from = names.length + 2; pose.legs.forEach((l, j) => { l.swing = o[from + j * 3]; l.lift = o[from + j * 3 + 1]; l.splay = o[from + j * 3 + 2]; });
    return { k, go: o[0], up: o[1], pose };
  };
}

// The gallop, front paws landing to front paws landing. Each row: k, go, up, body, then front lead, front other, back lead, back other.
// A paw that stands was put down at some `go`; from there on its swing is reach(where it landed - go),
// and a little more in front while the back rounds, which draws the shoulders in.
const HIGH = 0.15;
const contact = (k: number, go: number, lead: number) => key(k, go, 0.015, lead, // the other front paw is down, the lead still reaches
  { pitch: -0.16, arch: -0.05, stretch: 0.13, headPitch: 0.16, tailLift: 0.1, tailCurl: -0.1, ears: 0.15, drop: 0.06 }, [[0.95, 0.2], [reach(0.165), 0], [-0.55, 0.55], [-0.75, 0.4]]);
const over = (k: number, lead: number) => key(k, 0.11, 0, lead, // the lead lands, the back rounds, hind legs come through
  { pitch: -0.2, arch: 0.35, stretch: -0.02, drop: 0.24, squash: -0.05, headPitch: 0.08, tailLift: 0.25, ears: 0.05 }, [[reach(0.2), 0], [reach(0.1), 0], [0.35, 0.75], [0.15, 0.85]]);
const gathered = (k: number, lead: number) => key(k, 0.25, 0, lead, // hind paws land beside the front ones
  { pitch: -0.05, arch: 0.75, stretch: -0.2, drop: 0.28, squash: 0.02, headPitch: -0.02, tailLift: 0.1, tailCurl: 0.15 }, [[reach(0.1), 0], [reach(0.02), 0.05], [0.95, 0.15], [reach(0.2), 0]]);
const launch = (k: number, lead: number, rise: number) => key(k, 0.42, 0.01, lead, // the front leaves, the hind legs take the weight
  { pitch: 0.2 + rise, arch: 0.35, stretch: -0.06, drop: 0.2, headPitch: -0.08, tailLift: -0.15, ears: -0.1 }, [[-0.25, 0.55], [-0.1, 0.8], [reach(0.16), 0], [reach(0.03), 0]]);
const drive = (k: number, lead: number, rise: number, high: number) => key(k, 0.6, high * 0.45, lead, // pushing off, body unrolling
  { pitch: 0.26 + rise, arch: -0.1, stretch: 0.13, headPitch: -0.1, tailLift: -0.3, tailCurl: -0.2, ears: -0.25 }, [[0.55, 0.75], [0.75, 0.6], [reach(-0.02), 0], [reach(-0.15), 0]]);
const flight = (k: number, lead: number, rise: number, high: number) => key(k, 0.81, high, lead, // long and low, all paws off
  { pitch: 0.06 + rise * 0.5, arch: -0.3, stretch: 0.28, headPitch: 0.02, tailLift: -0.15, tailCurl: -0.25, ears: -0.2 }, [[1.25, 0.3], [1.1, 0.25], [-0.85, 0.05], [-1.0, 0.15]]);

// The landing of the last hop: front paws, then both hind paws under it on the beat, and the weight still sinking.
const arrive = (k: number, lead: number) => key(k, 0.9, 0.025, lead,
  { pitch: -0.14, arch: 0.1, stretch: 0.02, drop: 0.08, headPitch: 0.16, tailLift: 0.25, ears: 0.2 }, [[reach(0.1), 0], [reach(0.1), 0], [0.1, 0.65], [-0.15, 0.6]]);
const landed = (k: number, lead: number): Key => key(k, 1, 0, lead,
  { pitch: -0.05, arch: 0.25, stretch: -0.06, drop: 0.34, squash: -0.05, headPitch: -0.06, tailLift: 0.12, tailCurl: 0.1, ears: 0.05 }, [[0, 0], [0, 0], [0, 0], [0, 0]]);
const sunk = (k: number, lead: number): Key => key(k, 1, 0, lead,
  { pitch: -0.02, arch: 0.18, stretch: -0.04, drop: 0.55, squash: -0.09, headPitch: -0.16, tailLift: -0.12, tailCurl: 0.2, ears: -0.2 }, [[0, 0], [0, 0], [0, 0], [0, 0]]);

const FIRST = 0.3, MIDDLE = 0.19, LAST = 0.21;
type Hop = { first: boolean; last: boolean; index: number; turn: number; rise: number };

/** When, within a hop, the body turns to its new heading and climbs to its new height: only while the front paws are off the floor. */
export const facing = (k: number, first = false) => (first ? ramp(0.4, 0.92, k) : ramp(0.3, 0.9, k));
export const climb = (k: number, first = false) => (first ? ramp(0.5, 0.92, k) : ramp(0.4, 0.9, k));

/** One square. `index` counts the hops of this walk; `turn` is the change of heading and `rise` the change of height. */
export function hop({ first, last, index, turn, rise }: Hop): Act {
  const lead = index & 1, next = 1 - lead, nose = clamp(rise * 0.7, -0.2, 0.25), high = HIGH + Math.min(0.14, Math.abs(rise) * 0.4);
  const begin = first
    ? [
      key(0, 0, 0, lead, {}, [[0, 0], [0, 0], [0, 0], [0, 0]]),
      key(0.27, 0, 0, lead, { drop: 0.68, pitch: 0.05, arch: 0.38, stretch: -0.16, squash: -0.04, headPitch: -0.18, tailLift: -0.35, tailCurl: -0.1, ears: 0.5 }, [[0, 0], [0, 0], [0, 0], [0, 0]]),
      key(0.45, 0.06, 0, lead, { drop: 0.42, pitch: 0.2 + nose, arch: 0.22, stretch: -0.02, headPitch: -0.08, tailLift: -0.4, ears: 0.2 }, [[0.1, 0.45], [-0.1, 0.25], [reach(-0.06), 0], [reach(-0.06), 0]]),
      key(0.62, 0.24, high * 0.4, lead, { pitch: 0.34 + nose, arch: -0.12, stretch: 0.16, headPitch: -0.14, tailLift: -0.35, tailCurl: -0.2, ears: -0.2 }, [[0.65, 0.7], [0.5, 0.75], [reach(-0.23), 0], [reach(-0.24), 0]]),
      flight(0.81, lead, nose, high),
    ]
    : [flight(-0.21, next, 0, HIGH), contact(0, 0, lead), over(0.13, lead), gathered(0.28, lead), launch(0.43, lead, nose), drive(0.59, lead, nose, high), flight(0.79, lead, nose, high)];
  if (first) { begin[3].go = 0.24; begin[4].go = 0.66; } else begin[0].go = -0.19;
  if (last) { const f = begin[begin.length - 1]; f.k = first ? 0.76 : 0.71; f.go = first ? 0.6 : 0.74; }
  const end = last ? [arrive(0.86, next), landed(1, next), sunk(1.3, next)] : [contact(1, 1, next), { ...over(1.13, next), go: 1.11 }];
  const at = track([...begin, ...end]), lean = clamp(turn, -1.6, 1.6);
  return {
    time: first ? FIRST : last ? LAST : MIDDLE,
    at: (k) => {
      const m = at(k), p = m.pose, done = facing(k, first), eager = first ? ramp(0.08, 0.6, k) : ramp(0, 0.6, k), s = hill(first ? (k - 0.2) / 0.8 : k);
      // The head looks where it is going before the body comes round; the tail swings out the other way.
      p.headYaw += clamp(turn * (eager - done), -0.7, 0.7) + lean * 0.12 * s; p.bend += lean * 0.38 * s; p.roll += lean * 0.14 * s; p.tailSway -= lean * 0.3 * s;
      return { go: m.go, up: m.up, pose: p };
    },
  };
}

/** After the last hop: the weight sinks in, the legs push it up again, and it stands. `turn` is the heading still to come round to. */
export function settle(turn = 0): Act {
  const at = track([arrive(-0.1, 0), landed(0, 0), sunk(0.24, 0),
    key(0.66, 1, 0, 0, { drop: 0.03, squash: 0.045, pitch: 0.03, headPitch: 0.07, tailLift: 0.1, tailCurl: -0.06, ears: 0.15 }, [[0, 0], [0, 0], [0, 0], [0, 0]]),
    key(1, 1, 0, 0, {}, [[0, 0], [0, 0], [0, 0], [0, 0]])]);
  const step = Math.min(1, Math.abs(turn) * 1.2);
  return {
    time: 0.26,
    at: (k) => {
      const { pose } = at(k), e = hill(k);
      pose.headYaw += clamp(turn, -1, 1) * 0.35 * e; pose.bend += clamp(turn, -1, 1) * 0.25 * e;
      pose.legs.forEach((l, i) => { l.lift += 0.45 * step * hill((k - (i === 0 || i === 3 ? 0.12 : 0.44)) / 0.4); }); // one diagonal pair, then the other
      return { go: 1, up: 0, pose };
    },
  };
}

/** Small steps aside to make room: `side` squares towards +x and `ahead` squares forwards, as the kitten sees it. Rest to rest. */
export function shuffle(side = 0.24, ahead = 0): Act {
  const far = Math.hypot(side, ahead), steps = far > 0.3 ? 2 : 1, near = side >= 0 ? [0, 2] : [1, 3], to = Math.sign(side);
  // Each paw in turn: the near front opens, the far back follows, then the other two close up.
  const order = [near[0], near[1] ^ 1, near[1], near[0] ^ 1];
  const starts = [0.02, 0.14, 0.44, 0.56], SWING = 0.38;
  return {
    time: 0.16 + 0.14 * steps,
    at: (k) => {
      const go = ramp(0.06, 0.94, k), pose = rest(), u = Math.min(steps - 1, Math.floor(k * steps)), t = k * steps - u, s = hill(k), pace = Math.min(1, far * 4);
      order.forEach((leg, i) => {
        const v = (t - starts[i]) / SWING, paw = (u + ramp(0, 1, v)) / steps - go, l = pose.legs[leg];
        l.lift = 0.6 * pace * hill(v); l.swing = reach(paw * ahead); l.splay = reach(paw * side) * (leg & 1 ? -1 : 1);
      });
      pose.drop = 0.14 * s * pace; pose.roll = -0.1 * to * pace * Math.sin(2 * Math.PI * k) * s; pose.bend = 0.14 * to * s * pace; pose.headYaw = 0.35 * to * s * pace;
      pose.tailSway = -0.3 * to * s * pace; pose.tailLift = 0.12 * s * pace; pose.ears = 0.2 * s;
      return { go, up: 0, pose };
    },
  };
}
