import type { V3 } from '../../../../three/orbit';
import { along } from './physics.ts';

/** Where each hand-shaped sprite sits in the painted sheet. */
export const S = { flame: 0, puff: 4, shard: 6, ember: 7, star: 8, ring: 9, petal: 10, scale: 11, drop: 12, glow: 13, streak: 14, claw: 15 } as const;
export const D = { shock: 0, crack: 1, seal: 2, pool: 3, focus: 4, crown: 5 } as const;
/** Three colours for everything: a hot core, the body, and a darker edge that keeps the shape clear on any ground. Bytes. */
export type Ramp = readonly number[];
/** How one kind of particle looks and moves. Written once; the pool only keeps its number. */
export type Look = {
  s: number; frames?: number;      // sprite, and how many follow it as a flipbook
  layer: 0 | 1 | 2;                // smoke, bodies, light
  a: number; add?: number; glow?: number; // how solid, how much it adds to what is behind, how much it blooms
  from: number; to: number;        // size at birth and at the end, times its own size
  hold?: number;                   // when it starts to be eaten away, 0..1
  fade?: number;                   // when it starts to go clear, 0..1
  soft?: number;                   // width of its edge
  g?: number; drag?: number; curl?: number; rise?: number;
  spin?: number; aim?: number;     // turn per second at most; or point along its path, stretched by speed
  swirl?: number; pull?: number;   // round and towards the middle it was given
  wide?: number;                   // width against height
};
export const PARTICLES = 456, MOTES = 44, FLOATS = 13, DECALS = 24, TRAILS = 16, SEGMENTS = 14, CORNERS = (SEGMENTS + 1) * 2;
/** Repeatable chance. */
export class Dice {
  private s: number;
  constructor(seed = 7) { this.s = seed; }
  next() { let t = (this.s = (this.s + 0x6d2b79f5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  between(a: number, b: number) { return a + (b - a) * this.next(); }
}
const N = 16; // x y z, vx vy vz, age life, size turn spin, floor seed, middle x z, strength
export class Particles {
  live = 0; private top = 0; private d = new Float32Array(PARTICLES * N); private look: (Look | null)[] = Array.from({ length: PARTICLES }, () => null); private ramp: Ramp[] = Array.from({ length: PARTICLES }, () => []);
  private dice: Dice;
  constructor(dice: Dice) { this.dice = dice; }
  /** `wait` holds it back; `cx`, `cz` is the middle for looks that swirl or pull. */
  add(look: Look, ramp: Ramp, x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, floor: number, wait = 0, cx = x, cz = z, strength = 1): boolean {
    let i = 0; while (i < PARTICLES && this.look[i]) i++;
    if (i === PARTICLES) return false;
    const d = this.d, o = i * N, r = this.dice;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz; d[o + 6] = -wait; d[o + 7] = life; d[o + 8] = size;
    d[o + 9] = look.s === S.puff ? r.between(-0.5, 0.5) : look.s === S.star || look.s === S.glow || look.s === S.flame ? r.between(-0.15, 0.15) : r.between(-3.1, 3.1);
    d[o + 10] = (look.spin ?? 0) * r.between(-1, 1); d[o + 11] = floor; d[o + 12] = r.next(); d[o + 13] = cx; d[o + 14] = cz; d[o + 15] = strength;
    this.look[i] = look; this.ramp[i] = ramp; this.live++; this.top = Math.max(this.top, i + 1);
    return true;
  }
  clear() { this.look.fill(null); this.live = 0; this.top = 0; }
  step(dt: number) {
    if (!this.live) return;
    const d = this.d;
    for (let i = 0; i < this.top; i++) {
      const k = this.look[i]; if (!k) continue;
      const o = i * N, t = (d[o + 6] += dt);
      if (t >= d[o + 7]) { this.look[i] = null; this.live--; continue; }
      if (t < 0) continue;
      const slow = Math.exp(-(k.drag ?? 0) * dt), c = k.curl ?? 0;
      let vx = d[o + 3] * slow, vy = d[o + 4] * slow, vz = d[o + 5] * slow; vy += ((k.rise ?? 0) - (k.g ?? 0)) * dt;
      // A flow that never bunches things up: each axis is pushed by where it is on the others.
      if (c) { const s = d[o + 12] * 6.28; vx += c * dt * (Math.sin(d[o + 1] * 3.1 + s) + Math.cos(d[o + 2] * 2.3 + s)); vy += c * dt * 0.4 * Math.sin(d[o] * 2.7 + s); vz += c * dt * (Math.sin(d[o] * 2.9 - s) + Math.cos(d[o + 1] * 2.1 + s)); }
      if (k.swirl || k.pull) {
        const X = d[o] - d[o + 13], Z = d[o + 2] - d[o + 14], a = (k.swirl ?? 0) * dt, ca = Math.cos(a), sa = Math.sin(a), in_ = Math.exp(-(k.pull ?? 0) * dt);
        d[o] = d[o + 13] + (X * ca - Z * sa) * in_; d[o + 2] = d[o + 14] + (X * sa + Z * ca) * in_;
      }
      d[o] += vx * dt; d[o + 1] += vy * dt; d[o + 2] += vz * dt;
      // What falls to the ground stays there and is eaten away.
      if (k.g && d[o + 1] < d[o + 11] + 0.03) { d[o + 1] = d[o + 11] + 0.03; vx *= 0.8; vz *= 0.8; vy = Math.abs(vy) * 0.2; d[o + 10] *= 0.8; }
      d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz; d[o + 9] += d[o + 10] * dt;
    }
    while (this.top && !this.look[this.top - 1]) this.top--;
  }
  /** Writes what is seen, smoke first and light last. Returns how many. */
  fill(right: V3, up: V3, f: Float32Array, b: Uint8Array): number {
    let n = 0; const d = this.d;
    for (let layer = 0; layer < 3 && this.live; layer++) for (let i = 0; i < this.top; i++) {
      const k = this.look[i]; if (!k || k.layer !== layer) continue;
      const o = i * N, t = d[o + 6] / d[o + 7]; if (t < 0) continue;
      const w = n * FLOATS, u = 1 - t, size = d[o + 8] * (k.from + (k.to - k.from) * (1 - u * u * u)), hold = k.hold ?? 0.35, fade = k.fade ?? 0.7;
      let tall = size, turn = d[o + 9];
      if (k.aim !== undefined) {
        const vx = d[o + 3], vy = d[o + 4], vz = d[o + 5], r = vx * right[0] + vy * right[1] + vz * right[2], q = vx * up[0] + vy * up[1] + vz * up[2];
        turn = Math.atan2(-r, q); tall = size * (1 + k.aim * Math.min(8, Math.sqrt(r * r + q * q)));
      }
      f[w] = d[o]; f[w + 1] = d[o + 1]; f[w + 2] = d[o + 2]; f[w + 3] = size * (k.wide ?? 1); f[w + 4] = tall; f[w + 5] = turn;
      f[w + 6] = k.s + (k.frames ? Math.floor((d[o + 12] * k.frames + t * k.frames * 1.6) % k.frames) : 0);
      f[w + 7] = t < hold ? 0 : (t - hold) / (1 - hold); f[w + 8] = d[o + 11]; f[w + 9] = k.soft ?? 0.05;
      const a = k.a * d[o + 15] * Math.min(1, d[o + 6] / 0.035) * (t < fade ? 1 : (1 - t) / (1 - fade));
      bytes(b, (w + 10) * 4, this.ramp[i], a, k.add ?? 0, k.glow ?? 0); n++;
    }
    return n;
  }
}
export const bytes = (b: Uint8Array, o: number, c: Ramp, x: number, y: number, z: number) => {
  for (let j = 0; j < 3; j++) { b[o + j] = c[j]; b[o + 4 + j] = c[3 + j]; b[o + 8 + j] = c[6 + j]; }
  b[o + 3] = Math.min(255, x * 255); b[o + 7] = Math.min(255, y * 255); b[o + 11] = Math.min(255, z * 255);
};

/** Paint and light lying on the ground. */
const M = 12; // x y z, from to, turn, kind, age life, strength add glow
export class Decals {
  live = 0; private d = new Float32Array(DECALS * M); private on = new Uint8Array(DECALS); private ramp: Ramp[] = Array.from({ length: DECALS }, () => []);
  add(kind: number, ramp: Ramp, x: number, y: number, z: number, from: number, to: number, life: number, wait = 0, turn = 0, a = 1, add = 0.3, glow = 0.6): boolean {
    let i = 0; while (i < DECALS && this.on[i]) i++;
    if (i === DECALS) return false;
    const d = this.d, o = i * M; d[o] = x; d[o + 1] = y + 0.035; d[o + 2] = z; d[o + 3] = from; d[o + 4] = to; d[o + 5] = turn; d[o + 6] = kind; d[o + 7] = -wait; d[o + 8] = life; d[o + 9] = a; d[o + 10] = add; d[o + 11] = glow;
    this.on[i] = 1; this.ramp[i] = ramp; this.live++; return true;
  }
  clear() { this.on.fill(0); this.live = 0; }
  step(dt: number) { for (let i = 0; i < DECALS && this.live; i++) if (this.on[i] && (this.d[i * M + 7] += dt) >= this.d[i * M + 8]) { this.on[i] = 0; this.live--; } }
  fill(f: Float32Array, b: Uint8Array): number {
    let n = 0; const d = this.d;
    for (let i = 0; i < DECALS && this.live; i++) {
      const o = i * M, t = d[o + 7] / d[o + 8]; if (!this.on[i] || t < 0) continue;
      const w = n * FLOATS, u = 1 - t, open = 1 - u * u * u * u;
      f[w] = d[o]; f[w + 1] = d[o + 1]; f[w + 2] = d[o + 2]; f[w + 3] = d[o + 3] + (d[o + 4] - d[o + 3]) * open; f[w + 4] = t; f[w + 5] = d[o + 5]; f[w + 6] = d[o + 6]; f[w + 7] = open; f[w + 8] = 0; f[w + 9] = 0;
      bytes(b, (w + 10) * 4, this.ramp[i], d[o + 9], d[o + 10], d[o + 11]); n++;
    }
    return n;
  }
}

/** A brush stroke behind something that flies along an arc. It is worked out from the arc, so it has no memory to keep. */
const K = 12; // from, to, high, age last, width, how much of the way it covers, glow
export class Trails {
  live = 0; private d = new Float32Array(TRAILS * K); private on = new Uint8Array(TRAILS); private ramp: Ramp[] = Array.from({ length: TRAILS }, () => []);
  static readonly out = 0.2;
  add(ramp: Ramp, x: number, y: number, z: number, tx: number, ty: number, tz: number, high: number, last: number, wait: number, width: number, long = 0.55, glow = 0.8): boolean {
    let i = 0; while (i < TRAILS && this.on[i]) i++;
    if (i === TRAILS) return false;
    const d = this.d, o = i * K; d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = tx; d[o + 4] = ty; d[o + 5] = tz; d[o + 6] = high; d[o + 7] = -wait; d[o + 8] = last; d[o + 9] = width; d[o + 10] = long; d[o + 11] = glow;
    this.on[i] = 1; this.ramp[i] = ramp; this.live++; return true;
  }
  clear() { this.on.fill(0); this.live = 0; }
  step(dt: number) { for (let i = 0; i < TRAILS && this.live; i++) if (this.on[i] && (this.d[i * K + 7] += dt) >= this.d[i * K + 8] + Trails.out) { this.on[i] = 0; this.live--; } }
  /** Position, across, along, how much is left; then the three colours: nine numbers a corner. Returns how many trails. */
  fill(eye: V3, f: Float32Array, b: Uint8Array): number {
    let n = 0; const d = this.d;
    for (let i = 0; i < TRAILS && this.live; i++) {
      const o = i * K, t = d[o + 7], last = d[o + 8]; if (!this.on[i] || t <= 0) continue;
      const head = Math.min(1, t / last), out = Math.max(0, (t - last) / Trails.out), long = d[o + 10] * Math.min(1, t / last / 0.5), tail = Math.max(0, head - long * (1 - out));
      for (let s = 0; s <= SEGMENTS; s++) {
        const v = s / SEGMENTS, u = along(tail + (head - tail) * v), hx = d[o + 3] - d[o], hy = d[o + 4] - d[o + 1], hz = d[o + 5] - d[o + 2];
        const x = d[o] + hx * u, y = d[o + 1] + hy * u + d[o + 6] * 4 * u * (1 - u), z = d[o + 2] + hz * u, dy = hy + d[o + 6] * 4 * (1 - 2 * u), ex = eye[0] - x, ey = eye[1] - y, ez = eye[2] - z;
        // Across the path and across the line of sight: the stroke always shows its flat side.
        let ax = dy * ez - hz * ey, ay = hz * ex - hx * ez, az = hx * ey - dy * ex; const l = d[o + 9] * 0.5 / (Math.sqrt(ax * ax + ay * ay + az * az) || 1); ax *= l; ay *= l; az *= l;
        for (let e = 0; e < 2; e++) {
          const w = ((n * (SEGMENTS + 1) + s) * 2 + e) * 9, q = e * 2 - 1;
          f[w] = x + ax * q; f[w + 1] = y + ay * q; f[w + 2] = z + az * q; f[w + 3] = q; f[w + 4] = v; f[w + 5] = out;
          bytes(b, (w + 6) * 4, this.ramp[i], 1, 0.35, d[o + 11]);
        }
      }
      n++;
    }
    return n;
  }
}
