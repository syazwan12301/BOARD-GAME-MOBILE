/** Small solid things that fall, tumble, come to rest and shrink away. No drawing in here, so node can test it. */
export type Ground = (x: number, z: number) => number;
export type Shape = 'chunk' | 'coin' | 'crystal' | 'meat' | 'egg';
export const shapes: readonly Shape[] = ['chunk', 'coin', 'crystal', 'meat', 'egg'];
/** Where a shape touches the ground: balls of x, y, z, radius for a piece of size 1. A ball of radius 0 is a corner. */
export type Touch = readonly (readonly [number, number, number, number])[];

const around = (n: number, r: number, y: number, turn = 0) => Array.from({ length: n }, (_, i) => { const a = ((i + turn) / n) * Math.PI * 2; return [Math.cos(a) * r, y, Math.sin(a) * r, 0] as const; });
const PHI = 1.618;
/** The corners of a rough stone: twenty faces, squashed and knocked about. */
export const stoneCorners: readonly (readonly [number, number, number])[] = ([[-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0], [0, -1, PHI], [0, 1, PHI], [0, -1, -PHI], [0, 1, -PHI], [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1]] as const)
  .map(([x, y, z], i) => { const k = 0.36 + 0.27 * Math.abs(Math.sin(i * 7.3 + 1.1)); return [x * k * 1.2, y * k * 0.72, z * k] as const; });
export const COIN = 0.13; // half as thick as this is wide
export const touches: Record<Shape, Touch> = {
  chunk: stoneCorners.map(([x, y, z]) => [x, y, z, 0] as const),
  coin: [...around(8, 1, COIN), ...around(8, 1, -COIN)],
  crystal: [[0, 1.15, 0, 0], [0, -0.85, 0, 0], ...around(6, 0.42, 0.45), ...around(6, 0.34, -0.45)],
  meat: [[0, 0.34, 0, 0.56], [0, -0.2, 0, 0.42], [-0.13, -1.0, 0, 0.15], [0.13, -1.0, 0, 0.15]],
  egg: [[0, -0.12, 0, 0.72], [0, 0.4, 0, 0.5]],
};
const nature: Record<Shape, { bounce: number; grip: number; inertia: number }> = {
  chunk: { bounce: 0.3, grip: 0.7, inertia: 0.42 }, coin: { bounce: 0.42, grip: 0.4, inertia: 0.4 }, crystal: { bounce: 0.36, grip: 0.5, inertia: 0.36 },
  meat: { bounce: 0.24, grip: 0.8, inertia: 0.4 }, egg: { bounce: 0.34, grip: 0.6, inertia: 0.4 },
};

export const TICK = 1 / 120, PIECES = 64, GRAVITY = 15, SHRINK = 0.24;
const REST = 0.22, SPIN = 26, CATCH_UP = 0.1;
/** Along an arc: a quick lift, then a steady run in. */
export const along = (u: number) => u * (0.72 + 0.28 * u);

export class Pieces {
  // One row for each piece. Kept as plain typed arrays, so nothing is made while they fall.
  readonly on = new Uint8Array(PIECES); // 0 free, 1 tumbling, 2 at rest, 3 flying along an arc
  readonly shape = new Uint8Array(PIECES);
  readonly pos = new Float32Array(PIECES * 3); readonly vel = new Float32Array(PIECES * 3);
  readonly quat = new Float32Array(PIECES * 4); readonly spin = new Float32Array(PIECES * 3);
  readonly size = new Float32Array(PIECES); readonly age = new Float32Array(PIECES); readonly life = new Float32Array(PIECES);
  readonly floor = new Float32Array(PIECES); readonly paint = new Uint8Array(PIECES * 12);
  private was = new Float32Array(PIECES * 7); private path = new Float32Array(PIECES * 7); private quiet = new Float32Array(PIECES);
  private left = 0; private world: Ground | null = null;
  live = 0;

  ground(f: Ground | null) { this.world = f; }
  private height(x: number, z: number, or: number) { const y = this.world ? this.world(x, z) : or; return Number.isFinite(y) ? y : or; }
  private take(shape: Shape, size: number, x: number, y: number, z: number, life: number, floor: number, a: number, b: number): number {
    let i = 0; while (i < PIECES && this.on[i]) i++;
    if (i === PIECES) return -1;
    this.live++; this.shape[i] = shapes.indexOf(shape); this.size[i] = size; this.age[i] = 0; this.life[i] = life; this.floor[i] = floor; this.quiet[i] = 0;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    const c = Math.cos(a / 2), s = Math.sin(a / 2), q = i * 4;
    this.quat[q] = s * Math.cos(b); this.quat[q + 1] = s * Math.sin(b); this.quat[q + 2] = 0; this.quat[q + 3] = c;
    this.keep(i);
    return i;
  }
  /** Throw one. `a` and `b` say how it is turned to begin with. Returns its row, or -1 when there is no room. */
  toss(shape: Shape, size: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, wx: number, wy: number, wz: number, life: number, floor: number, a = 0, b = 0): number {
    const i = this.take(shape, size, x, y, z, life, floor, a, b); if (i < 0) return i;
    this.on[i] = 1; const n = i * 3;
    this.vel[n] = vx; this.vel[n + 1] = vy; this.vel[n + 2] = vz; this.spin[n] = wx; this.spin[n + 1] = wy; this.spin[n + 2] = wz;
    return i;
  }
  /** Send one along an arc. It is gone when it gets there. `wait` holds it back, unseen. */
  fly(shape: Shape, size: number, x: number, y: number, z: number, tx: number, ty: number, tz: number, high: number, last: number, wait: number, wx: number, wy: number, a = 0, b = 0): number {
    const i = this.take(shape, size, x, y, z, last, y, a, b); if (i < 0) return i;
    this.on[i] = 3; this.age[i] = -wait; const n = i * 3, p = i * 7;
    this.spin[n] = wx; this.spin[n + 1] = wy; this.spin[n + 2] = 0;
    this.path[p] = x; this.path[p + 1] = y; this.path[p + 2] = z; this.path[p + 3] = tx; this.path[p + 4] = ty; this.path[p + 5] = tz; this.path[p + 6] = high;
    return i;
  }
  clear() { this.on.fill(0); this.live = 0; this.left = 0; }

  step(dt: number) {
    if (!this.live) { this.left = 0; return; }
    this.left = Math.min(CATCH_UP, this.left + Math.max(0, dt));
    while (this.left >= TICK - 1e-7) { this.left = Math.max(0, this.left - TICK); for (let i = 0; i < PIECES; i++) if (this.on[i]) this.tick(i); }
  }
  /** How big a piece is drawn now: it grows in fast and shrinks away at the end. */
  scale(i: number) {
    const t = this.age[i], end = this.life[i] - t;
    if (t < 0) return 0;
    if (this.on[i] === 3) return this.size[i] * Math.min(1, 0.45 + t / 0.12) * Math.min(1, 0.55 + end / 0.12);
    const k = Math.max(0, Math.min(1, end / SHRINK));
    return this.size[i] * Math.min(1, 0.5 + t / 0.1) * k * (2 - k);
  }
  /** Position and turn between two ticks, so that it runs smoothly at any frame rate. Writes x y z size, then the turn. */
  pose(i: number, out: Float32Array, o: number) {
    const k = this.on[i] === 2 ? 1 : this.left / TICK, w = i * 7, p = i * 3, q = i * 4, s = this.scale(i);
    for (let j = 0; j < 3; j++) out[o + j] = this.was[w + j] + (this.pos[p + j] - this.was[w + j]) * k;
    // Shrinking happens towards the ground, or it would end up floating.
    if (this.on[i] !== 3) out[o + 1] = this.floor[i] + (out[o + 1] - this.floor[i]) * (s < this.size[i] && this.age[i] > 0.2 ? s / this.size[i] : 1);
    out[o + 3] = s;
    let len = 0; for (let j = 0; j < 4; j++) { const v = this.was[w + 3 + j] + (this.quat[q + j] - this.was[w + 3 + j]) * k; out[o + 4 + j] = v; len += v * v; }
    len = 1 / Math.sqrt(len || 1); for (let j = 4; j < 8; j++) out[o + j] *= len;
  }
  /** The lowest point of a piece, for tests and shadows. */
  lowest(i: number) {
    let low = Infinity; const s = this.size[i], q = i * 4, [x, y, z, w] = [this.quat[q], this.quat[q + 1], this.quat[q + 2], this.quat[q + 3]];
    for (const [a, b, c, r] of touches[shapes[this.shape[i]]]) low = Math.min(low, (2 * (x * y + w * z) * a + (1 - 2 * (x * x + z * z)) * b + 2 * (y * z - w * x) * c - r) * s);
    return this.pos[i * 3 + 1] + low;
  }

  private keep(i: number) { const w = i * 7, p = i * 3, q = i * 4; for (let j = 0; j < 3; j++) this.was[w + j] = this.pos[p + j]; for (let j = 0; j < 4; j++) this.was[w + 3 + j] = this.quat[q + j]; }
  private turn(i: number) {
    const q = i * 4, n = i * 3, Q = this.quat, h = TICK / 2, a = this.spin[n] * h, b = this.spin[n + 1] * h, c = this.spin[n + 2] * h, x = Q[q], y = Q[q + 1], z = Q[q + 2], w = Q[q + 3];
    const X = x + a * w + b * z - c * y, Y = y + b * w + c * x - a * z, Z = z + c * w + a * y - b * x, W = w - a * x - b * y - c * z, k = 1 / Math.sqrt(X * X + Y * Y + Z * Z + W * W);
    Q[q] = X * k; Q[q + 1] = Y * k; Q[q + 2] = Z * k; Q[q + 3] = W * k;
  }
  private tick(i: number) {
    this.age[i] += TICK;
    if (this.age[i] >= this.life[i]) { this.on[i] = 0; this.live--; return; }
    if (this.on[i] === 2 || this.age[i] < 0) return;
    this.keep(i);
    const n = i * 3, P = this.pos, V = this.vel, O = this.spin;
    if (this.on[i] === 3) {
      const p = i * 7, A = this.path, u = along(this.age[i] / this.life[i]);
      for (let j = 0; j < 3; j++) P[n + j] = A[p + j] + (A[p + 3 + j] - A[p + j]) * u;
      P[n + 1] += A[p + 6] * 4 * u * (1 - u); this.turn(i); return;
    }
    const kind = shapes[this.shape[i]], { bounce, grip, inertia } = nature[kind], s = this.size[i];
    V[n + 1] -= GRAVITY * TICK;
    const nx = P[n] + V[n] * TICK, nz = P[n + 2] + V[n + 2] * TICK, g = this.height(nx, nz, this.floor[i]);
    // The ground ahead stands higher than the piece: that is a wall, not a step up.
    if (g > this.floor[i] + 0.12 && g > P[n + 1] + s * 0.2) { V[n] *= -0.35; V[n + 2] *= -0.35; } else { P[n] = nx; P[n + 2] = nz; this.floor[i] = g; }
    P[n + 1] += V[n + 1] * TICK; this.turn(i);
    const q = i * 4, Q = this.quat, x = Q[q], y = Q[q + 1], z = Q[q + 2], w = Q[q + 3], floor = this.floor[i], I = inertia * s * s, list = touches[kind];
    let deep = 0, met = false;
    for (let m = 0; m < list.length; m++) {
      const t = list[m], a = t[0], b = t[1], c = t[2], r = t[3];
      const ry = (2 * (x * y + w * z) * a + (1 - 2 * (x * x + z * z)) * b + 2 * (y * z - w * x) * c - r) * s, into = floor - (P[n + 1] + ry);
      if (into <= -0.002) continue;
      met = true; if (into > deep) deep = into;
      const rx = ((1 - 2 * (y * y + z * z)) * a + 2 * (x * y - w * z) * b + 2 * (x * z + w * y) * c) * s, rz = (2 * (x * z - w * y) * a + 2 * (y * z + w * x) * b + (1 - 2 * (x * x + y * y)) * c) * s;
      const down = V[n + 1] + O[n + 2] * rx - O[n] * rz;
      if (down >= 0) continue;
      const jn = (-down * (1 + (down < -0.9 ? bounce : 0))) / (1 + (rx * rx + rz * rz) / I);
      V[n + 1] += jn; O[n] -= (rz * jn) / I; O[n + 2] += (rx * jn) / I;
      // Rubbing: at most `grip` times the push, never enough to turn the slide around.
      const sx = V[n] + O[n + 1] * rz - O[n + 2] * ry, sz = V[n + 2] + O[n] * ry - O[n + 1] * rx, slide = Math.sqrt(sx * sx + sz * sz);
      if (slide < 1e-5) continue;
      const jt = Math.min(grip * jn, slide / (1 + (rx * rx + ry * ry + rz * rz) / I)) / slide, fx = -sx * jt, fz = -sz * jt;
      V[n] += fx; V[n + 2] += fz; O[n] += (ry * fz) / I; O[n + 1] += (rz * fx - rx * fz) / I; O[n + 2] -= (ry * fx) / I;
    }
    P[n + 1] += deep;
    const drag = met ? 0.955 : 0.998; let fast = 0;
    for (let j = 0; j < 3; j++) { O[n + j] = Math.max(-SPIN, Math.min(SPIN, O[n + j] * drag)); if (met) V[n + j] *= j === 1 ? 1 : 0.985; fast += V[n + j] * V[n + j] + O[n + j] * O[n + j] * s * s; }
    this.quiet[i] = met && fast < REST * REST ? this.quiet[i] + TICK : 0;
    if (this.quiet[i] > 0.1) { this.on[i] = 2; V[n] = V[n + 1] = V[n + 2] = O[n] = O[n + 1] = O[n + 2] = 0; this.keep(i); }
  }
}
