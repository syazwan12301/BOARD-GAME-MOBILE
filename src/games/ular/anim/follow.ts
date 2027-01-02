import type { Pose } from './pose.ts';

const TAU = Math.PI * 2, clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v));
/** A damped spring: how fast it answers (radians a second), how damped (1 = no overshoot), and how far it may be pulled. */
const SPRINGS = {
  sway: [15, 0.72, 0.75], lift: [16, 0.74, 0.55], curl: [11, 0.85, 0.6],
  ears: [22, 0.8, 0.55], nod: [20, 0.85, 0.22], turn: [18, 0.85, 0.3], tilt: [15, 0.85, 0.2],
} as const;
type Part = keyof typeof SPRINGS;
const parts = Object.keys(SPRINGS) as Part[];
const SUB = 1 / 120, JUMP = 1.2; // longest inner step; a move longer than this in one frame is a placement, not travel

/** What the loose parts do by themselves: tail, ears and head trail behind the body's real movement, then come to rest. */
export class Follow {
  /** Moves nothing and never will: for those who asked for less motion. */
  calm = false;
  /** All loose parts are at rest, so there is nothing new to draw. */
  still = true;
  private last: [number, number, number, number] | undefined;
  private at = Object.fromEntries(parts.map((p) => [p, { x: 0, v: 0 }])) as Record<Part, { x: number; v: number }>;

  /** Forget everything; the next step only notes where the body is. */
  reset() { this.last = undefined; this.still = true; for (const p of parts) { this.at[p].x = 0; this.at[p].v = 0; } }

  /** The body is now here, `dt` seconds after the last call. */
  step(dt: number, x: number, y: number, z: number, yaw: number) {
    if (this.calm) { if (!this.still || this.last) this.reset(); return; }
    const was = this.last; if (was && dt <= 0) return;
    this.last = [x, y, z, yaw]; if (!was) return;
    const dx = x - was[0], dy = y - was[1], dz = z - was[2], turn = yaw - was[3] - TAU * Math.round((yaw - was[3]) / TAU);
    const placed = Math.hypot(dx, dy, dz) > JUMP;
    if (this.still && (placed || Math.abs(dx) + Math.abs(dy) + Math.abs(dz) + Math.abs(turn) < 1e-5)) return;
    const k = placed ? 0 : 1 / dt, s = Math.sin(yaw), c = Math.cos(yaw);
    const ahead = clamp((dx * s + dz * c) * k, 7), aside = clamp((dx * c - dz * s) * k, 4), rise = clamp(dy * k, 4), spin = clamp(turn * k, 12);
    // Where air and weight would hold each part if the body went on like this.
    const pull: Record<Part, number> = {
      sway: -spin * 0.07 - aside * 0.14, lift: -rise * 0.16 - ahead * 0.035, curl: rise * 0.12 - ahead * 0.03,
      ears: -ahead * 0.045 - rise * 0.07, nod: -rise * 0.05, turn: -spin * 0.02, tilt: -aside * 0.05 - spin * 0.012,
    };
    const n = Math.ceil(dt / SUB), h = dt / n; let moving = false;
    for (const p of parts) {
      const [w, damp, most] = SPRINGS[p], q = this.at[p], to = clamp(pull[p], most);
      for (let i = 0; i < n; i++) { q.v = (q.v - w * w * h * (q.x - to)) / (1 + 2 * damp * w * h); q.x += q.v * h; }
      if (Math.abs(q.x) > 0.004 || Math.abs(q.v) > 0.03 || Math.abs(to) > 0.004) moving = true;
    }
    this.still = !moving;
    if (!moving) for (const p of parts) { this.at[p].x = 0; this.at[p].v = 0; }
  }

  /** Lay it on top of what the kitten is doing. */
  apply(pose: Pose): Pose {
    if (this.still) return pose;
    const a = this.at;
    pose.tailSway += a.sway.x; pose.tailLift += a.lift.x; pose.tailCurl += a.curl.x; pose.ears = Math.max(-1, pose.ears + a.ears.x);
    pose.headPitch += a.nod.x; pose.headYaw += a.turn.x; pose.headTilt += a.tilt.x;
    return pose;
  }
}
