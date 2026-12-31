export type V3 = [number, number, number];
export type Finger = { x: number; y: number };
export type Axes = { right: V3; up: V3; fwd: V3 };

export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** The same angle, written between half a turn left and half a turn right. */
const wrap = (a: number) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;

/** Which way a camera faces when it stands `yaw` round the board and looks down at `elevation`. */
export function axes(yaw: number, elevation: number): Axes {
  const se = Math.sin(elevation), ce = Math.cos(elevation), sy = Math.sin(yaw), cy = Math.cos(yaw);
  return { fwd: [-sy * ce, -se, -cy * ce], right: [cy, 0, -sy], up: [-sy * se, ce, -cy * se] };
}
/** How far back the camera must stand from `aim` for every point to fit. */
export function reach(pts: V3[], aim: V3, { right, up, fwd }: Axes, [tx, ty]: [number, number]): number {
  let need = 0;
  for (const p of pts) {
    const r: V3 = [p[0] - aim[0], p[1] - aim[1], p[2] - aim[2]], z = dot(r, fwd);
    need = Math.max(need, Math.abs(dot(r, right)) / tx - z, Math.abs(dot(r, up)) / ty - z);
  }
  return need;
}
/** Column-major view and projection in one, written into `out`. */
export function viewProjection(out: Float32Array, eye: V3, { right: R, up: U, fwd: F }: Axes, [tx, ty]: [number, number], n: number, f: number) {
  const view = [R[0], U[0], -F[0], 0, R[1], U[1], -F[1], 0, R[2], U[2], -F[2], 0, -dot(R, eye), -dot(U, eye), dot(F, eye), 1];
  const proj = [1 / tx, 0, 0, 0, 0, 1 / ty, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += proj[k * 4 + j] * view[i * 4 + k]; out[i * 4 + j] = s; }
}
/** Where a touch (0..1 across the view) meets the ground, height 0. */
export function onGround(u: number, v: number, eye: V3, { right, up, fwd }: Axes, [tx, ty]: [number, number]): { x: number; z: number } {
  const a = (u * 2 - 1) * tx, b = (1 - v * 2) * ty;
  const d = [0, 1, 2].map((i) => fwd[i] + right[i] * a + up[i] * b);
  const t = -eye[1] / Math.min(d[1], -1e-4);
  return { x: eye[0] + d[0] * t, z: eye[2] + d[2] * t };
}
/** Where a point in the scene appears, 0..1 across the view. */
export function onScreen(m: ArrayLike<number>, x: number, y: number, z: number): { u: number; v: number } {
  const w = m[3] * x + m[7] * y + m[11] * z + m[15] || 1;
  return { u: ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w + 1) / 2, v: (1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w) / 2 };
}

/** How far the player has moved the camera from a board's own best view. All zero (zoom 1) is that view. */
export class Orbit {
  yaw = 0; tilt = 0; zoom = 1; x = 0; z = 0;
  private lo: number; private hi: number; private room: number;
  homing = false;
  private arrived = false;

  /** `elevation` is the board's own angle, `room` how far from its middle the camera may aim. */
  constructor(elevation: number, room: number) { this.lo = 0.5 - elevation; this.hi = 1.5 - elevation; this.room = room; }

  get moved() { return !this.homing && (Math.abs(wrap(this.yaw)) > 0.02 || Math.abs(this.tilt) > 0.02 || Math.abs(this.zoom - 1) > 0.02 || Math.hypot(this.x, this.z) > 0.05); }
  hold() { this.homing = false; }
  turn(yaw: number, tilt = 0) { this.yaw += yaw; this.tilt = clamp(this.tilt + tilt, this.lo, this.hi); }
  scale(by: number) { this.zoom = clamp(this.zoom * by, 0.8, 4); }
  slide(x: number, z: number) { this.x = clamp(this.x + x, -this.room, this.room); this.z = clamp(this.z + z, -this.room, this.room); }
  /** Swing back the short way round. */
  home() { this.yaw = wrap(this.yaw); this.homing = true; }
  /** True once, after a trip home ends. */
  landed() { const a = this.arrived; this.arrived = false; return a; }
  step(dt: number) {
    if (!this.homing) return;
    const k = Math.exp(-dt * 6);
    this.yaw *= k; this.tilt *= k; this.zoom = 1 + (this.zoom - 1) * k; this.x *= k; this.z *= k;
    if (Math.abs(this.yaw) + Math.abs(this.tilt) + Math.abs(this.zoom - 1) + Math.abs(this.x) + Math.abs(this.z) > 0.004) return;
    this.yaw = this.tilt = this.x = this.z = 0; this.zoom = 1; this.homing = false; this.arrived = true;
  }
}

/** A scene whose camera fingers can move. */
export type Board3D = {
  view: Orbit;
  /** Apply `view` at once. */
  reframe(): void;
  pick(u: number, v: number): { x: number; z: number };
  matrix(): number[];
};

/** Fingers on a board. One turns and tilts it; two pinch, twist and carry it, and the ground stays under them. */
export class Grip {
  private last: Finger[] = []; private pair = false;

  start(fingers: Finger[]) { this.last = fingers; this.pair = fingers.length > 1; }
  move(board: Board3D, fingers: Finger[], width: number, height: number) {
    const was = this.last, now = fingers, { view } = board;
    this.last = now;
    if (now.length > 1) this.pair = true;
    // A finger came or went: measure from here, or the board would jump.
    if (now.length !== was.length || !now.length) return;
    view.hold();
    if (now.length === 1) {
      // Two fingers never lift together. The one left behind must not spin the board.
      if (this.pair) return;
      view.turn(-((now[0].x - was[0].x) / width) * 3.4, ((now[0].y - was[0].y) / width) * 2.4);
      return board.reframe();
    }
    const span = ([a, b]: Finger[]) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, gap: Math.hypot(b.x - a.x, b.y - a.y), angle: Math.atan2(b.y - a.y, b.x - a.x) });
    const a = span(was), b = span(now), under = board.pick(a.x / width, a.y / height);
    if (a.gap > 20 && b.gap > 20) { view.scale(b.gap / a.gap); view.turn(wrap(b.angle - a.angle)); }
    board.reframe();
    const here = board.pick(b.x / width, b.y / height);
    view.slide(under.x - here.x, under.z - here.z);
    board.reframe();
  }
}
