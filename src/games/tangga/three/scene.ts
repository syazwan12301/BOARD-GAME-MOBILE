import { DX, DZ, FLOWERS_EACH, gridOf, MAPS, N, SPAN } from '../engine';
import type { GL } from '../../../three/SceneView';
import type { Piece, Spot, Tower } from '../types';
import raw from './meshes.json';
import { groundFrag, groundVert, pieceFrag, pieceVert } from './shaders';

type V3 = [number, number, number];
type Setter = '1f' | '2f' | '3f' | '4fv' | '1i' | 'Matrix4fv';
type Prog = { p: WebGLProgram; set: (kind: Setter, name: string, ...v: unknown[]) => void };
type MeshName = keyof typeof raw;
type Mesh = { vao: WebGLVertexArrayObject; n: number; inst: WebGLBuffer; room: number };
type Item = { p: Piece; draft: boolean; wait: number; y: number; vy: number; sy: number; vsy: number; seed: number; landed: boolean };
type Guest = { mesh: MeshName; at: V3; from: V3; t: number; sy: number; vsy: number; yaw: number; size: number; shown: boolean };
type Crumb = { x: number; y: number; z: number; vx: number; vy: number; vz: number; r: number };

export const LEVEL = 0.86;
const MID = (N - 1) / 2, SIDE = 12.9, W = 26, ACROSS = 8, DOWN = 5, FLOATS = 12;
const KIND: Record<MeshName, number> = { block: 0, tall: 0, bridge: 1, sprout: 2, fern: 2, lotong: 3, frog: 4, butterfly: 5, ball: 6, pot: 7 };
const TABLE = -0.68, LEAF = ['sprout', 'fern', 'pot'] as const;
const bytes = (b64: string) => { const s = atob(b64); const a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };
const linear = (hex: string): V3 => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2) as V3;
const keyOf = (p: Piece) => `${p.k}${p.x},${p.y},${p.z},${p.d ?? ''}`;
const world = (s: Spot): V3 => [s.x - MID, s.y * LEVEL, s.z - MID];

/** The tray, the tower on it and its three visitors. Knows where things stand, not whose turn it is. */
export class TowerScene {
  onLand?: (k: Piece['k']) => void;
  yaw = 0.1; zoom = 1;
  private items = new Map<string, Item>(); private crumbs: Crumb[] = [];
  private guest: Record<'lotong' | 'frog' | 'butterfly', Guest>;
  private time = 0; private calm = false;
  private gl: GL; private ground: Prog; private piece: Prog; private quad: WebGLVertexArrayObject; private mesh = {} as Record<MeshName, Mesh>;
  private tex: WebGLTexture; private solid = new Uint8Array(W * ACROSS * W * DOWN * 4); private stale = true;
  private eye: V3 = [0, 1, 1]; private right: V3 = [1, 0, 0]; private up: V3 = [0, 1, 0]; private fwd: V3 = [0, 0, -1];
  private tan: [number, number] = [1, 1]; private vp = new Float32Array(16); private w = 0; private h = 0; private aspect = 0;
  private dist = 0; private aim: V3 = [0, 1, 0]; private focus: V3 | null = null; private bg: V3; private ground8 = new Float32Array(64); private left = [0, 0, 0];

  constructor(gl: GL, private opts: { bg: string; elevation?: number; cutout?: boolean }) {
    this.gl = gl; this.bg = linear(opts.bg);
    this.ground = this.program(groundVert, groundFrag); this.piece = this.program(pieceVert, pieceFrag);
    this.quad = gl.createVertexArray()!;
    gl.bindVertexArray(this.quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    for (const [name, m] of Object.entries(raw) as [MeshName, { v: string; i: string }][]) {
      const vao = gl.createVertexArray()!, idx = bytes(m.i);
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, bytes(m.v), gl.STATIC_DRAW);
      for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.SHORT, true, 16, i * 8); }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
      const inst = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, inst);
      for (const i of [0, 1, 2]) { gl.enableVertexAttribArray(2 + i); gl.vertexAttribPointer(2 + i, 4, gl.FLOAT, false, FLOATS * 4, i * 16); gl.vertexAttribDivisor(2 + i, 1); }
      this.mesh[name] = { vao, n: idx.length / 2, inst, room: 0 };
    }
    gl.bindVertexArray(null);
    this.tex = gl.createTexture()!;
    const seat = (mesh: MeshName, size: number, at: V3, shown: boolean): Guest => ({ mesh, at, from: at, t: 1, sy: 1, vsy: 0, yaw: 0, size, shown });
    this.guest = { lotong: seat('lotong', 2.1, [-7, TABLE, 15.1], true), frog: seat('frog', 2.0, [5.6, TABLE, 15], false), butterfly: seat('butterfly', 1.9, [0, 2, 15], false) };
    this.resize(gl.drawingBufferWidth, gl.drawingBufferHeight);
  }

  private program(vs: string, fs: string): Prog {
    const gl = this.gl, p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src.trim()); gl.compileShader(s);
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
        // Never write to a missing uniform: expo-gl on iOS would overwrite location 0 instead.
        if (at) (gl as unknown as Record<string, (...a: unknown[]) => void>)[`uniform${kind}`](at, ...v);
      },
    };
  }

  /** Bring the table in line with the game. New pieces drop in one after another from the bottom up. */
  sync(s: Tower, draft: Piece[] = [], opts: { still?: boolean; visitors?: boolean } = {}) {
    MAPS[s.map].join('').split('').forEach((c, i) => { this.ground8[i] = 'LDG'.indexOf(c); });
    this.left = [0, 1, 2].map((t) => FLOWERS_EACH - [...s.pieces, ...draft].filter((p) => p.k === 'flower' && p.c === t).length);
    const want = new Map<string, { p: Piece; draft: boolean }>();
    for (const p of s.pieces) want.set(keyOf(p), { p, draft: false });
    for (const p of draft) want.set(keyOf(p), { p, draft: true });
    for (const k of this.items.keys()) if (!want.has(k)) { this.items.delete(k); this.stale = true; }
    let wait = 0;
    for (const [k, v] of want) {
      const old = this.items.get(k);
      if (old) { old.p = v.p; old.draft = v.draft; continue; }
      this.items.set(k, { ...v, wait: opts.still ? 0 : wait, y: opts.still ? 0 : 2.4, vy: 0, sy: 1, vsy: 0, seed: (v.p.x * 7 + v.p.z * 13 + v.p.y * 3) % 17, landed: !!opts.still });
      wait += 0.075; this.stale = true;
    }
    const { lotong, frog, butterfly } = this.guest;
    this.send(lotong, s.lotong ? world(s.lotong) : [-7, TABLE, 15.1], opts.still);
    lotong.shown = opts.visitors !== false;
    for (const [g, spot, home] of [[frog, s.frog, [5.6, TABLE, 15]], [butterfly, s.butterfly, [0, 1.2, 15]]] as const) {
      g.shown = s.guests && opts.visitors !== false;
      const to = spot ? world(spot) : ([...home] as V3);
      if (g === butterfly && spot) to[1] += 0.2;
      this.send(g, to, opts.still);
    }
  }
  private send(g: Guest, to: V3, still?: boolean) {
    if (g.at.every((v, i) => Math.abs(v - to[i]) < 1e-3)) return;
    g.from = still ? to : this.where(g); g.at = to; g.t = still ? 1 : 0; g.vsy += 4; this.stale = true;
  }
  /** Mid-hop position: a high arc from the old seat to the new one. */
  private where(g: Guest): V3 {
    const t = g.t * g.t * (3 - 2 * g.t), up = Math.max(1.6, Math.abs(g.at[1] - g.from[1]) * 0.6 + 1.6);
    return [0, 1, 2].map((i) => g.from[i] + (g.at[i] - g.from[i]) * t + (i === 1 ? Math.sin(Math.PI * t) * up : 0)) as V3;
  }
  lookAt(s: Spot | null) { this.focus = s && world(s); }
  turn(by: number) { this.yaw -= by; }
  pinch(by: number) { this.zoom = Math.max(1, Math.min(3, this.zoom * by)); }
  poke() { const g = this.guest.lotong; g.vsy -= 6; }

  resize(w: number, h: number) { if (w && h) { this.w = w; this.h = h; this.aspect = w / h; if (!this.dist) this.frame(1); } }

  /** Back the camera off until the tray, its visitors and the whole tower are in view, easing toward it. */
  private frame(ease: number) {
    const el = this.opts.elevation ?? 1.02, ty = Math.tan(0.15), tx = ty * this.aspect;
    const se = Math.sin(el), ce = Math.cos(el), sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    this.fwd = [-sy * ce, -se, -cy * ce]; this.right = [cy, 0, -sy]; this.up = [-sy * se, ce, -cy * se]; this.tan = [tx, ty];
    let peak = 2;
    for (const { p } of this.items.values()) peak = Math.max(peak, (p.y + (p.k === 'tall' ? 3 : 1)) * LEVEL + 1);
    const pts: V3[] = [[-1, -1], [1, -1], [-1, 1], [1, 1]].flatMap(([a, b]): V3[] => [[a * (SIDE - 0.1), 0, b * (SIDE - 0.1)], [a * 6, peak, b * 6]]);
    if (!this.opts.cutout) pts.push([-7, TABLE, 15.6], [5.6, TABLE, 15.6]);
    const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    // Centre vertically on what is there, then find the distance every point needs.
    const ups = pts.map((p) => dot(p, this.up)), midUp = (Math.max(...ups) + Math.min(...ups)) / 2;
    const home: V3 = [0, midUp / ce, 0];
    const f = this.focus, pull = f ? 1 - 1 / this.zoom : 0;
    const want = home.map((v, i) => v + ((f?.[i] ?? 0) - v) * pull) as V3;
    let need = 0;
    for (const p of pts) {
      const r = p.map((v, i) => v - home[i]) as V3, z = dot(r, this.fwd);
      need = Math.max(need, Math.abs(dot(r, this.right)) / tx - z, Math.abs(dot(r, this.up)) / ty - z);
    }
    need = (need * 1.005) / this.zoom;
    this.dist += (need - this.dist) * ease;
    this.aim = this.aim.map((v, i) => v + (want[i] - v) * ease) as V3;
    this.eye = this.aim.map((v, i) => v - this.fwd[i] * this.dist) as V3;
    // Tall screens push the camera a long way back, so the depth range travels with it.
    const n = Math.max(2, this.dist - 45), far = this.dist + 45, { eye, right: R, up: U, fwd: F } = this;
    const view = [R[0], U[0], -F[0], 0, R[1], U[1], -F[1], 0, R[2], U[2], -F[2], 0, -dot(R, eye), -dot(U, eye), dot(F, eye), 1];
    const proj = [1 / tx, 0, 0, 0, 0, 1 / ty, 0, 0, 0, 0, (far + n) / (n - far), -1, 0, 0, (2 * far * n) / (n - far), 0];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += proj[k * 4 + j] * view[i * 4 + k]; this.vp[i * 4 + j] = s; }
  }
  /** For drawing things over the scene on the UI thread. */
  matrix() { return Array.from(this.vp); }
  /** Where a spot appears, 0..1 across the view. */
  project(s: Spot): { u: number; v: number } {
    const [x, y, z] = world(s), m = this.vp, w = m[3] * x + m[7] * y + m[11] * z + m[15] || 1;
    return { u: ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w + 1) / 2, v: (1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w) / 2 };
  }

  step(dtReal: number) {
    const total = Math.min(dtReal, 1 / 20), n = Math.max(1, Math.ceil(total / (1 / 120))), dt = total / n;
    this.calm = true;
    for (let i = 0; i < n; i++) this.sub(dt);
    this.frame(1 - Math.exp(-total * 7));
  }
  settled() { return this.calm; }
  private sub(dt: number) {
    this.time += dt;
    for (const it of this.items.values()) {
      if (it.wait > 0) { it.wait -= dt; this.calm = false; continue; }
      if (it.y > 0 || it.vy !== 0) {
        this.calm = false;
        it.vy -= 42 * dt; it.y += it.vy * dt;
        if (it.y <= 0) {
          it.y = 0; it.vsy -= Math.min(7, -it.vy * 0.5); it.vy = 0;
          if (!it.landed) { it.landed = true; this.stale = true; this.puff(it.p); this.onLand?.(it.p.k); }
        }
      }
      it.vsy += (320 * (1 - it.sy) - 11 * it.vsy) * dt; it.sy = Math.max(0.6, Math.min(1.35, it.sy + it.vsy * dt));
    }
    for (const g of Object.values(this.guest)) {
      if (g.t < 1) { this.calm = false; g.t = Math.min(1, g.t + dt / 0.75); if (g.t === 1) { g.vsy -= 6; this.stale = true; } }
      g.vsy += (190 * (1 - g.sy) - 7 * g.vsy) * dt; g.sy = Math.max(0.6, Math.min(1.4, g.sy + g.vsy * dt));
    }
    this.crumbs = this.crumbs.filter((c) => { c.vy -= 9 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.r -= dt * 0.22; return c.r > 0.01; });
  }
  private puff(p: Piece) {
    for (let i = 0; i < 5 && this.crumbs.length < 60; i++) {
      const a = Math.random() * 7, far = p.k === 'bridge' && i % 2 ? SPAN : 0;
      this.crumbs.push({ x: p.x - MID + DX[p.d ?? 0] * far + Math.cos(a) * 0.45, y: p.y * LEVEL + 0.1, z: p.z - MID + DZ[p.d ?? 0] * far + Math.sin(a) * 0.45, vx: Math.cos(a) * 1.6, vy: 1.4 + Math.random(), vz: Math.sin(a) * 1.6, r: 0.10 + Math.random() * 0.06 });
    }
  }

  /** Shadows come from a small texture of what is solid where. */
  private upload() {
    const gl = this.gl, a = this.solid, row = W * ACROSS;
    const g = gridOf({ pieces: [...this.items.values()].filter((i) => i.landed).map((i) => i.p), lotong: null, frog: null, butterfly: null });
    a.fill(0);
    for (let y = 0; y < ACROSS * DOWN; y++) for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const v = g[(y * N + z) * N + x];
      if (v) a[(((y / ACROSS) | 0) * W + z + 2) * row * 4 + ((y % ACROSS) * W + x + 2) * 4] = v === 3 ? 150 : 255;
    }
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, row, W * DOWN, 0, gl.RGBA, gl.UNSIGNED_BYTE, a);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.stale = false;
  }
  private batch(name: MeshName, rows: number[], kind = KIND[name]) {
    const gl = this.gl, m = this.mesh[name], count = rows.length / FLOATS;
    if (!count) return;
    gl.bindVertexArray(m.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.inst);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(rows), gl.DYNAMIC_DRAW);
    this.piece.set('1f', 'uKind', kind);
    gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0, count);
  }

  render() {
    const gl = this.gl;
    if (!this.dist) return;
    gl.viewport(0, 0, this.w, this.h);
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
    gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0);
    if (this.stale) this.upload(); else gl.bindTexture(gl.TEXTURE_2D, this.tex);
    for (const q of [this.ground, this.piece]) {
      gl.useProgram(q.p);
      q.set('Matrix4fv', 'uViewProj', false, this.vp); q.set('3f', 'uEye', ...this.eye); q.set('3f', 'uBg', ...this.bg);
      q.set('1f', 'uTime', this.time); q.set('1i', 'uSolid', 0);
    }
    const g = this.ground;
    gl.useProgram(g.p); gl.disable(gl.CULL_FACE);
    g.set('3f', 'uRight', ...this.right); g.set('3f', 'uUp', ...this.up); g.set('3f', 'uFwd', ...this.fwd);
    g.set('2f', 'uTan', ...this.tan); g.set('4fv', 'uMap[0]', this.ground8);
    gl.bindVertexArray(this.quad); gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.useProgram(this.piece.p); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    const rows: Record<string, number[]> = { block: [], tall: [], bridge: [], sprout: [], fern: [], pot: [] };
    for (const { p, wait, y, sy, draft, seed } of this.items.values()) {
      if (wait > 0) continue;
      const leaf = p.k === 'flower';
      rows[leaf ? LEAF[p.c] : p.k].push(p.x - MID, p.y * LEVEL + y, p.z - MID, 1, p.k === 'bridge' ? (p.d! * Math.PI) / 2 : leaf ? seed : 0, sy, 0, 0, leaf ? p.c : (seed * 3 + p.y) % 4, draft ? 1 : 0, seed, 0);
    }
    // What is still unplanted grows in the hedge, so you can see how much of each is left.
    const seen = [0, 0, 0];
    for (let i = 0; i < 48; i++) {
      const c = [0, 2, 1][i % 3]; if (seen[c]++ >= this.left[c]) continue;
      const u = -11.2 + (i % 12) * 2.0, [x, z] = [[u, -12.2], [12.2, u], [-u, 12.2], [-12.2, -u]][Math.floor(i / 12)];
      rows[LEAF[c]].push(x, 0, z, c === 2 ? 0.95 : 1.05 + 0.12 * Math.sin(i * 5), i * 1.7, 1 + 0.3 * Math.sin(i * 3.1) ** 2, 0.02 * Math.sin(this.time * 1.4 + i), 0, c, 0, i, 0);
    }
    for (const k of ['block', 'tall', 'bridge', ...LEAF] as const) this.batch(k, rows[k]);
    for (const [name, v] of Object.entries(this.guest)) {
      if (!v.shown) continue;
      const [x, y, z] = this.where(v), bob = name === 'butterfly' ? Math.sin(this.time * 2.6) * 0.16 : 0;
      const breathe = 1 + 0.018 * Math.sin(this.time * 2.1), lean = Math.sin(this.time * 1.3) * 0.02;
      const yaw = this.yaw + (name === 'frog' ? -0.35 : 0.15); // always half turned to whoever is looking
      this.batch(v.mesh, [x, y + bob, z, v.size, -yaw, v.sy * breathe, lean, 0, 0, 0, 0, 0]);
    }
    if (this.crumbs.length) this.batch('ball', this.crumbs.flatMap((c) => [c.x, c.y, c.z, c.r * 2, 0, 1, 0, 0, 0, 0, 0, 0]), 6);
    gl.bindVertexArray(null);
    gl.flush();
    gl.endFrameEXP?.();
  }
}
