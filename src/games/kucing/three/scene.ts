import { axes, onGround, onScreen, Orbit, reach, viewProjection, type Axes, type V3 } from '../../../three/orbit';
import { bytes } from '../../../three/bytes';
import raw from './meshes.json';
import { catFrag, catVert, groundFrag, groundVert, LAYERS } from './shaders';

export type Look = { owner: 0 | 1; kind: 'kitten' | 'cat' };
export type Body = Look & {
  id: string;
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  tx: number; tz: number; // where the spring pulls it
  bx: number; bz: number; bvx: number; bvz: number; // bend
  sy: number; vsy: number; // stretch
  jig: number; scale: number; vs: number; goal: number; yaw: number; seed: number;
  mode: 'rest' | 'held' | 'drop' | 'fall' | 'leave' | 'win';
  age: number; blink: number; dead: boolean;
};
type Drop = { x: number; y: number; z: number; vx: number; vy: number; vz: number; r: number; owner: 0 | 1 };
export type Camera = { elevation: number; fov: number; halfWidth: number; targetY: number; targetZ: number };
export type GL = WebGL2RenderingContext & { endFrameEXP?: () => void };
export const BOARD_CAMERA: Camera = { elevation: 0.86, fov: 0.3, halfWidth: 3.44, targetY: 0.12, targetZ: -0.06 };

const SIZE = { kitten: 1.08, cat: 1.1 } as const;
type Mesh = { vao: WebGLVertexArrayObject; n: number };
type Setter = '1f' | '2f' | '3f' | '4f' | '1i' | '4fv' | 'Matrix4fv';
type Prog = { p: WebGLProgram; set: (kind: Setter, name: string, ...v: unknown[]) => void };

let decoded: Record<string, { v: Uint8Array; i: Uint8Array }> | null = null;
const meshes = () => (decoded ??= Object.fromEntries(Object.entries(raw).map(([k, m]) => [k, { v: bytes(m.v), i: bytes(m.i) }])));
const linear = (hex: string): V3 => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2) as V3;

/** Furry soft-body cats on a tray. Owns physics and drawing; knows nothing about rules or React. */
export class JellyScene {
  bodies = new Map<string, Body>();
  drops: Drop[] = [];
  marks: { x: number; z: number; owner: 0 | 1; amp?: number }[] = [];
  onLand?: (b: Body) => void;
  private wave = { x: 0, z: 0, t: 9, amp: 0 };
  private time = 0;
  private skip = false; private drawn = new Float32Array(16);
  private gl: GL; private ground: Prog; private jelly: Prog; private quad: WebGLVertexArrayObject; private mesh: Record<string, Mesh> = {};
  private eye: V3 = [0, 1, 1]; private look: Axes = axes(0, 1); view: Orbit;
  private tan: [number, number] = [1, 1]; private vp = new Float32Array(16);
  private bg: V3; private w = 0; private h = 0;

  setMarks(marks: JellyScene['marks']) { this.marks = marks; }

  constructor(gl: GL, private opts: { bg: string; grid: boolean; camera?: Camera; cutout?: boolean }) {
    this.gl = gl;
    this.view = new Orbit((opts.camera ?? BOARD_CAMERA).elevation, 3);
    this.bg = linear(opts.bg);
    this.ground = this.program(groundVert, groundFrag);
    this.jelly = this.program(catVert, catFrag);
    this.quad = gl.createVertexArray()!;
    gl.bindVertexArray(this.quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    for (const [name, m] of Object.entries(meshes())) {
      const vao = gl.createVertexArray()!;
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, m.v, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 4, gl.SHORT, true, 16, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 4, gl.SHORT, true, 16, 8);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.i, gl.STATIC_DRAW);
      this.mesh[name] = { vao, n: m.i.length / 2 };
    }
    gl.bindVertexArray(null);
    this.resize(gl.drawingBufferWidth, gl.drawingBufferHeight);
  }

  private program(vs: string, fs: string): Prog {
    const gl = this.gl;
    const p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src.trim());
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`Shader: ${gl.getShaderInfoLog(s)}`);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`Program: ${gl.getProgramInfoLog(p)}`);
    const cache = new Map<string, WebGLUniformLocation | null>();
    return {
      p,
      set: (kind, name, ...v) => {
        if (!cache.has(name)) cache.set(name, gl.getUniformLocation(p, name));
        const at = cache.get(name);
        // The compiler drops uniforms a shader never reads. WebGL ignores writes to those, but expo-gl
        // on iOS turns the null location into 0 and overwrites whichever uniform really lives there.
        if (at) (gl as unknown as Record<string, (...a: unknown[]) => void>)[`uniform${kind}`](at, ...v);
      },
    };
  }

  resize(w: number, h: number) { if (w && h) { this.w = w; this.h = h; this.reframe(); } }

  /** Pull the camera back until `halfWidth` fits at the near edge, whatever the aspect ratio, then add what the player did. */
  reframe() {
    const c = this.opts.camera ?? BOARD_CAMERA, v = this.view, { grid } = this.opts;
    const ty = Math.tan(c.fov / 2), tx = (ty * this.w) / this.h;
    this.look = axes(v.yaw, c.elevation + v.tilt); this.tan = [tx, ty];
    const near = grid ? 3.36 : 0;
    let dist = Math.max(c.halfWidth / tx + near * Math.cos(c.elevation), grid ? (4.05 * Math.sin(c.elevation)) / ty : 0);
    if (grid && (v.yaw || v.tilt)) { // corners stick out once the tray is turned
      const pts = [[-1, -1], [1, -1], [-1, 1], [1, 1]].flatMap(([a, b]): V3[] => [[a * 3.36, 0, b * 3.36], [a * 2.6, 1.3, b * 2.6]]), aim: V3 = [0, c.targetY, 0];
      dist *= reach(pts, aim, this.look, this.tan) / reach(pts, aim, axes(0, c.elevation), this.tan);
    }
    dist /= v.zoom;
    const { fwd } = this.look;
    this.eye = [v.x - fwd[0] * dist, c.targetY - fwd[1] * dist, c.targetZ + v.z - fwd[2] * dist];
    viewProjection(this.vp, this.eye, this.look, this.tan, 1, 80);
  }
  matrix() { return Array.from(this.vp); }

  /** Where a touch (0..1 across the view) lands on the tray surface. */
  pick(u: number, v: number) { return onGround(u, v, this.eye, this.look, this.tan); }

  /** Inverse of pick: where a point on the tray appears, 0..1 across the view. */
  project(x: number, z: number) { return onScreen(this.vp, x, 0, z); }

  add(id: string, look: Look, x: number, z: number, init: Partial<Body> = {}): Body {
    const b: Body = {
      id, ...look, x, y: 0, z, vx: 0, vy: 0, vz: 0, tx: x, tz: z, bx: 0, bz: 0, bvx: 0, bvz: 0, sy: 1, vsy: 0, jig: 0,
      scale: 1, vs: 0, goal: 1, yaw: look.kind === 'kitten' ? 0.55 : 0.3, seed: Math.random() * 40, mode: 'rest', age: 0, blink: 1 + Math.random() * 4, dead: false, ...init,
    };
    this.bodies.set(id, b);
    return b;
  }
  splashAt(x: number, z: number, amp: number) { this.wave = { x, z, t: 0, amp }; }
  spray(b: Body, n: number, power: number) {
    for (let i = 0; i < n && this.drops.length < 48; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.6, s = power * (0.6 + Math.random() * 0.7), r = b.kind === 'cat' ? 0.36 : 0.3;
      this.drops.push({ x: b.x + Math.cos(a) * r, y: 0.08, z: b.z + Math.sin(a) * r, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: 0.5 + Math.random() * 0.7, r: 0.05 + Math.random() * 0.04, owner: b.owner });
    }
  }
  poke(b: Body, dx = 0, dz = 0) { b.vsy -= 5; b.jig = Math.min(1.4, b.jig + 0.9); b.bvx += dx * 9; b.bvz += dz * 9; b.blink = 0.0; }

  step(dtReal: number) {
    if (this.view.homing) { this.view.step(Math.min(dtReal, 1 / 20)); this.reframe(); }
    const total = Math.min(dtReal, 1 / 20), n = Math.max(1, Math.ceil(total / (1 / 120)));
    for (let i = 0; i < n; i++) this.sub(total / n);
  }
  private sub(dt: number) {
    this.time += dt; this.wave.t += dt;
    for (const b of this.bodies.values()) {
      b.age += dt;
      let ax = 0, az = 0;
      if (b.mode === 'fall') {
        b.vy -= 15 * dt; b.y += b.vy * dt;
        if (b.y < -0.6 && b.goal > 0) { b.y = -0.6; b.vy = 0; b.vx *= 0.2; b.vz *= 0.2; b.vsy = -9; b.jig = 1; b.goal = 0; }
        else if (b.goal === 0) { b.y = -0.6; b.vy = 0; }
        if (b.goal === 0 && b.scale < 0.05) b.dead = true;
      } else {
        const k = b.mode === 'held' ? 260 : 150, c = b.mode === 'held' ? 24 : 15;
        ax = k * (b.tx - b.x) - c * b.vx; az = k * (b.tz - b.z) - c * b.vz;
        b.vx += ax * dt; b.vz += az * dt;
        if (b.mode === 'held') { const ay = 200 * (0.5 + 0.035 * Math.sin(this.time * 5) - b.y) - 20 * b.vy; b.vy += ay * dt; b.y += b.vy * dt; }
        else if (b.y > 0 || b.vy > 0) {
          b.vy -= (b.mode === 'leave' ? 10 : 30) * dt; b.y += b.vy * dt;
          if (b.y <= 0) {
            const hit = -b.vy; b.y = 0; b.vy = 0;
            b.vsy -= Math.min(11, hit * 1.9); b.jig = Math.min(1.5, b.jig + hit * 0.2);
            if (b.mode === 'drop') { b.mode = 'rest'; this.splashAt(b.x, b.z, b.kind === 'cat' ? 1 : 0.7); this.spray(b, b.kind === 'cat' ? 12 : 8, b.kind === 'cat' ? 2.6 : 2); this.onLand?.(b); }
          }
        }
        if (b.mode === 'leave' && b.age > 0.12) { b.goal = 0; if (b.scale < 0.05) b.dead = true; }
        if (b.mode === 'win' && b.y === 0 && b.age > 0.95) { b.age = 0; b.vy = 4.4; b.vsy = 5; }
      }
      b.x += b.vx * dt; b.z += b.vz * dt;
      // The top lags behind the base: that lag is the wobble.
      b.bvx += (-150 * b.bx - 6.2 * b.bvx - ax * 0.42) * dt; b.bvz += (-150 * b.bz - 6.2 * b.bvz - az * 0.42) * dt;
      b.bx = clamp(b.bx + b.bvx * dt, -0.75, 0.75); b.bz = clamp(b.bz + b.bvz * dt, -0.75, 0.75);
      const airy = b.y > 0.02 ? 1 + clamp(Math.abs(b.vy) * 0.035, 0, 0.22) : 1;
      b.vsy += (240 * (airy - b.sy) - 7.5 * b.vsy) * dt; b.sy = clamp(b.sy + b.vsy * dt, 0.5, 1.5);
      const ks = b.goal === 0 ? 0 : 1;
      if (ks) { b.vs += (260 * (b.goal - b.scale) - 13 * b.vs) * dt; b.scale += b.vs * dt; } else b.scale = Math.max(0, b.scale - dt * 4.2);
      b.jig *= Math.exp(-3.4 * dt);
      b.blink -= dt; if (b.blink < -0.14) b.blink = 2 + Math.random() * 5;
      if (b.dead) this.bodies.delete(b.id);
    }
    this.drops = this.drops.filter((d) => {
      d.vy -= 3 * dt; d.r -= dt * 0.16; d.vx *= 1 - 3 * dt; d.vz *= 1 - 3 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      if (d.y < d.r * 0.4) { d.y = d.r * 0.4; d.vy *= -0.25; d.vx *= 0.8; d.vz *= 0.8; d.r -= dt * 0.35; }
      return d.r > 0.012;
    });
  }

  /** Nothing but breathing going on. */
  private resting() {
    if (this.drops.length || this.wave.t < 0.6 || this.vp.some((v, i) => v !== this.drawn[i])) return false;
    for (const b of this.bodies.values()) if (b.mode !== 'rest' || b.y > 0 || b.jig > 0.02 || b.blink < 0.05 || Math.abs(b.scale - b.goal) > 0.002 || Math.abs(b.vx) + Math.abs(b.vz) + Math.abs(b.bvx) + Math.abs(b.bvz) + Math.abs(b.vsy) > 0.02) return false;
    return true;
  }

  render() {
    // Breathing is too slow to need every frame, and fur is the dearest thing to draw.
    if (this.resting() && (this.skip = !this.skip)) return;
    this.drawn.set(this.vp);
    const gl = this.gl;
    gl.viewport(0, 0, this.w, this.h);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
    gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const list = [...this.bodies.values()];
    const blobs = new Float32Array(24 * 4); let nb = 0;
    for (const b of list) {
      if (nb >= 24 || b.y < -0.1 || b.scale < 0.05) continue;
      const k = 1 / (1 + b.y * 2.2);
      blobs.set([b.x, b.z, (b.kind === 'cat' ? 0.42 : 0.34) * SIZE[b.kind] * b.scale * (1 + b.y * 0.35) * (2 - b.sy), (b.owner === 0 ? 1 : -1) * k], nb++ * 4);
    }
    const marks = new Float32Array(8 * 4); const nm = Math.min(8, this.marks.length);
    this.marks.slice(0, 8).forEach((m, i) => marks.set([m.x, m.z, m.amp ?? 1, m.owner === 0 ? 1 : -1], i * 4));
    const w = this.wave, wave = [w.x, w.z, 0.3 + w.t * 4.2, w.amp * Math.max(0, 1 - w.t / 0.55)] as const;

    for (const q of [this.ground, this.jelly]) {
      gl.useProgram(q.p);
      q.set('Matrix4fv', 'uViewProj', false, this.vp);
      q.set('3f', 'uEye', ...this.eye);
      q.set('3f', 'uBg', ...this.bg);
      q.set('1f', 'uGrid', this.opts.grid ? 1 : 0);
      q.set('4fv', 'uBlobs', blobs);
      q.set('1i', 'uBlobCount', nb);
      q.set('4fv', 'uMarks', marks);
      q.set('1i', 'uMarkCount', nm);
      q.set('4f', 'uWave', ...wave);
      q.set('1f', 'uTime', this.time);
    }
    const g = this.ground;
    gl.useProgram(g.p);
    gl.disable(gl.CULL_FACE);
    g.set('3f', 'uRight', ...this.look.right); g.set('3f', 'uUp', ...this.look.up); g.set('3f', 'uFwd', ...this.look.fwd);
    g.set('2f', 'uTan', ...this.tan);
    gl.bindVertexArray(this.quad);
    if (!this.opts.cutout) gl.drawArrays(gl.TRIANGLES, 0, 3);

    const j = this.jelly;
    gl.useProgram(j.p);
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    j.set('1f', 'uPuff', 0);
    for (const b of list) {
      const m = this.mesh[b.kind];
      gl.bindVertexArray(m.vao);
      j.set('1f', 'uOwner', b.owner === 0 ? 1 : -1);
      j.set('1f', 'uCat', b.kind === 'cat' ? 1 : 0);
      j.set('1f', 'uBlink', b.blink < 0 ? 1 : 0);
      j.set('1f', 'uSeed', b.seed);
      j.set('3f', 'uPos', b.x, b.y, b.z);
      j.set('4f', 'uBody', b.scale * SIZE[b.kind], b.sy + 0.014 * Math.sin(this.time * 2.2 + b.seed), b.jig, b.yaw);
      j.set('2f', 'uBend', b.bx, b.bz);
      j.set('1f', 'uPose', this.opts.grid ? (b.kind === 'cat' ? 0.34 : 0.12) : 0);
      j.set('1f', 'uFur', 0);
      gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
      const fur = this.mesh[`${b.kind}Fur`];
      gl.bindVertexArray(fur.vao);
      j.set('1f', 'uFur', 1);
      gl.drawElementsInstanced(gl.TRIANGLES, fur.n, gl.UNSIGNED_SHORT, 0, LAYERS);
    }
    if (this.drops.length) {
      j.set('1f', 'uPuff', 1); j.set('1f', 'uFur', 0);
      gl.bindVertexArray(this.mesh.ball.vao);
      j.set('2f', 'uBend', 0, 0);
      for (const d of this.drops) {
        j.set('1f', 'uOwner', d.owner === 0 ? 1 : -1);
        j.set('3f', 'uPos', d.x, d.y, d.z);
        j.set('4f', 'uBody', d.r * 2, 1, 0, 0);
        gl.drawElements(gl.TRIANGLES, this.mesh.ball.n, gl.UNSIGNED_SHORT, 0);
      }
    }
    gl.bindVertexArray(null);
    gl.flush();
    gl.endFrameEXP?.();
  }
}
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
